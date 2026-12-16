import { CART_RULES } from '../config/cart-rules';
import { CartEntry, FulfilmentMethod, OrderSummary } from '../models/cart.models';

/** Subtotal + fee for the chosen method (delivery by default). Null for an empty cart. */
export function calculateOrderSummary(
  entries: CartEntry[],
  fulfilment: FulfilmentMethod = 'delivery',
): OrderSummary | null {
  if (!entries.length) {
    return null;
  }
  const subtotal = entries.reduce((sum, entry) => sum + entry.lineTotal, 0);
  const deliveryFee = fulfilment === 'delivery' ? CART_RULES.deliveryFee : CART_RULES.pickupFee;
  return {
    itemCount: entries.reduce((sum, entry) => sum + entry.quantity, 0),
    subtotal,
    fulfilment,
    deliveryFee,
    total: subtotal + deliveryFee,
  };
}
