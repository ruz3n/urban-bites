import { Inject, Injectable, InjectionToken, Injector } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { MenuItem } from '../models/menu.models';
import { Offer } from '../models/offer.models';
import { CheckoutInput, CustomerDetails, OrderLine, OrderOffer, OrderOfferItem, PlacedOrder, PlacedOrderV3 } from '../models/order.models';
import { CheckoutProblem, checkoutProblem, orderSnapshot, repriceCart } from '../utils/order-snapshot';
import { ORDER_REFERENCE_PATTERN, generateOrderReference } from '../utils/order-reference';
import { CART_STORAGE } from './cart-storage';
import { CartService } from './cart.service';
import { MenuService } from './menu.service';
import { OfferService } from './offer.service';
import { RestaurantService } from './restaurant.service';

/** Holds version 2 and version 3 orders side by side; each record carries its own version. */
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
  /** For 'invalid-cart': what is wrong with the cart, when known. */
  constructor(readonly reason: OrderPlacementFailure, readonly problem: CheckoutProblem | 'changed' | null = null) {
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

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

function isOrderOfferItem(v: unknown): v is OrderOfferItem {
  const i = v as OrderOfferItem;
  return !!i && isText(i.itemId) && isText(i.name) && isCount(i.quantity) && Number.isInteger(i.free) &&
    i.free >= 0 && i.free <= i.quantity && isAmount(i.unitPrice);
}

function isOrderOffer(v: unknown): v is OrderOffer {
  const o = v as OrderOffer;
  return !!o && isText(o.offerId) && ['combo', 'bogo', 'npr-one'].includes(o.type) && isText(o.restaurantId) &&
    isText(o.title) && isText(o.description) && isCount(o.quantity) && Array.isArray(o.items) && o.items.length > 0 &&
    o.items.every(isOrderOfferItem) && isAmount(o.regularValue) && isAmount(o.price) && isAmount(o.discount) &&
    o.discount === o.regularValue - o.price && (o.minSpend === null || isAmount(o.minSpend));
}

/** Version 3 extras: offers, and totals that add up from the saved lines and offers. */
function isV3Detail(o: PlacedOrderV3): boolean {
  const s = o.summary;
  const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
  return Array.isArray(o.offers) && o.offers.every(isOrderOffer) && o.lines.length + o.offers.length > 0 &&
    isAmount(s.itemSubtotal) && isAmount(s.offerSubtotal) && isAmount(s.qualifyingSubtotal) && isAmount(s.discount) &&
    s.itemSubtotal === sum(o.lines.map((l) => l.lineTotal)) && s.offerSubtotal === sum(o.offers.map((x) => x.price)) &&
    s.discount === sum(o.offers.map((x) => x.discount)) && s.subtotal === s.itemSubtotal + s.offerSubtotal &&
    s.total === s.subtotal + s.deliveryFee;
}

/** Shape check for one stored order (version 2 or 3); anything damaged or unknown is skipped. */
export function isPlacedOrder(v: unknown): v is PlacedOrder {
  const o = v as PlacedOrder;
  return !!o && (o.version === 2 || o.version === 3) && !!o.restaurant && isText(o.restaurant.id) && !!o.restaurant.id &&
    isText(o.restaurant.name) && isText(o.reference) && ORDER_REFERENCE_PATTERN.test(o.reference) &&
    isText(o.placedAt) && !Number.isNaN(Date.parse(o.placedAt)) &&
    (o.fulfilment === 'delivery' || o.fulfilment === 'pickup') &&
    !!o.customer && isText(o.customer.name) && isText(o.customer.phone) && isText(o.notes) &&
    Array.isArray(o.lines) && o.lines.every(isOrderLine) &&
    !!o.summary && isAmount(o.summary.subtotal) && isAmount(o.summary.deliveryFee) && isAmount(o.summary.total) &&
    (o.version === 2 ? o.lines.length > 0 : isV3Detail(o));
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
    private readonly menus: MenuService,
    // OfferService is resolved only for carts with offers, so normal orders never load offer data.
    private readonly injector: Injector,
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
    const shown = view.pricing;
    if (!shown.lines.length && !shown.offers.length && !shown.rejected.length) {
      throw new OrderPlacementError('empty-cart');
    }
    // The restaurant comes from the cart's own state, and it must exist.
    const restaurantId = this.cart.restaurantId;
    const restaurant = restaurantId ? await firstValueFrom(this.restaurants.getRestaurant(restaurantId)) : null;
    if (!restaurant) {
      throw new OrderPlacementError('invalid-cart', 'no-restaurant');
    }

    // Price the cart again from the latest menu and offers for the chosen fulfilment; the order is built only from this.
    let menuItems: MenuItem[], offers: Offer[];
    try {
      [menuItems, offers] = await Promise.all([
        firstValueFrom(this.menus.getAllMenus()).then((menu) => menu.items),
        shown.offers.length ? firstValueFrom(this.injector.get(OfferService).getOffers()) : Promise.resolve([]),
      ]);
    } catch {
      throw new OrderPlacementError('invalid-cart', 'unpriced');
    }
    const pricing = repriceCart(shown, input.fulfilment, menuItems, offers);
    const problem = checkoutProblem(pricing, restaurant.id);
    if (problem) {
      throw new OrderPlacementError('invalid-cart', problem);
    }
    const snapshot = orderSnapshot(pricing);
    // Never charge something other than what checkout showed.
    if (input.expectedTotal !== undefined && input.expectedTotal !== snapshot.summary.total) {
      throw new OrderPlacementError('invalid-cart', 'changed');
    }
    if (!this.storage) {
      throw new OrderPlacementError('storage-unavailable');
    }

    const existing = this.getOrders();
    const reference = this.uniqueReference(new Set(existing.map((order) => order.reference)));
    const order: PlacedOrder = deepFreeze({
      version: 3,
      reference,
      restaurant: { id: restaurant.id, name: restaurant.name },
      placedAt: new Date().toISOString(),
      fulfilment: input.fulfilment,
      customer: this.customerFor(input),
      notes: input.notes.trim(),
      ...snapshot,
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
