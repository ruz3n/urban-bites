/**
 * Mock commercial rules for the technical assessment, as approved.
 * Amounts are whole Nepalese rupees. No VAT or service charge is applied or shown.
 */
export const CART_RULES = {
  /** Flat delivery fee. */
  deliveryFee: 100,
  /** Pickup is free. */
  pickupFee: 0,
  /** Highest quantity allowed for a single dish. */
  maxQuantityPerItem: 20,
} as const;
