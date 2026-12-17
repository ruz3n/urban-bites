import { CartPricing } from './cart-pricing';

/**
 * Physical dishes (and drinks) in a priced cart: regular dish quantities plus every dish received
 * through offers, i.e. combo contents × uses, both Buy 1 Get 1 Free units, and the NPR 1 item.
 * Used for the cart badge and every "Subtotal (n items)" label, so they always agree.
 */
export function dishCount({ lines, offers }: Pick<CartPricing, 'lines' | 'offers'>): number {
  return (
    lines.reduce((sum, line) => sum + line.quantity, 0) +
    offers.reduce((sum, offer) => sum + offer.items.reduce((n, item) => n + item.quantity, 0), 0)
  );
}
