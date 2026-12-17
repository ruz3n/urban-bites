import { DEFAULT_RESTAURANT_ID as R } from '../config/restaurants';
import { MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID } from '../../testing/menu-fixture';
import { OFFER_FIXTURE } from '../../testing/offer-fixture';
import { CartPricing, priceCart } from './cart-pricing';
import { checkoutProblem, orderSnapshot, repriceCart, repriceForFulfilment } from './order-snapshot';

const price = (lines: [string, number][], offers: [string, number][] = [], restaurantId: string | null = R): CartPricing =>
  priceCart({
    restaurantId,
    lines: lines.map(([itemId, quantity]) => ({ itemId, quantity })),
    offerLines: offers.map(([offerId, quantity]) => ({ offerId, quantity })),
    menuItems: MULTI_MENU_FIXTURE.items,
    offers: OFFER_FIXTURE,
    fulfilment: 'delivery',
  });

describe('order snapshot utilities', () => {
  describe('checkoutProblem', () => {
    it('accepts a normal cart, an offer-only cart and offers at their exact minimums', () => {
      expect(checkoutProblem(price([['a1', 1]]), R)).toBeNull();
      expect(checkoutProblem(price([], [['r-combo', 1]]), R)).toBeNull();
      expect(checkoutProblem(price([['a1', 3]], [['r-bogo', 1], ['r-npr-one', 1]]), R)).toBeNull();
    });

    it('refuses empty, held, rejected and restaurant-less carts', () => {
      expect(checkoutProblem(price([]), R)).toBe('empty');
      expect(checkoutProblem(price([['a1', 1]], [['r-npr-one', 1]]), R)).toBe('held');
      expect(checkoutProblem(price([['a1', 1], ['gone', 1]]), R)).toBe('unpriced');
      expect(checkoutProblem(price([['a1', 1]], [['o-combo', 1]]), R)).toBe('unpriced'); // another restaurant's offer
      expect(checkoutProblem(price([['a1', 1]], [['r-npr-one', 2]]), R)).toBe('unpriced'); // over its once-per-order limit
      expect(checkoutProblem(price([['a1', 1]]), null)).toBe('no-restaurant');
      expect(checkoutProblem(price([['a1', 1]]), OTHER_RESTAURANT_ID)).toBe('no-restaurant');
    });

    it('refuses pricing that was tampered with: wrong restaurant, bad quantities, totals that do not add up', () => {
      const ok = price([['a1', 3]], [['r-bogo', 1]]);
      const foreign = { ...ok, lines: [{ ...ok.lines[0], item: { ...ok.lines[0].item, restaurantId: OTHER_RESTAURANT_ID } }] };
      expect(checkoutProblem(foreign, R)).toBe('wrong-restaurant');
      expect(checkoutProblem({ ...ok, offers: [{ ...ok.offers[0], quantity: 2 }] }, R)).toBe('invalid-quantity');
      expect(checkoutProblem({ ...ok, lines: [{ ...ok.lines[0], quantity: 0 }] }, R)).toBe('invalid-quantity');
      expect(checkoutProblem({ ...ok, total: ok.total - 1 }, R)).toBe('inconsistent');
      expect(checkoutProblem({ ...ok, discount: 0 }, R)).toBe('inconsistent');
      expect(checkoutProblem({ ...ok, offers: [{ ...ok.offers[0], status: 'held' }] }, R)).toBe('held');
      expect(checkoutProblem({ ...ok, qualifyingSubtotal: 299, itemSubtotal: 299 }, R)).toBe('held');
    });
  });

  describe('repricing', () => {
    it('prices pickup with the same engine and keeps entries the first pricing rejected', () => {
      const delivery = price([['a1', 1], ['gone', 1]], [['r-combo', 1]]);
      const pickup = repriceForFulfilment(delivery, 'pickup');
      expect([pickup.deliveryFee, pickup.total]).toEqual([0, 100 + 150]);
      expect(pickup.rejected.map((r) => r.id)).toEqual(['gone']);
      const withoutCombo = repriceCart(delivery, 'delivery', MULTI_MENU_FIXTURE.items, []);
      expect(withoutCombo.rejected.map((r) => r.id)).toEqual(['gone', 'r-combo']);
    });

    it('snapshots plain values whose totals match the pricing', () => {
      const pricing = price([['a1', 3]], [['r-bogo', 1], ['r-combo', 2]]);
      const { lines, offers, summary } = orderSnapshot(pricing);
      expect(lines).toEqual([{ itemId: 'a1', name: 'Alpha Dumpling', unitPrice: 100, quantity: 3, lineTotal: 300 }]);
      expect(offers.map((o) => [o.offerId, o.quantity, o.regularValue, o.price, o.discount, o.minSpend])).toEqual([
        ['r-bogo', 1, 500, 250, 250, 300], ['r-combo', 2, 380, 300, 80, null],
      ]);
      expect(summary).toEqual({
        itemCount: 3 + 2 + 2 * 2, subtotal: 850, fulfilment: 'delivery', deliveryFee: 100, total: 950,
        itemSubtotal: 300, offerSubtotal: 550, qualifyingSubtotal: 300, discount: 330,
      });
    });
  });
});
