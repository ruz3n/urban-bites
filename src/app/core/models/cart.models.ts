import { MenuItem } from './menu.models';

/** What is stored: only the dish id and quantity. Prices always come from the menu. */
export interface CartLine {
  itemId: string;
  quantity: number;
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

export interface CartView {
  entries: CartEntry[];
  /** Null when the cart is empty, so no fee is shown on an empty cart. */
  summary: OrderSummary | null;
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
}
