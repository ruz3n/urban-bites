import { CART_RULES } from '../config/cart-rules';
import { MENU_FIXTURE } from '../../testing/menu-fixture';
import { addToCartMessage } from './cart-messages';
import { calculateOrderSummary } from './order-summary';

const [a1, a2] = MENU_FIXTURE.items;

describe('cart rules', () => {
  it('match the approved mock rules', () => {
    expect(CART_RULES).toEqual({ deliveryFee: 100, pickupFee: 0, maxQuantityPerItem: 20 });
  });
});

describe('calculateOrderSummary', () => {
  const entries = [
    { item: a1, quantity: 2, lineTotal: 200 },
    { item: a2, quantity: 1, lineTotal: 250 },
  ];

  it('is null for an empty cart', () => {
    expect(calculateOrderSummary([])).toBeNull();
  });

  it('totals subtotal plus the NPR 100 delivery fee, with no tax or service charge', () => {
    expect(calculateOrderSummary(entries)).toEqual({
      itemCount: 3, subtotal: 450, fulfilment: 'delivery', deliveryFee: 100, total: 550,
    });
  });

  it('charges nothing for pickup', () => {
    expect(calculateOrderSummary(entries, 'pickup')).toEqual(jasmine.objectContaining({ deliveryFee: 0, total: 450 }));
  });
});

describe('addToCartMessage', () => {
  it('describes normal, capped and refused adds', () => {
    expect(addToCartMessage({ item: a1, added: 1, quantity: 3, limited: false }))
      .toBe('Added Alpha Dumpling to your cart (3 in cart).');
    expect(addToCartMessage({ item: a1, added: 2, quantity: 2, limited: false }))
      .toBe('Added 2 × Alpha Dumpling to your cart (2 in cart).');
    expect(addToCartMessage({ item: a1, added: 2, quantity: 20, limited: true }))
      .toBe("Added 2 × Alpha Dumpling. That's the maximum of 20 per dish.");
    expect(addToCartMessage({ item: a1, added: 0, quantity: 20, limited: true }))
      .toBe('You already have the maximum of 20 Alpha Dumpling in your cart.');
  });
});
