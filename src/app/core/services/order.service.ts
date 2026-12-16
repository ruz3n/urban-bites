import { Inject, Injectable, InjectionToken } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { CheckoutInput, CustomerDetails, OrderLine, PlacedOrder } from '../models/order.models';
import { calculateOrderSummary } from '../utils/order-summary';
import { ORDER_REFERENCE_PATTERN, generateOrderReference } from '../utils/order-reference';
import { CART_STORAGE } from './cart-storage';
import { CartService } from './cart.service';
import { RestaurantService } from './restaurant.service';

export const ORDERS_STORAGE_KEY = 'urban-bites.orders.v2';
/** Pre-restaurant order history; deleted, never migrated (orders without a restaurant can't be shown correctly). */
export const LEGACY_ORDERS_STORAGE_KEY = 'urban-bites.orders.v1';
export const MAX_SAVED_ORDERS = 5;
const MAX_REFERENCE_ATTEMPTS = 10;

/** Creates order references; replaceable in tests. */
export const ORDER_REFERENCE_FACTORY = new InjectionToken<() => string>('ORDER_REFERENCE_FACTORY', {
  providedIn: 'root',
  factory: () => () => generateOrderReference(),
});

export type OrderPlacementFailure = 'in-progress' | 'empty-cart' | 'invalid-cart' | 'storage-unavailable' | 'storage-write' | 'reference';

export class OrderPlacementError extends Error {
  constructor(readonly reason: OrderPlacementFailure) {
    super(`Order not placed: ${reason}`);
  }
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function isOrderLine(v: unknown): v is OrderLine {
  const l = v as OrderLine;
  return !!l && isText(l.itemId) && isText(l.name) && isAmount(l.unitPrice) && Number.isInteger(l.quantity) &&
    l.quantity > 0 && isAmount(l.lineTotal);
}

/** Shape check for one stored order; anything damaged is skipped. */
export function isPlacedOrder(v: unknown): v is PlacedOrder {
  const o = v as PlacedOrder;
  return !!o && o.version === 2 && !!o.restaurant && isText(o.restaurant.id) && !!o.restaurant.id &&
    isText(o.restaurant.name) && isText(o.reference) && ORDER_REFERENCE_PATTERN.test(o.reference) &&
    isText(o.placedAt) && !Number.isNaN(Date.parse(o.placedAt)) &&
    (o.fulfilment === 'delivery' || o.fulfilment === 'pickup') &&
    !!o.customer && isText(o.customer.name) && isText(o.customer.phone) && isText(o.notes) &&
    Array.isArray(o.lines) && o.lines.length > 0 && o.lines.every(isOrderLine) &&
    !!o.summary && isAmount(o.summary.subtotal) && isAmount(o.summary.deliveryFee) && isAmount(o.summary.total);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/**
 * Places demo orders: snapshots the cart, saves the order to LocalStorage
 * (newest first, at most five), and only then clears the cart.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  private inFlight = false;

  constructor(
    private readonly cart: CartService,
    @Inject(CART_STORAGE) private readonly storage: Storage | null,
    @Inject(ORDER_REFERENCE_FACTORY) private readonly createReference: () => string,
    private readonly restaurants: RestaurantService,
  ) {
    // One-time reset of the old history: the app never writes this key again, so later visits are no-ops.
    try {
      this.storage?.removeItem(LEGACY_ORDERS_STORAGE_KEY);
    } catch {
      // Storage blocked: nothing to reset.
    }
  }

  get placing(): boolean {
    return this.inFlight;
  }

  async placeOrder(input: CheckoutInput): Promise<PlacedOrder> {
    if (this.inFlight) {
      throw new OrderPlacementError('in-progress');
    }
    this.inFlight = true;
    try {
      return await this.place(input);
    } finally {
      this.inFlight = false;
    }
  }

  /** Saved orders, newest first; damaged records are skipped. */
  getOrders(): PlacedOrder[] {
    let raw: string | null = null;
    try {
      raw = this.storage?.getItem(ORDERS_STORAGE_KEY) ?? null;
    } catch {
      return [];
    }
    if (!raw) {
      return [];
    }
    try {
      const data: unknown = JSON.parse(raw);
      return Array.isArray(data) ? data.filter(isPlacedOrder) : [];
    } catch {
      return [];
    }
  }

  getOrder(reference: string): PlacedOrder | null {
    if (!ORDER_REFERENCE_PATTERN.test(reference)) {
      return null;
    }
    return this.getOrders().find((order) => order.reference === reference) ?? null;
  }

  private async place(input: CheckoutInput): Promise<PlacedOrder> {
    const view = await firstValueFrom(this.cart.view$);
    if (!view.entries.length) {
      throw new OrderPlacementError('empty-cart');
    }
    // The restaurant comes from the cart's own state; every dish must belong to it and it must exist.
    // The view hides lines it can't match, so a line count mismatch means the saved cart is inconsistent.
    const restaurantId = view.restaurantId;
    const restaurant = restaurantId ? await firstValueFrom(this.restaurants.getRestaurant(restaurantId)) : null;
    if (
      !restaurant ||
      this.cart.restaurantId !== restaurant.id ||
      this.cart.lineCount !== view.entries.length ||
      view.entries.some((entry) => entry.item.restaurantId !== restaurant.id)
    ) {
      throw new OrderPlacementError('invalid-cart');
    }
    if (!this.storage) {
      throw new OrderPlacementError('storage-unavailable');
    }

    const existing = this.getOrders();
    const reference = this.uniqueReference(new Set(existing.map((order) => order.reference)));
    const summary = calculateOrderSummary(view.entries, input.fulfilment)!;
    const order: PlacedOrder = deepFreeze({
      version: 2,
      reference,
      restaurant: { id: restaurant.id, name: restaurant.name },
      placedAt: new Date().toISOString(),
      fulfilment: input.fulfilment,
      customer: this.customerFor(input),
      notes: input.notes.trim(),
      lines: view.entries.map((entry) => ({
        itemId: entry.item.id,
        name: entry.item.name,
        unitPrice: entry.item.price,
        quantity: entry.quantity,
        lineTotal: entry.lineTotal,
      })),
      summary: { ...summary },
    });

    try {
      this.storage.setItem(ORDERS_STORAGE_KEY, JSON.stringify([order, ...existing].slice(0, MAX_SAVED_ORDERS)));
    } catch {
      throw new OrderPlacementError('storage-write');
    }
    this.cart.clear();
    return order;
  }

  private uniqueReference(taken: Set<string>): string {
    for (let attempt = 0; attempt < MAX_REFERENCE_ATTEMPTS; attempt++) {
      const reference = this.createReference();
      if (!taken.has(reference)) {
        return reference;
      }
    }
    throw new OrderPlacementError('reference');
  }

  private customerFor({ customer, fulfilment }: CheckoutInput): CustomerDetails {
    const details: CustomerDetails = { name: customer.name.trim(), phone: customer.phone.trim() };
    if (fulfilment === 'delivery') {
      details.address = (customer.address ?? '').trim();
      const landmark = (customer.landmark ?? '').trim();
      if (landmark) {
        details.landmark = landmark;
      }
    }
    return details;
  }
}
