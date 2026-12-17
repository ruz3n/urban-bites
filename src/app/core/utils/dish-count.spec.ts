import { DEFAULT_RESTAURANT_ID as R } from '../config/restaurants';
import { MULTI_MENU_FIXTURE } from '../../testing/menu-fixture';
import { OFFER_FIXTURE } from '../../testing/offer-fixture';
import { priceCart } from './cart-pricing';
import { dishCount } from './dish-count';

const count = (lines: [string, number][], offers: [string, number][] = []) =>
  dishCount(priceCart({
    restaurantId: R,
    lines: lines.map(([itemId, quantity]) => ({ itemId, quantity })),
    offerLines: offers.map(([offerId, quantity]) => ({ offerId, quantity })),
    menuItems: MULTI_MENU_FIXTURE.items,
    offers: OFFER_FIXTURE,
    fulfilment: 'delivery',
  }));

describe('dishCount', () => {
  it('counts normal dish quantities', () => {
    expect(count([['a1', 2], ['b1', 3]])).toBe(5);
  });

  it('counts the dishes inside one combo, and multiplies them for several combos', () => {
    expect(count([], [['r-combo', 1]])).toBe(2); // a1 + b1
    expect(count([], [['r-combo', 4]])).toBe(8);
  });

  it('counts both Buy 1 Get 1 Free units, held or applied', () => {
    expect(count([], [['r-bogo', 1]])).toBe(2); // held: nothing qualifies yet
    expect(count([['a1', 3]], [['r-bogo', 1]])).toBe(3 + 2);
  });

  it('counts the NPR 1 item once per use', () => {
    expect(count([['a1', 2]], [['r-npr-one', 1]])).toBe(2 + 1);
  });

  it('adds everything up for a mixed cart, and leaves out entries the pricing rejects', () => {
    expect(count([['a1', 3], ['a2', 1]], [['r-combo', 2], ['r-bogo', 1], ['r-npr-one', 1]])).toBe(4 + 4 + 2 + 1);
    expect(count([['a1', 1], ['gone', 5]], [['o-combo', 1]])).toBe(1);
  });
});
