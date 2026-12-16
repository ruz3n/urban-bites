import { CART_RULES } from '../config/cart-rules';
import { AddToCartResult } from '../models/cart.models';

/** Confirmation text after an add request. */
export function addToCartMessage(result: AddToCartResult): string {
  const { item, added, quantity, limited } = result;
  const max = CART_RULES.maxQuantityPerItem;
  if (added === 0) {
    return `You already have the maximum of ${max} ${item.name} in your cart.`;
  }
  const what = added === 1 ? item.name : `${added} × ${item.name}`;
  if (limited) {
    return `Added ${what}. That's the maximum of ${max} per dish.`;
  }
  return `Added ${what} to your cart (${quantity} in cart).`;
}
