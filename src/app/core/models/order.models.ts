import { FulfilmentMethod, OrderSummary } from './cart.models';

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

/** A completed (demo) order: a fixed snapshot, never rebuilt from the menu or cart. */
export interface PlacedOrder {
  version: 2;
  reference: string;
  restaurant: OrderRestaurant;
  /** ISO 8601 timestamp. */
  placedAt: string;
  fulfilment: FulfilmentMethod;
  customer: CustomerDetails;
  notes: string;
  lines: OrderLine[];
  summary: OrderSummary;
}
