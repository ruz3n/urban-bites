import { FulfilmentMethod, OrderSummary } from './cart.models';
import { Offer } from './offer.models';

/** Customer details captured at checkout. Address fields exist only for delivery. */
export interface CustomerDetails {
  name: string;
  phone: string;
  address?: string;
  landmark?: string;
}

/** What the checkout form hands to OrderService. */
export interface CheckoutInput {
  fulfilment: FulfilmentMethod;
  customer: CustomerDetails;
  notes: string;
  /** The total checkout showed; the order is refused if the latest pricing differs. Never used as the charged amount. */
  expectedTotal?: number;
}

/** One dish as it was when the order was placed. */
export interface OrderLine {
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

/** The restaurant as it was when the order was placed; later catalogue changes don't alter it. */
export interface OrderRestaurant {
  id: string;
  name: string;
}

/** One dish received through an offer, as it was when the order was placed. */
export interface OrderOfferItem {
  itemId: string;
  name: string;
  /** Units received in total, free ones included. */
  quantity: number;
  /** Units received free (Buy 1 Get 1 Free only). */
  free: number;
  /** Menu price of one unit when the order was placed. */
  unitPrice: number;
}

/** One applied offer, as it was when the order was placed; later offer or menu changes don't alter it. */
export interface OrderOffer {
  offerId: string;
  type: Offer['type'];
  restaurantId: string;
  title: string;
  description: string;
  /** How many times the offer was used (combos only can exceed 1). */
  quantity: number;
  items: OrderOfferItem[];
  /** What the received dishes cost at the menu prices of the time. */
  regularValue: number;
  /** What was charged for the offer. */
  price: number;
  /** regularValue - price. */
  discount: number;
  /** Minimum spend on regular menu items that unlocked it; null for combos. */
  minSpend: number | null;
}

/** The order's totals, with how they were made up. */
export interface OrderSummaryV3 extends OrderSummary {
  /** Regular menu items. */
  itemSubtotal: number;
  /** Charged for offers. */
  offerSubtotal: number;
  /** Regular menu items that counted toward offer minimums. */
  qualifyingSubtotal: number;
  /** Savings from offers (already reflected in offerSubtotal). */
  discount: number;
}

interface PlacedOrderBase {
  reference: string;
  restaurant: OrderRestaurant;
  /** ISO 8601 timestamp. */
  placedAt: string;
  fulfilment: FulfilmentMethod;
  customer: CustomerDetails;
  notes: string;
  /** Regular menu items. */
  lines: OrderLine[];
}

/** An order saved before offers existed. Read as it is; never rewritten. */
export interface PlacedOrderV2 extends PlacedOrderBase {
  version: 2;
  summary: OrderSummary;
}

/** An order with regular items and any applied offers. */
export interface PlacedOrderV3 extends PlacedOrderBase {
  version: 3;
  offers: OrderOffer[];
  summary: OrderSummaryV3;
}

/** A completed (demo) order: a fixed snapshot, never rebuilt from the menu, offers or cart. */
export type PlacedOrder = PlacedOrderV2 | PlacedOrderV3;
