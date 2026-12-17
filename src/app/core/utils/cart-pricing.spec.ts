import { CART_RULES } from '../config/cart-rules';
import { CartLine, FulfilmentMethod } from '../models/cart.models';
import { MenuData, MenuItem } from '../models/menu.models';
import { BogoOffer, ComboOffer, NprOneOffer, Offer, OfferData } from '../models/offer.models';
import { CartPricing, OfferLine, priceCart } from './cart-pricing';
import { calculateOrderSummary } from './order-summary';

async function load<T>(path: string): Promise<T> {
  const response = await fetch(path);
  expect(response.ok).withContext(`${path} should be served`).toBeTrue();
  return response.json();
}

const SK = 'saathi-kitchen';
const EB = 'ember-and-bun';

/** Uses the real offers.json and menu.json; amounts are derived from them, not restated. */
describe('priceCart', () => {
  let menu: MenuItem[];
  let offers: Offer[];
  let combo: ComboOffer;
  let bogo: BogoOffer;
  let nprOne: NprOneOffer;
  const dish = (id: string) => menu.find((i) => i.id === id)!;
  const line = (itemId: string, quantity = 1): CartLine => ({ itemId, quantity });
  const offer = (offerId: string, quantity = 1): OfferLine => ({ offerId, quantity });
  /** A normal Saathi Kitchen / Ember & Bun dish priced at exactly `price` (test-only). */
  const testDish = (restaurantId: string, price: number): MenuItem => ({ ...dish('masala-chiya'), id: `test-${restaurantId}-${price}`, restaurantId, price });

  function price(
    restaurantId: string | null,
    lines: CartLine[],
    offerLines: OfferLine[] = [],
    extra: { menuItems?: MenuItem[]; offers?: Offer[]; fulfilment?: FulfilmentMethod } = {},
  ): CartPricing {
    return priceCart({
      restaurantId,
      lines,
      offerLines,
      menuItems: extra.menuItems ?? menu,
      offers: extra.offers ?? offers,
      fulfilment: extra.fulfilment ?? 'delivery',
    });
  }

  beforeAll(async () => {
    menu = (await load<MenuData>('/assets/data/menu.json')).items;
    offers = (await load<OfferData>('/assets/data/offers.json')).offers;
    combo = offers.find((o): o is ComboOffer => o.id === 'sk-momo-burger-combo')!;
    bogo = offers.find((o): o is BogoOffer => o.id === 'eb-classic-chicken-burger-bogo')!;
    nprOne = offers.find((o): o is NprOneOffer => o.id === 'sk-fresh-lime-soda-npr-one')!;
  });

  it('finds the three approved offers in the real data', () => {
    expect([combo.restaurantId, bogo.restaurantId, nprOne.restaurantId]).toEqual([SK, EB, SK]);
    expect([combo.price, bogo.minSpend, nprOne.price, nprOne.minSpend]).toEqual([499, 600, 1, 500]);
  });

  describe('normal dishes', () => {
    it('prices menu price × quantity, matching the existing order summary exactly', () => {
      const result = price(SK, [line('chicken-steam-momo', 2), line('masala-chiya', 3)]);
      const momo = dish('chicken-steam-momo');
      const chiya = dish('masala-chiya');
      expect(result.lines.map((l) => [l.item.id, l.unitPrice, l.lineTotal])).toEqual([
        ['chicken-steam-momo', momo.price, momo.price * 2],
        ['masala-chiya', chiya.price, chiya.price * 3],
      ]);
      const summary = calculateOrderSummary(result.lines.map((l) => ({ item: l.item, quantity: l.quantity, lineTotal: l.lineTotal })))!;
      expect([result.subtotal, result.deliveryFee, result.total]).toEqual([summary.subtotal, summary.deliveryFee, summary.total]);
      expect(result.itemSubtotal).toBe(result.qualifyingSubtotal);
      expect([result.offers.length, result.offerSubtotal, result.discount, result.rejected.length]).toEqual([0, 0, 0, 0]);
    });

    it('charges the pickup fee (nothing) for pickup', () => {
      const result = price(SK, [line('chicken-steam-momo')], [], { fulfilment: 'pickup' });
      expect([result.deliveryFee, result.total]).toEqual([CART_RULES.pickupFee, dish('chicken-steam-momo').price]);
    });

    it('charges nothing, not even delivery, for an empty cart', () => {
      const result = price(null, []);
      expect([result.subtotal, result.deliveryFee, result.total, result.hasHeldOffers]).toEqual([0, 0, 0, false]);
    });
  });

  describe('combo', () => {
    it('charges NPR 499 for the three dishes, with the saving worked out from menu prices', () => {
      const result = price(SK, [], [offer(combo.id)]);
      const [priced] = result.offers;
      const regular = combo.items.reduce((sum, i) => sum + dish(i.itemId).price * i.quantity, 0);
      expect(regular).toBe(1050);
      expect(priced.items.map((i) => [i.item.id, i.quantity, i.free])).toEqual([
        ['chicken-steam-momo', 1, 0], ['urban-chicken-burger', 1, 0], ['fresh-lime-soda', 1, 0],
      ]);
      expect(priced).toEqual(jasmine.objectContaining({ status: 'applied', regularValue: 1050, offerPrice: 499, charged: 499, discount: 551, hold: null }));
      expect(result.lines).toEqual([]);
      expect([result.qualifyingSubtotal, result.offerSubtotal, result.subtotal, result.discount, result.deliveryFee, result.total])
        .toEqual([0, 499, 499, 551, CART_RULES.deliveryFee, 499 + CART_RULES.deliveryFee]);
    });

    it('scales with quantity up to 20, and refuses 21', () => {
      const three = price(SK, [], [offer(combo.id, 3)]).offers[0];
      expect([three.charged, three.regularValue, three.discount]).toEqual([1497, 3150, 1653]);
      expect(three.items.every((i) => i.quantity === 3)).toBeTrue();
      expect(price(SK, [], [offer(combo.id, 20)]).offers[0].charged).toBe(499 * 20);

      const over = price(SK, [], [offer(combo.id, 21)]);
      expect(over.offers).toEqual([]);
      expect(over.rejected).toEqual([{ kind: 'offer', id: combo.id, reason: 'over-limit' }]);
      expect(over.total).toBe(0);
    });
  });

  describe('Buy 1 Get 1 Free', () => {
    // Real Ember & Bun dishes that add up to exactly the minimum, one of them a drink.
    const exactly = (min: number) => {
      const chiya = dish('masala-chiya--eb');
      const other = menu.find((i) => i.restaurantId === EB && i.price === min - chiya.price)!;
      return [line(chiya.id), line(other.id)];
    };

    it('applies at exactly NPR 600: one burger paid, one free', () => {
      const burger = dish(bogo.itemId);
      const result = price(EB, exactly(bogo.minSpend), [offer(bogo.id)]);
      const [priced] = result.offers;
      expect(result.qualifyingSubtotal).toBe(600);
      expect(priced.items.map((i) => [i.item.name, i.quantity, i.free])).toEqual([['Classic Chicken Burger', 2, 1]]);
      expect(priced).toEqual(jasmine.objectContaining({
        status: 'applied', regularValue: burger.price * 2, offerPrice: burger.price, charged: burger.price, discount: burger.price, hold: null,
      }));
      expect(result.total).toBe(600 + burger.price + CART_RULES.deliveryFee);
      expect(result.discount).toBe(560);
    });

    it('is held at NPR 599, charging nothing for it and never the menu price', () => {
      const result = price(EB, [line(`test-${EB}-599`)], [offer(bogo.id)], { menuItems: [...menu, testDish(EB, 599)] });
      const [priced] = result.offers;
      expect(priced).toEqual(jasmine.objectContaining({ status: 'held', charged: 0, discount: 0 }));
      expect(priced.hold).toEqual({ reason: 'min-spend', minSpend: 600, qualifyingSubtotal: 599, shortfall: 1 });
      expect(result.lines.map((l) => l.item.id)).not.toContain(bogo.itemId);
      expect([result.offerSubtotal, result.discount, result.total]).toEqual([0, 0, 599 + CART_RULES.deliveryFee]);
      expect(result.hasHeldOffers).toBeTrue();
    });

    it('is held when it is the only thing in the cart: it does not count toward its own minimum', () => {
      const result = price(EB, [], [offer(bogo.id)]);
      expect(result.offers[0].hold?.qualifyingSubtotal).toBe(0);
      expect([result.subtotal, result.deliveryFee, result.total]).toEqual([0, 0, 0]);
    });

    it('counts normal drinks: five Masala Chiya (NPR 600) unlock it', () => {
      const chiya = dish('masala-chiya--eb');
      expect(chiya.price * 5).toBe(600);
      expect(price(EB, [line(chiya.id, 5)], [offer(bogo.id)]).offers[0].status).toBe('applied');
    });

    it('counts a normal Classic Chicken Burger, but not the two from the offer', () => {
      const burger = dish(bogo.itemId);
      const result = price(EB, [line(burger.id)], [offer(bogo.id)]);
      expect(result.qualifyingSubtotal).toBe(burger.price);
      expect(result.offers[0].hold?.shortfall).toBe(600 - burger.price);
    });

    it('can be redeemed only once per order', () => {
      expect(price(EB, exactly(600), [offer(bogo.id, 2)]).rejected).toEqual([{ kind: 'offer', id: bogo.id, reason: 'over-limit' }]);
      const twice = price(EB, exactly(600), [offer(bogo.id), offer(bogo.id)]);
      expect(twice.offers.length).toBe(1);
      expect(twice.rejected).toEqual([{ kind: 'offer', id: bogo.id, reason: 'duplicate' }]);
    });
  });

  describe('NPR 1 deal', () => {
    const exactly = () => {
      const chiya = dish('masala-chiya');
      return [line(chiya.id), line(menu.find((i) => i.restaurantId === SK && i.price === nprOne.minSpend - chiya.price)!.id)];
    };

    it('applies at exactly NPR 500 and charges exactly NPR 1', () => {
      const soda = dish(nprOne.itemId);
      const result = price(SK, exactly(), [offer(nprOne.id)]);
      expect(result.qualifyingSubtotal).toBe(500);
      expect(result.offers[0]).toEqual(jasmine.objectContaining({
        status: 'applied', regularValue: soda.price, offerPrice: 1, charged: 1, discount: soda.price - 1,
      }));
      expect(result.offers[0].items.map((i) => [i.item.id, i.quantity, i.free])).toEqual([['fresh-lime-soda', 1, 0]]);
      expect([result.discount, result.total]).toEqual([179, 500 + 1 + CART_RULES.deliveryFee]);
    });

    it('is held at NPR 499 with a shortfall of NPR 1, and charges nothing for it', () => {
      const result = price(SK, [line(`test-${SK}-499`)], [offer(nprOne.id)], { menuItems: [...menu, testDish(SK, 499)] });
      expect(result.offers[0]).toEqual(jasmine.objectContaining({ status: 'held', charged: 0, discount: 0 }));
      expect(result.offers[0].hold).toEqual({ reason: 'min-spend', minSpend: 500, qualifyingSubtotal: 499, shortfall: 1 });
      expect(result.total).toBe(499 + CART_RULES.deliveryFee);
    });

    it('can be redeemed only once per order', () => {
      expect(price(SK, exactly(), [offer(nprOne.id, 2)]).rejected[0].reason).toBe('over-limit');
      expect(price(SK, exactly(), [offer(nprOne.id), offer(nprOne.id)]).rejected[0].reason).toBe('duplicate');
    });
  });

  describe('recalculation as the cart changes', () => {
    it('moves between held and applied as normal dishes are added, changed and removed', () => {
      const momo = dish('chicken-steam-momo'); // 280: one is short of 500, two are enough
      const status = (lines: CartLine[]) => price(SK, lines, [offer(nprOne.id)]).offers[0];

      expect(status([line(momo.id)]).hold?.shortfall).toBe(500 - momo.price);
      expect(status([line(momo.id, 2)]).status).toBe('applied');
      expect(status([line(momo.id, 2), line('masala-chiya')]).status).toBe('applied');
      expect(status([line('masala-chiya')]).status).toBe('held');
      expect(status([]).hold?.qualifyingSubtotal).toBe(0);
    });

    it('never counts combos, offers or delivery toward a minimum', () => {
      for (const fulfilment of ['delivery', 'pickup'] as const) {
        const result = price(SK, [line(`test-${SK}-499`)], [offer(combo.id, 20), offer(nprOne.id)], {
          menuItems: [...menu, testDish(SK, 499)],
          fulfilment,
        });
        expect(result.qualifyingSubtotal).withContext(fulfilment).toBe(499);
        expect(result.offers.map((o) => o.status)).withContext(fulfilment).toEqual(['applied', 'held']);
      }
    });
  });

  it('totals a combo and an NPR 1 deal together with normal dishes', () => {
    const result = price(SK, [line('chicken-steam-momo', 2)], [offer(combo.id, 2), offer(nprOne.id)]);
    const normal = dish('chicken-steam-momo').price * 2;
    expect(result.offers.map((o) => o.status)).toEqual(['applied', 'applied']);
    expect(result.itemSubtotal).toBe(normal);
    expect(result.offerSubtotal).toBe(499 * 2 + 1);
    expect(result.discount).toBe(551 * 2 + 179);
    expect(result.total).toBe(normal + 999 + CART_RULES.deliveryFee);
  });

  describe('invalid input is left out of every total and reported', () => {
    it('refuses unknown dishes and dishes from another restaurant', () => {
      const result = price(SK, [line('chicken-steam-momo'), line('no-such-dish'), line('eb-classic-chicken-burger')]);
      expect(result.lines.map((l) => l.item.id)).toEqual(['chicken-steam-momo']);
      expect(result.rejected).toEqual([
        { kind: 'line', id: 'no-such-dish', reason: 'unknown-item' },
        { kind: 'line', id: 'eb-classic-chicken-burger', reason: 'wrong-restaurant' },
      ]);
      expect(result.total).toBe(dish('chicken-steam-momo').price + CART_RULES.deliveryFee);
    });

    it("refuses another restaurant's offer, and everything when the cart has no restaurant", () => {
      expect(price(SK, [], [offer(bogo.id)]).rejected).toEqual([{ kind: 'offer', id: bogo.id, reason: 'wrong-restaurant' }]);
      const none = price(null, [line('chicken-steam-momo')], [offer(combo.id)]);
      expect(none.rejected.map((r) => r.reason)).toEqual(['wrong-restaurant', 'wrong-restaurant']);
      expect(none.total).toBe(0);
    });

    it('refuses an offer whose dish is missing from the menu or belongs to another restaurant', () => {
      const withoutSoda = menu.filter((i) => i.id !== 'fresh-lime-soda');
      expect(price(SK, [], [offer(combo.id)], { menuItems: withoutSoda }).rejected[0].reason).toBe('unknown-item');
      const movedSoda = menu.map((i) => (i.id === 'fresh-lime-soda' ? { ...i, restaurantId: EB } : i));
      const result = price(SK, sixHundredOfChiya(), [offer(nprOne.id)], { menuItems: movedSoda });
      expect(result.rejected).toEqual([{ kind: 'offer', id: nprOne.id, reason: 'wrong-restaurant' }]);
      expect(result.offers).toEqual([]);
    });

    it('refuses zero, negative, fractional and non-numeric quantities, and more than the limit', () => {
      for (const quantity of [0, -1, 1.5, NaN, '2' as unknown as number]) {
        const result = price(SK, [line('chicken-steam-momo', quantity)], [offer(combo.id, quantity)]);
        expect(result.rejected.map((r) => r.reason)).withContext(String(quantity)).toEqual(['invalid-quantity', 'invalid-quantity']);
        expect(result.total).withContext(String(quantity)).toBe(0);
      }
      expect(price(SK, [line('chicken-steam-momo', CART_RULES.maxQuantityPerItem + 1)]).rejected[0].reason).toBe('over-limit');
    });

    it('refuses a repeated dish line', () => {
      const result = price(SK, [line('masala-chiya'), line('masala-chiya', 4)]);
      expect(result.lines.map((l) => l.quantity)).toEqual([1]);
      expect(result.rejected).toEqual([{ kind: 'line', id: 'masala-chiya', reason: 'duplicate' }]);
    });

    it('refuses invalid or negative dish prices, for dishes and offers alike', () => {
      for (const bad of [0, -280, 99.5, NaN]) {
        const items = menu.map((i) => (i.id === 'chicken-steam-momo' ? { ...i, price: bad } : i));
        const result = price(SK, [line('chicken-steam-momo')], [offer(combo.id)], { menuItems: items });
        expect(result.rejected.map((r) => r.reason)).withContext(String(bad)).toEqual(['invalid-price', 'invalid-price']);
        expect(result.total).withContext(String(bad)).toBe(0);
      }
    });

    it('refuses unknown, inactive, duplicated and inconsistent offer definitions', () => {
      expect(price(SK, [], [offer('no-such-offer')]).rejected[0].reason).toBe('unknown-offer');
      expect(price(SK, [], [offer(combo.id)], { offers: [{ ...combo, active: false }] }).rejected[0].reason).toBe('inactive-offer');
      expect(price(SK, [], [offer(combo.id)], { offers: [combo, { ...combo, price: 1 }] }).rejected[0].reason).toBe('invalid-offer');
      expect(price(SK, [], [offer(combo.id)], { offers: [{ ...combo, price: 0 }] }).rejected[0].reason).toBe('invalid-offer');
      expect(price(SK, [], [offer(combo.id)], { offers: [{ ...combo, items: [] }] }).rejected[0].reason).toBe('invalid-offer');
      expect(price(SK, [], [offer(combo.id)], { offers: [{ ...combo, price: 2000 }] }).rejected[0].reason).toBe('invalid-offer');
      const badNprOne = { ...nprOne, price: 5 } as unknown as Offer;
      expect(price(SK, sixHundredOfChiya(), [offer(nprOne.id)], { offers: [badNprOne] }).rejected[0].reason).toBe('invalid-offer');
      const badBogo = { ...bogo, maxPerOrder: 3 } as unknown as Offer;
      expect(price(EB, [], [offer(bogo.id)], { offers: [badBogo] }).rejected[0].reason).toBe('invalid-offer');
    });
  });

  /** Five Masala Chiya (NPR 600): over the NPR 500 minimum at Saathi Kitchen. */
  function sixHundredOfChiya(): CartLine[] {
    return [line('masala-chiya', 5)];
  }
});
