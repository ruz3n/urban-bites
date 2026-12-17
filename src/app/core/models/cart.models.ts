import { CartPricing, PricedOffer } from '../utils/cart-pricing';
import { MenuItem } from './menu.models';
import { Offer } from './offer.models';

/** What is stored: only the dish id and quantity. Prices always come from the menu. */
export interface CartLine {
  itemId: string;
  quantity: number;
}

/** A promotional offer in the cart: only its id and quantity. Prices always come from the offer and menu data. */
export interface CartOfferLine {
  offerId: string;
  quantity: number;
}

/**
 * What is saved (version 3): one restaurant, its dishes and its offers. A non-empty
 * cart always has a restaurant, and every dish and offer belongs to it.
 */
export interface CartState {
  restaurantId: string | null;
  lines: CartLine[];
  offers: CartOfferLine[];
}

export type FulfilmentMethod = 'delivery' | 'pickup';

export interface CartEntry {
  item: MenuItem;
  quantity: number;
  lineTotal: number;
}

export interface OrderSummary {
  itemCount: number;
  subtotal: number;
  fulfilment: FulfilmentMethod;
  deliveryFee: number;
  total: number;
}

/**
 * Why the cart can't go to checkout, or null when it can:
 * - `rejected`: something in the cart can't be priced (it is left out of the total);
 * - `held`: an offer's minimum spend isn't met yet;
 * - `offers`: the cart has an offer, and checkout can't take offers yet;
 * - `empty`: nothing would be charged.
 */
export type CheckoutBlock = 'rejected' | 'held' | 'empty';

export interface CartView {
  /** The restaurant every entry belongs to; null when the cart is empty. */
  restaurantId: string | null;
  /** Normal dishes (charged in full). */
  entries: CartEntry[];
  /** Offers in the cart, applied or held. */
  offers: PricedOffer[];
  /** Totals for dishes and applied offers, with delivery. Null when the cart is empty. */
  summary: OrderSummary | null;
  /** The full pricing result every figure above comes from. */
  pricing: CartPricing;
  checkoutBlock: CheckoutBlock | null;
}

/** Outcome of an add request, used for feedback messages. */
export interface AddToCartResult {
  item: MenuItem;
  /** How many were actually added (may be fewer than requested at the limit). */
  added: number;
  /** Quantity of this dish now in the cart. */
  quantity: number;
  /** True when the request was capped by the per-dish limit. */
  limited: boolean;
  /**
   * Set when nothing was added because the dish is from a different restaurant than
   * the cart. The cart is unchanged; the UI asks before switching restaurants.
   */
  conflict?: { cartRestaurantId: string; itemRestaurantId: string; requested: number };
}

/** Outcome of an add-offer request, used for feedback messages (or a restaurant-switch prompt). */
export interface AddOfferResult {
  offer: Offer;
  /** How many were actually added (0 when refused or already at the offer's limit). */
  added: number;
  /** Quantity of this offer now in the cart. */
  quantity: number;
  /** True when the request was capped by the offer's per-order limit. */
  limited: boolean;
  /** Set when nothing was added: the offer isn't available, or belongs to another restaurant (single-use offers). */
  refused?: 'unavailable' | 'other-restaurant';
  /** Set when a combo from another restaurant was refused; the UI asks before switching. */
  conflict?: { cartRestaurantId: string; offerRestaurantId: string; requested: number };
}
