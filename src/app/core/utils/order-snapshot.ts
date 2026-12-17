import { CART_RULES } from '../config/cart-rules';
import { FulfilmentMethod } from '../models/cart.models';
import { MenuItem } from '../models/menu.models';
import { Offer } from '../models/offer.models';
import { OrderLine, OrderOffer, OrderSummaryV3 } from '../models/order.models';
import { CartPricing, priceCart } from './cart-pricing';
import { dishCount } from './dish-count';

/** Why a priced cart can't become an order. */
export type CheckoutProblem =
  | 'no-restaurant'
  | 'empty'
  | 'unpriced'
  | 'held'
  | 'wrong-restaurant'
  | 'invalid-quantity'
  | 'inconsistent';

const isAmount = (v: number) => Number.isInteger(v) && v >= 0;
const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

/**
 * Prices the same cart again with `priceCart` for a fulfilment method, from the given
 * menu and offers (pass the latest data to pick up changes). Entries the first pricing
 * could not price are carried over, so they still block checkout.
 */
export function repriceCart(pricing: CartPricing, fulfilment: FulfilmentMethod, menuItems: MenuItem[], offers: Offer[]): CartPricing {
  const result = priceCart({
    restaurantId: pricing.restaurantId,
    lines: pricing.lines.map((line) => ({ itemId: line.item.id, quantity: line.quantity })),
    offerLines: pricing.offers.map((entry) => ({ offerId: entry.offer.id, quantity: entry.quantity })),
    menuItems,
    offers,
    fulfilment,
  });
  return { ...result, rejected: [...pricing.rejected, ...result.rejected] };
}

/** `repriceCart` using only the dishes and offers already in the pricing (no new data): for showing another fulfilment method. */
export function repriceForFulfilment(pricing: CartPricing, fulfilment: FulfilmentMethod): CartPricing {
  const menuItems = [...pricing.lines.map((l) => l.item), ...pricing.offers.flatMap((o) => o.items.map((i) => i.item))];
  return repriceCart(pricing, fulfilment, menuItems, pricing.offers.map((o) => o.offer));
}

/**
 * Checks that a priced cart can be ordered as it stands: one known restaurant, something
 * charged, nothing unpriced or held, every item and offer from that restaurant, quantities
 * within limits, minimums met, and totals that add up. Null when it can.
 */
export function checkoutProblem(pricing: CartPricing, restaurantId: string | null): CheckoutProblem | null {
  if (!restaurantId || pricing.restaurantId !== restaurantId) {
    return 'no-restaurant';
  }
  if (pricing.rejected.length) {
    return 'unpriced';
  }
  const applied = pricing.offers.filter((o) => o.status === 'applied');
  if (pricing.hasHeldOffers || applied.length !== pricing.offers.length) {
    return 'held';
  }
  if (!pricing.lines.length && !applied.length) {
    return 'empty';
  }
  if (
    pricing.lines.some((l) => l.item.restaurantId !== restaurantId) ||
    pricing.offers.some((o) => o.offer.restaurantId !== restaurantId || o.items.some((i) => i.item.restaurantId !== restaurantId))
  ) {
    return 'wrong-restaurant';
  }
  const quantityOk = (q: number, max: number) => Number.isInteger(q) && q >= 1 && q <= max;
  if (
    pricing.lines.some((l) => !quantityOk(l.quantity, CART_RULES.maxQuantityPerItem)) ||
    pricing.offers.some((o) => !quantityOk(o.quantity, o.offer.maxPerOrder))
  ) {
    return 'invalid-quantity';
  }
  if (pricing.offers.some((o) => o.offer.type !== 'combo' && pricing.qualifyingSubtotal < o.offer.minSpend)) {
    return 'held';
  }
  const consistent =
    pricing.lines.every((l) => isAmount(l.unitPrice) && l.lineTotal === l.unitPrice * l.quantity) &&
    pricing.offers.every((o) => isAmount(o.charged) && o.charged === o.offerPrice && o.discount === o.regularValue - o.offerPrice && o.discount >= 0) &&
    pricing.itemSubtotal === sum(pricing.lines.map((l) => l.lineTotal)) &&
    pricing.qualifyingSubtotal === pricing.itemSubtotal &&
    pricing.offerSubtotal === sum(pricing.offers.map((o) => o.charged)) &&
    pricing.subtotal === pricing.itemSubtotal + pricing.offerSubtotal &&
    pricing.discount === sum(pricing.offers.map((o) => o.discount)) &&
    isAmount(pricing.deliveryFee) &&
    pricing.total === pricing.subtotal + pricing.deliveryFee &&
    pricing.total > 0;
  return consistent ? null : 'inconsistent';
}

/** What an order records from a pricing that passed `checkoutProblem`: every line, offer and total, as plain values. */
export function orderSnapshot(pricing: CartPricing): { lines: OrderLine[]; offers: OrderOffer[]; summary: OrderSummaryV3 } {
  return {
    lines: pricing.lines.map((l) => ({ itemId: l.item.id, name: l.item.name, unitPrice: l.unitPrice, quantity: l.quantity, lineTotal: l.lineTotal })),
    offers: pricing.offers.map((o) => ({
      offerId: o.offer.id,
      type: o.offer.type,
      restaurantId: o.offer.restaurantId,
      title: o.offer.title,
      description: o.offer.description,
      quantity: o.quantity,
      items: o.items.map((i) => ({ itemId: i.item.id, name: i.item.name, quantity: i.quantity, free: i.free, unitPrice: i.item.price })),
      regularValue: o.regularValue,
      price: o.charged,
      discount: o.discount,
      minSpend: o.offer.type === 'combo' ? null : o.offer.minSpend,
    })),
    summary: {
      itemCount: dishCount(pricing),
      subtotal: pricing.subtotal,
      fulfilment: pricing.fulfilment,
      deliveryFee: pricing.deliveryFee,
      total: pricing.total,
      itemSubtotal: pricing.itemSubtotal,
      offerSubtotal: pricing.offerSubtotal,
      qualifyingSubtotal: pricing.qualifyingSubtotal,
      discount: pricing.discount,
    },
  };
}
