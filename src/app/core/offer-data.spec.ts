import { CART_RULES } from './config/cart-rules';
import { MenuData, MenuItem } from './models/menu.models';
import { ComboOffer, Offer, OfferData } from './models/offer.models';
import { RestaurantData } from './models/restaurant.models';
import { isOffer } from './utils/offer-validation';

async function load<T>(path: string): Promise<T> {
  const response = await fetch(path);
  expect(response.ok).withContext(`${path} should be served`).toBeTrue();
  return response.json();
}

async function imageExists(name: string): Promise<boolean> {
  for (const width of [400, 800]) {
    if (!(await fetch(`/assets/images/menu/${name}-${width}.webp`, { method: 'HEAD' })).ok) {
      return false;
    }
  }
  return true;
}

/** Checks the real assets/data/offers.json against the real menu and restaurants. */
describe('offers.json content', () => {
  let offers: Offer[];
  let menu: MenuData;
  let restaurants: RestaurantData;
  const dish = (id: string): MenuItem | undefined => menu.items.find((i) => i.id === id);
  const itemIds = (o: Offer) => (o.type === 'combo' ? o.items.map((i) => i.itemId) : [o.itemId]);

  beforeAll(async () => {
    offers = (await load<OfferData>('/assets/data/offers.json')).offers;
    menu = await load<MenuData>('/assets/data/menu.json');
    restaurants = await load<RestaurantData>('/assets/data/restaurants.json');
  });

  it('loads, and holds exactly the three approved offers, all active and well formed', () => {
    expect(offers.map((o) => [o.id, o.type, o.restaurantId, o.active])).toEqual([
      ['sk-momo-burger-combo', 'combo', 'saathi-kitchen', true],
      ['eb-classic-chicken-burger-bogo', 'bogo', 'ember-and-bun', true],
      ['sk-fresh-lime-soda-npr-one', 'npr-one', 'saathi-kitchen', true],
    ]);
    for (const offer of offers) {
      expect(isOffer(offer)).withContext(offer.id).toBeTrue();
    }
  });

  it('has unique offer ids and unique display orders', () => {
    expect(new Set(offers.map((o) => o.id)).size).toBe(offers.length);
    expect(new Set(offers.map((o) => o.order)).size).toBe(offers.length);
  });

  it('uses only known restaurants', () => {
    const known = new Set(restaurants.restaurants.map((r) => r.id));
    for (const offer of offers) {
      expect(known.has(offer.restaurantId)).withContext(offer.id).toBeTrue();
    }
  });

  it("refers only to dishes that exist on the offer's own restaurant menu", () => {
    for (const offer of offers) {
      for (const id of itemIds(offer)) {
        expect(dish(id)).withContext(`${offer.id}: ${id}`).toBeDefined();
        expect(dish(id)?.restaurantId).withContext(`${offer.id}: ${id}`).toBe(offer.restaurantId);
      }
    }
  });

  it('refers to the approved dishes by id', () => {
    const [combo, bogo, nprOne] = offers;
    expect(itemIds(combo)).toEqual(['chicken-steam-momo', 'urban-chicken-burger', 'fresh-lime-soda']);
    expect(itemIds(bogo)).toEqual(['eb-classic-chicken-burger']);
    expect(itemIds(nprOne)).toEqual(['fresh-lime-soda']);
    expect([...itemIds(combo), ...itemIds(bogo), ...itemIds(nprOne)].map((id) => dish(id)?.name)).toEqual([
      'Chicken Steam Momo', 'Urban Chicken Burger', 'Fresh Lime Soda', 'Classic Chicken Burger', 'Fresh Lime Soda',
    ]);
  });

  it('prices the combo at NPR 499 with one of each dish, below their normal combined price', () => {
    const combo = offers.find((o): o is ComboOffer => o.type === 'combo')!;
    expect(combo.price).toBe(499);
    expect(combo.items.map((i) => i.quantity)).toEqual([1, 1, 1]);
    expect(new Set(combo.items.map((i) => i.itemId)).size).withContext('no repeated dishes').toBe(combo.items.length);
    const regular = combo.items.reduce((sum, i) => sum + dish(i.itemId)!.price * i.quantity, 0);
    expect(regular).toBe(1050);
    expect(regular).toBeGreaterThan(combo.price);
  });

  it('sets the approved minimum spends, NPR 1 price and per-order limits', () => {
    const byType = Object.fromEntries(offers.map((o) => [o.type, o]));
    expect(byType['bogo']).toEqual(jasmine.objectContaining({ minSpend: 600, maxPerOrder: 1 }));
    expect(byType['npr-one']).toEqual(jasmine.objectContaining({ minSpend: 500, price: 1, maxPerOrder: 1 }));
    expect(byType['combo']).toEqual(jasmine.objectContaining({ maxPerOrder: CART_RULES.maxQuantityPerItem }));
    expect(CART_RULES.maxQuantityPerItem).toBe(20);
  });

  it('uses whole-rupee amounts only', () => {
    for (const offer of offers) {
      const amounts = offer.type === 'combo' ? [offer.price] : offer.type === 'bogo' ? [offer.minSpend] : [offer.price, offer.minSpend];
      for (const amount of amounts) {
        expect(Number.isInteger(amount) && amount > 0).withContext(`${offer.id}: ${amount}`).toBeTrue();
      }
    }
  });

  it('uses existing images, with alt text matching a dish that uses the same photo', async () => {
    for (const offer of offers) {
      expect(await imageExists(offer.image)).withContext(offer.image).toBeTrue();
      expect(menu.items.some((i) => i.image === offer.image && i.imageAlt === offer.imageAlt)).withContext(offer.id).toBeTrue();
    }
  });
});
