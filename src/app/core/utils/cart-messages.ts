import { CART_RULES } from '../config/cart-rules';
import { AddOfferResult, AddToCartResult } from '../models/cart.models';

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

/** Feedback text after an add-offer request (not used for a restaurant conflict, which asks first). */
export function addOfferMessage({ offer, added, quantity, limited, refused }: AddOfferResult): string {
  if (refused === 'unavailable') {
    return `${offer.title} isn't available right now.`;
  }
  if (refused === 'other-restaurant') {
    return `${offer.title} wasn't added: your cart has another restaurant's items, and this offer only works with its own restaurant's orders.`;
  }
  if (added === 0) {
    return offer.maxPerOrder === 1
      ? `${offer.title} is already in your cart. It can be used once per order.`
      : `You already have the maximum of ${offer.maxPerOrder} × ${offer.title} in your cart.`;
  }
  if (limited) {
    return `Added ${offer.title}. That's the maximum of ${offer.maxPerOrder} per order.`;
  }
  return quantity > 1 ? `Added ${offer.title} to your cart (${quantity} in cart).` : `Added ${offer.title} to your cart.`;
}
