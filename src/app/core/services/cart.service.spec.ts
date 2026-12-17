import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DEFAULT_RESTAURANT_ID as R } from '../config/restaurants';
import { MENU_FIXTURE, MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID } from '../../testing/menu-fixture';
import { CartView } from '../models/cart.models';
import { CART_STORAGE } from './cart-storage';
import { CART_STORAGE_KEY, CartService, LEGACY_CART_STORAGE_KEY, V2_CART_STORAGE_KEY, parseStoredCart, parseStoredCartState, parseStoredCartV2 } from './cart.service';
import { MenuService } from './menu.service';
import { Offer } from '../models/offer.models';
import { OfferService } from './offer.service';
import { OFFER_FIXTURE, OFFER_SERVICE_STUB, offerById } from '../../testing/offer-fixture';
import { priceCart } from '../utils/cart-pricing';

/** In-memory Storage for tests. */
class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  failWrites = false;
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(key: string) { return this.data.get(key) ?? null; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  removeItem(key: string) { this.data.delete(key); }
  setItem(key: string, value: string) {
    if (this.failWrites) { throw new Error('QuotaExceededError'); }
    this.data.set(key, value);
  }
}

const [a1, a2, b1] = MENU_FIXTURE.items;
/** Dishes of the second test restaurant. */
const [o1, o2] = MULTI_MENU_FIXTURE.items.filter((i) => i.restaurantId === OTHER_RESTAURANT_ID);

/** A saved version 2 cart (no offers). */
const v2 = (restaurantId: string, lines: unknown) => ({ version: 2, restaurantId, lines });
/** A saved version 3 cart. */
const v3 = (restaurantId: string, lines: unknown, offers: unknown = []) => ({ version: 3, restaurantId, lines, offers });

/** Seeds `stored` (under its own version's key unless `key` is given) and creates the cart. */
function setup(storage: Storage | null, stored?: unknown, key?: string): CartService {
  key ??= (stored as { version?: number })?.version === 2 ? V2_CART_STORAGE_KEY : CART_STORAGE_KEY;
  if (storage && stored !== undefined) {
    storage.setItem(key, typeof stored === 'string' ? stored : JSON.stringify(stored));
  }
  TestBed.configureTestingModule({
    providers: [
      { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MULTI_MENU_FIXTURE) } },
      { provide: CART_STORAGE, useValue: storage },
      { provide: OfferService, useValue: OFFER_SERVICE_STUB },
    ],
  });
  return TestBed.inject(CartService);
}

function latest(cart: CartService): CartView {
  let view!: CartView;
  cart.view$.subscribe((v) => (view = v)).unsubscribe();
  return view;
}

describe('parseStoredCart', () => {
  it('drops malformed data, merges duplicates and keeps quantities between 1 and 20', () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart('not json')).toEqual([]);
    expect(parseStoredCart('{"a":1}')).toEqual([]);
    expect(
      parseStoredCart(JSON.stringify([
        { itemId: 'a1', quantity: 2 },
        { itemId: 'a1', quantity: 3 },
        { itemId: 'a2', quantity: 99 },
        { itemId: 'b1', quantity: 0 },
        { itemId: '', quantity: 1 },
        { itemId: 7, quantity: 1 },
        { itemId: 'x', quantity: 'many' },
        null,
        { itemId: 'b1', quantity: 2.7 },
      ])),
    ).toEqual([
      { itemId: 'a1', quantity: 5 },
      { itemId: 'a2', quantity: 20 },
      { itemId: 'b1', quantity: 2 },
    ]);
  });
});

describe('CartService', () => {
  let storage: MemoryStorage;

  beforeEach(() => (storage = new MemoryStorage()));

  it('starts empty with no summary, so no delivery fee shows on an empty cart', () => {
    const cart = setup(storage);
    expect(latest(cart)).toEqual(jasmine.objectContaining({ restaurantId: null, entries: [], offers: [], summary: null, checkoutBlock: null }));
    expect(cart.restaurantId).toBeNull();
    expect(cart.hasItems).toBeFalse();
  });

  it('adds, increases, decreases and removes, with prices from the menu', () => {
    const cart = setup(storage);
    cart.add(a1);
    cart.add(a1, 2);
    cart.add(b1);
    cart.setQuantity(a1.id, 2);
    let view = latest(cart);
    expect(view.entries.map((e) => [e.item.id, e.quantity, e.lineTotal])).toEqual([['a1', 2, 200], ['b1', 1, 90]]);
    expect(view.summary).toEqual({ itemCount: 3, subtotal: 290, fulfilment: 'delivery', deliveryFee: 100, total: 390 });

    cart.remove(a1.id);
    view = latest(cart);
    expect(view.entries.map((e) => e.item.id)).toEqual(['b1']);
    expect(view.summary?.total).toBe(190);

    cart.clear();
    expect(latest(cart).summary).toBeNull();
  });

  it('caps every dish at 20, from any entry point, and reports the limit', () => {
    const cart = setup(storage);
    expect(cart.add(a2, 15)).toEqual(jasmine.objectContaining({ added: 15, quantity: 15, limited: false }));
    expect(cart.add(a2, 10)).toEqual(jasmine.objectContaining({ added: 5, quantity: 20, limited: true }));
    expect(cart.add(a2)).toEqual(jasmine.objectContaining({ added: 0, quantity: 20, limited: true }));
    cart.setQuantity(a2.id, 50);
    expect(cart.quantityOf(a2.id)).toBe(20);
    cart.setQuantity(a2.id, 0);
    expect(cart.quantityOf(a2.id)).toBe(1);
  });

  it('emits each add for confirmation messages and counts dishes', () => {
    const cart = setup(storage);
    const added: string[] = [];
    let count = -1;
    cart.added.subscribe((r) => added.push(`${r.item.id}:${r.added}`));
    cart.count$.subscribe((c) => (count = c));
    cart.add(a1, 3);
    cart.add(b1);
    expect(added).toEqual(['a1:3', 'b1:1']);
    expect(count).toBe(4);
  });

  it('saves only ids and quantities, and restores them on the next visit', () => {
    const cart = setup(storage);
    cart.add(a1, 2);
    expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v3(R, [{ itemId: 'a1', quantity: 2 }]));
    cart.remove(a1.id);
    expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();

    TestBed.resetTestingModule();
    const restored = setup(storage, v3(R, [{ itemId: 'b1', quantity: 4, price: 1 }]));
    const view = latest(restored);
    expect(view.entries[0].lineTotal).toBe(360); // price comes from the menu, not storage
    expect(restored.persistent).toBeTrue();
  });

  it('removes saved dishes that are no longer on the menu and says how many', () => {
    const cart = setup(storage, v2(R, [{ itemId: 'a1', quantity: 1 }, { itemId: 'gone', quantity: 2 }]));
    let removed = -1;
    cart.removedUnavailable$.subscribe((n) => (removed = n));
    expect(removed).toBe(1);
    expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v3(R, [{ itemId: 'a1', quantity: 1 }]));
    cart.dismissRemovedNotice();
    expect(removed).toBe(0);
  });

  it('works for the visit only when storage is unavailable or writes fail', () => {
    const memoryOnly = setup(null);
    memoryOnly.add(a1);
    expect(memoryOnly.persistent).toBeFalse();
    expect(memoryOnly.quantityOf(a1.id)).toBe(1);

    TestBed.resetTestingModule();
    storage.failWrites = true;
    const failing = setup(storage);
    failing.add(a1);
    expect(failing.quantityOf(a1.id)).toBe(1);
    expect(failing.persistent).toBeFalse();
  });

  it('follows changes made in another tab', () => {
    const cart = setup(storage);
    window.dispatchEvent(new StorageEvent('storage', {
      key: CART_STORAGE_KEY,
      newValue: JSON.stringify(v3(R, [{ itemId: 'a2', quantity: 3 }])),
    }));
    expect(cart.quantityOf(a2.id)).toBe(3);
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: '[]' }));
    expect(cart.quantityOf(a2.id)).toBe(3);
  });

  describe('one restaurant per cart', () => {
    it('takes its restaurant from the first dish and accepts more dishes from it', () => {
      const cart = setup(storage);
      expect(cart.add(a1).added).toBe(1);
      expect(cart.add(b1).added).toBe(1);
      expect(cart.restaurantId).toBe(R);
      expect(latest(cart).restaurantId).toBe(R);
    });

    it('refuses another restaurant’s dish without changing the cart or its saved copy', () => {
      const cart = setup(storage);
      cart.add(a1, 2);
      const saved = storage.getItem(CART_STORAGE_KEY);
      const results: unknown[] = [];
      cart.added.subscribe((r) => results.push(r.conflict));
      const refused = cart.add(o1, 3);
      expect(refused).toEqual(jasmine.objectContaining({ added: 0, quantity: 0 }));
      expect(refused.conflict).toEqual({ cartRestaurantId: R, itemRestaurantId: OTHER_RESTAURANT_ID, requested: 3 });
      expect(results).toEqual([refused.conflict]);
      expect(cart.quantityOf(o1.id)).toBe(0);
      expect(cart.restaurantId).toBe(R);
      expect(storage.getItem(CART_STORAGE_KEY)).toBe(saved);
    });

    it('checks the restaurant against the menu, not the dish object it is given', () => {
      const cart = setup(storage);
      cart.add(a1);
      const disguised = { ...o1, restaurantId: R };
      expect(cart.add(disguised).conflict?.itemRestaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(latest(cart).entries.map((e) => e.item.id)).toEqual(['a1']);
    });

    it('never mixes restaurants across any sequence of operations', () => {
      const cart = setup(storage);
      const ops = [
        () => cart.add(a1), () => cart.add(o1), () => cart.add(b1, 4), () => cart.setQuantity(o2.id, 5),
        () => cart.remove(a1.id), () => cart.add(o2), () => cart.remove(b1.id), () => cart.add(o2, 2),
        () => cart.add(a2), () => cart.clear(), () => cart.add(a2), () => cart.switchRestaurant(OTHER_RESTAURANT_ID),
        () => cart.add(o1), () => cart.add(a1),
      ];
      const menuRestaurant = new Map(MULTI_MENU_FIXTURE.items.map((i) => [i.id, i.restaurantId]));
      for (const op of ops) {
        op();
        const saved = parseStoredCartState(storage.getItem(CART_STORAGE_KEY));
        const owners = new Set(saved.lines.map((l) => menuRestaurant.get(l.itemId)));
        expect(owners.size).toBeLessThanOrEqual(1);
        if (saved.lines.length) {
          expect([...owners][0]).toBe(saved.restaurantId as string);
        }
        expect(new Set(latest(cart).entries.map((e) => e.item.restaurantId)).size).toBeLessThanOrEqual(1);
      }
    });

    it('does not let setQuantity add a dish that is not in the cart', () => {
      const cart = setup(storage);
      cart.add(a1);
      cart.setQuantity(o1.id, 3);
      expect(cart.quantityOf(o1.id)).toBe(0);
    });

    it('forgets the restaurant when the cart is emptied, so any restaurant can start the next cart', () => {
      const cart = setup(storage);
      cart.add(a1);
      cart.remove(a1.id);
      expect(cart.restaurantId).toBeNull();
      expect(cart.add(o1).added).toBe(1);
      cart.clear();
      expect(cart.restaurantId).toBeNull();
      expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();
    });

    it('switches only through the deliberate clear-and-switch step', () => {
      const cart = setup(storage);
      cart.add(a1, 2);
      cart.switchRestaurant(OTHER_RESTAURANT_ID);
      expect(cart.hasItems).toBeFalse();
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();
      expect(cart.add(o1).added).toBe(1);
      expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v3(OTHER_RESTAURANT_ID, [{ itemId: 'o1', quantity: 1 }]));
    });
  });

  describe('saved carts and migration', () => {
    it('restores a saved (version 3) cart with its restaurant after a refresh', () => {
      const first = setup(storage);
      first.add(o1, 2);
      first.add(o2);
      TestBed.resetTestingModule();
      const second = setup(storage);
      expect(second.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(latest(second).entries.map((e) => [e.item.id, e.quantity])).toEqual([['o1', 2], ['o2', 1]]);
    });

    it('migrates a version 1 cart to the original restaurant once, keeping quantities', () => {
      setup(storage, [{ itemId: 'a1', quantity: 3 }, { itemId: 'b1', quantity: 20 }], LEGACY_CART_STORAGE_KEY);
      expect(storage.getItem(LEGACY_CART_STORAGE_KEY)).toBeNull();
      const saved = JSON.parse(storage.getItem(CART_STORAGE_KEY)!);
      expect(saved).toEqual(v3(R, [{ itemId: 'a1', quantity: 3 }, { itemId: 'b1', quantity: 20 }]));

      // Next visit: nothing left to migrate, and nothing is duplicated.
      TestBed.resetTestingModule();
      const again = setup(storage);
      expect(storage.getItem(CART_STORAGE_KEY)).toBe(JSON.stringify(saved));
      expect(latest(again).entries.map((e) => [e.item.id, e.quantity, e.lineTotal])).toEqual([['a1', 3, 300], ['b1', 20, 1800]]);
    });

    it('keeps the version 1 cart when the migrated copy cannot be saved', () => {
      storage.setItem(LEGACY_CART_STORAGE_KEY, JSON.stringify([{ itemId: 'a1', quantity: 2 }]));
      storage.failWrites = true;
      const cart = setup(storage);
      expect(cart.quantityOf('a1')).toBe(2);
      expect(storage.getItem(LEGACY_CART_STORAGE_KEY)).not.toBeNull();
    });

    it('ignores a leftover version 1 cart when a version 3 cart exists', () => {
      storage.setItem(CART_STORAGE_KEY, JSON.stringify(v3(OTHER_RESTAURANT_ID, [{ itemId: 'o1', quantity: 1 }])));
      storage.setItem(LEGACY_CART_STORAGE_KEY, JSON.stringify([{ itemId: 'a1', quantity: 5 }]));
      const cart = setup(storage);
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(cart.quantityOf('a1')).toBe(0);
      expect(storage.getItem(LEGACY_CART_STORAGE_KEY)).toBeNull();
    });

    it('never merges restaurants to repair a saved cart: dishes not from the cart’s restaurant are removed, with a notice', () => {
      const cart = setup(storage, v2(R, [{ itemId: 'a1', quantity: 2 }, { itemId: 'o1', quantity: 1 }]));
      let removed = -1;
      cart.removedUnavailable$.subscribe((n) => (removed = n));
      expect(removed).toBe(1);
      expect(cart.restaurantId).toBe(R);
      expect(latest(cart).entries.map((e) => e.item.id)).toEqual(['a1']);
    });

    it('treats malformed saved carts as empty', () => {
      const empty = { restaurantId: null, lines: [], offers: [] };
      for (const bad of ['not json', '[]', '{"version":3}', '{"version":3,"restaurantId":"","lines":[{"itemId":"a1","quantity":1}]}',
        '{"version":3,"restaurantId":"x","lines":[],"offers":[]}', JSON.stringify(v3(R, 'nope', 'nope')),
        JSON.stringify(v3(R, [], [{ offerId: '', quantity: 1 }, { offerId: 'x', quantity: 0 }, { offerId: 7, quantity: 1 }, null])),
        JSON.stringify(v2(R, [{ itemId: 'a1', quantity: 1 }])), '{"version":4,"restaurantId":"x","lines":[{"itemId":"a1","quantity":1}]}']) {
        expect(parseStoredCartState(bad)).withContext(bad).toEqual(empty);
      }
      for (const bad of ['not json', '{"version":2}', '{"version":2,"restaurantId":"","lines":[{"itemId":"a1","quantity":1}]}',
        JSON.stringify(v2(R, 'nope')), JSON.stringify(v3(R, [{ itemId: 'a1', quantity: 1 }]))]) {
        expect(parseStoredCartV2(bad)).withContext(bad).toEqual(empty);
      }
      const cart = setup(storage, '{"version":2,"restaurantId":"no-such-place","lines":[{"itemId":"a1","quantity":1}]}', V2_CART_STORAGE_KEY);
      expect(cart.hasItems).toBeFalse();
      expect(cart.restaurantId).toBeNull();
    });
  });
  describe('version 2 carts', () => {
    it('migrate to version 3 with their restaurant and dishes and no offers, then the v2 copy is removed', () => {
      const cart = setup(storage, v2(OTHER_RESTAURANT_ID, [{ itemId: 'o1', quantity: 2 }, { itemId: 'o2', quantity: 1 }]));
      expect(storage.getItem(V2_CART_STORAGE_KEY)).toBeNull();
      expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(
        v3(OTHER_RESTAURANT_ID, [{ itemId: 'o1', quantity: 2 }, { itemId: 'o2', quantity: 1 }], []),
      );
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(latest(cart).entries.map((e) => [e.item.id, e.quantity])).toEqual([['o1', 2], ['o2', 1]]);
    });

    it('stay in place when the version 3 copy cannot be saved', () => {
      const saved = JSON.stringify(v2(R, [{ itemId: 'a1', quantity: 2 }]));
      storage.setItem(V2_CART_STORAGE_KEY, saved);
      storage.failWrites = true;
      const cart = setup(storage);
      expect(cart.quantityOf('a1')).toBe(2);
      expect(cart.persistent).toBeFalse();
      expect(storage.getItem(V2_CART_STORAGE_KEY)).toBe(saved);
      expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();
    });

    it('are ignored (and removed) when a version 3 cart already exists', () => {
      storage.setItem(CART_STORAGE_KEY, JSON.stringify(v3(R, [{ itemId: 'b1', quantity: 1 }], [{ offerId: 'r-combo', quantity: 2 }])));
      storage.setItem(V2_CART_STORAGE_KEY, JSON.stringify(v2(OTHER_RESTAURANT_ID, [{ itemId: 'o1', quantity: 1 }])));
      const cart = setup(storage);
      expect(cart.restaurantId).toBe(R);
      expect(cart.offerQuantityOf('r-combo')).toBe(2);
      expect(storage.getItem(V2_CART_STORAGE_KEY)).toBeNull();
    });
  });

  describe('offers', () => {
    const offerIds = (cart: CartService) => latest(cart).offers.map((o) => [o.offer.id, o.quantity, o.status]);

    it('adds each kind of offer, saving only its id and quantity, and restores it after a refresh', () => {
      const cart = setup(storage);
      expect(cart.addOffer(offerById('r-combo'))).toEqual(jasmine.objectContaining({ added: 1, quantity: 1, limited: false }));
      cart.addOffer(offerById('r-bogo'));
      cart.addOffer(offerById('r-npr-one'));
      expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v3(R, [], [
        { offerId: 'r-combo', quantity: 1 }, { offerId: 'r-bogo', quantity: 1 }, { offerId: 'r-npr-one', quantity: 1 },
      ]));
      expect(cart.hasItems).toBeTrue();
      expect(cart.lineCount).toBe(3);

      TestBed.resetTestingModule();
      const again = setup(storage);
      expect(offerIds(again)).toEqual([['r-combo', 1, 'applied'], ['r-bogo', 1, 'held'], ['r-npr-one', 1, 'held']]);
    });

    it('changes combo quantity within 1-20 and caps adds at 20', () => {
      const cart = setup(storage);
      cart.addOffer(offerById('r-combo'), 3);
      cart.setOfferQuantity('r-combo', 7);
      expect(cart.offerQuantityOf('r-combo')).toBe(7);
      cart.setOfferQuantity('r-combo', 50);
      expect(cart.offerQuantityOf('r-combo')).toBe(20);
      cart.setOfferQuantity('r-combo', 0);
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
      expect(cart.addOffer(offerById('r-combo'), 25)).toEqual(jasmine.objectContaining({ added: 19, quantity: 20, limited: true }));
      expect(cart.addOffer(offerById('r-combo'))).toEqual(jasmine.objectContaining({ added: 0, quantity: 20, limited: true }));
      expect(latest(cart).offers[0].charged).toBe(150 * 20);
    });

    it('allows Buy 1 Get 1 Free and NPR 1 deals once per order, in any way they are added or changed', () => {
      const cart = setup(storage);
      for (const id of ['r-bogo', 'r-npr-one']) {
        expect(cart.addOffer(offerById(id), 2)).withContext(id).toEqual(jasmine.objectContaining({ added: 1, quantity: 1, limited: true }));
        expect(cart.addOffer(offerById(id)).added).withContext(id).toBe(0);
        cart.setOfferQuantity(id, 3);
        expect(cart.offerQuantityOf(id)).withContext(id).toBe(1);
      }
      expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!).offers.length).toBe(2);
    });

    it('removes offers, and forgets the restaurant once nothing is left', () => {
      const cart = setup(storage);
      cart.add(a1);
      cart.addOffer(offerById('r-combo'));
      cart.removeOffer('r-combo');
      expect(cart.offerQuantityOf('r-combo')).toBe(0);
      expect(cart.restaurantId).toBe(R);
      cart.remove(a1.id);
      cart.addOffer(offerById('r-npr-one'));
      cart.removeOffer('r-npr-one');
      expect(cart.hasItems).toBeFalse();
      expect(cart.restaurantId).toBeNull();
      expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();
    });

    it('refuses unknown, inactive and malformed offers without changing the cart', () => {
      const cart = setup(storage);
      cart.add(a1);
      const before = storage.getItem(CART_STORAGE_KEY);
      cart.addOffer(offerById('r-combo')); // loads the offers
      cart.removeOffer('r-combo');
      const unknown = { ...offerById('r-combo'), id: 'nope' };
      for (const offer of [unknown, offerById('r-inactive')]) {
        expect(cart.addOffer(offer).refused).withContext(offer.id).toBe('unavailable');
      }
      // Once loaded, the loaded definition is used, never the object passed in.
      cart.addOffer({ ...offerById('r-combo'), price: 1 } as Offer);
      expect(latest(cart).offers[0].charged).toBe(150);
      cart.removeOffer('r-combo');
      expect(storage.getItem(CART_STORAGE_KEY)).toBe(before);
      // Before the offers have loaded, the offer object itself is checked.
      TestBed.resetTestingModule();
      const fresh = setup(new MemoryStorage());
      for (const offer of [offerById('r-inactive'), { ...offerById('r-combo'), price: -5 } as Offer]) {
        expect(fresh.addOffer(offer).refused).withContext(offer.id).toBe('unavailable');
      }
      expect(fresh.hasItems).toBeFalse();
    });

    it("refuses another restaurant's single-use offers outright, and its combos with a switch request", () => {
      const cart = setup(storage);
      cart.add(a1, 2);
      const saved = storage.getItem(CART_STORAGE_KEY);
      const results: unknown[] = [];
      cart.offerAdded.subscribe((r) => results.push(r.refused ?? r.conflict));
      expect(cart.addOffer(offerById('o-npr-one'))).toEqual(jasmine.objectContaining({ added: 0, refused: 'other-restaurant' }));
      const combo = cart.addOffer(offerById('o-combo'), 2);
      expect(combo.conflict).toEqual({ cartRestaurantId: R, offerRestaurantId: OTHER_RESTAURANT_ID, requested: 2 });
      expect(results).toEqual(['other-restaurant', combo.conflict]);
      expect(storage.getItem(CART_STORAGE_KEY)).toBe(saved);
      expect(cart.restaurantId).toBe(R);

      // After the customer confirms, the app clears, switches and adds the combo.
      cart.switchRestaurant(OTHER_RESTAURANT_ID);
      cart.addOffer(offerById('o-combo'), 2);
      expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v3(OTHER_RESTAURANT_ID, [], [{ offerId: 'o-combo', quantity: 2 }]));
    });

    it("refuses another restaurant's dish while the cart holds only an offer", () => {
      const cart = setup(storage);
      cart.addOffer(offerById('r-combo'));
      expect(cart.add(o1).conflict?.cartRestaurantId).toBe(R);
      expect(cart.quantityOf(o1.id)).toBe(0);
    });

    it('counts physical dishes in the cart badge: combo contents, both BOGO units, the NPR 1 item', () => {
      const cart = setup(storage);
      let count = -1;
      cart.count$.subscribe((c) => (count = c));
      cart.add(a1, 2);
      expect(count).toBe(2);
      cart.addOffer(offerById('r-combo'), 3); // 3 × (a1 + b1)
      expect(count).toBe(2 + 6);
      cart.add(a1, 1); // 300 of dishes: both offers below apply
      cart.addOffer(offerById('r-bogo'));
      cart.addOffer(offerById('r-npr-one'));
      expect(count).toBe(3 + 6 + 2 + 1);
      cart.setOfferQuantity('r-combo', 1);
      cart.removeOffer('r-bogo');
      expect(count).toBe(3 + 2 + 1);
      expect(latest(cart).summary!.itemCount).toBe(count); // badge and "Subtotal (n items)" agree
    });

    it('restores the same badge count after a reload, and counts a held offer it still holds', () => {
      setup(storage);
      TestBed.inject(CartService).add(a1);
      TestBed.inject(CartService).addOffer(offerById('r-bogo')); // held: 100 < 300
      TestBed.inject(CartService).addOffer(offerById('r-combo'), 2);
      TestBed.resetTestingModule();
      const cart = setup(storage); // a later visit
      let count = -1;
      cart.count$.subscribe((c) => (count = c));
      expect(count).toBe(1 + 2 + 4);
    });

    it('falls back to saved quantities for the badge when the menu cannot load', () => {
      storage.setItem(CART_STORAGE_KEY, JSON.stringify(v3(R, [{ itemId: 'a1', quantity: 2 }], [{ offerId: 'r-combo', quantity: 1 }])));
      const cart = setup(storage);
      spyOn(TestBed.inject(MenuService), 'getAllMenus').and.returnValue(throwError(() => new Error('offline')));
      let count = -1;
      cart.count$.subscribe((c) => (count = c));
      expect(count).toBe(3);
    });
  });

  describe('pricing', () => {
    const pricingOf = (cart: CartService) => latest(cart).pricing;

    it('matches the standalone engine exactly for dishes and every kind of offer', () => {
      const cart = setup(storage);
      cart.add(a1, 3);
      cart.addOffer(offerById('r-combo'), 2);
      cart.addOffer(offerById('r-bogo'));
      cart.addOffer(offerById('r-npr-one'));
      const expected = priceCart({
        restaurantId: R,
        lines: [{ itemId: 'a1', quantity: 3 }],
        offerLines: [{ offerId: 'r-combo', quantity: 2 }, { offerId: 'r-bogo', quantity: 1 }, { offerId: 'r-npr-one', quantity: 1 }],
        menuItems: MULTI_MENU_FIXTURE.items,
        offers: OFFER_FIXTURE.filter((o) => o.active),
        fulfilment: 'delivery',
      });
      const view = latest(cart);
      expect(view.pricing).toEqual(expected);
      expect(view.summary).toEqual({
        itemCount: 3 + 2 * 2 + 2 + 1, subtotal: expected.subtotal, fulfilment: 'delivery', deliveryFee: expected.deliveryFee, total: expected.total,
      });
      // a1 ×3 = 300 qualifies both offers; the combo (2 × 150), BOGO (250) and NPR 1 (1) are added on top.
      expect([expected.qualifyingSubtotal, expected.offerSubtotal, expected.total]).toEqual([300, 551, 300 + 551 + 100]);
    });

    it('keeps normal-only carts priced exactly as before', () => {
      const cart = setup(storage);
      cart.add(a1, 2);
      cart.add(b1);
      expect(latest(cart).summary).toEqual({ itemCount: 3, subtotal: 290, fulfilment: 'delivery', deliveryFee: 100, total: 390 });
      expect(latest(cart).checkoutBlock).toBeNull();
    });

    it('holds an offer (shown, not charged) until normal dishes reach its minimum, and holds it again when they drop', () => {
      const cart = setup(storage);
      cart.addOffer(offerById('r-bogo')); // needs 300 of normal dishes
      cart.add(a1, 2); // 200
      let [bogo] = latest(cart).offers;
      expect([bogo.status, bogo.charged, bogo.hold?.shortfall]).toEqual(['held', 0, 100]);
      expect(pricingOf(cart).total).toBe(200 + 100);

      cart.setQuantity(a1.id, 3); // 300: exactly enough
      [bogo] = latest(cart).offers;
      expect([bogo.status, bogo.charged, bogo.discount]).toEqual(['applied', 250, 250]);

      cart.setQuantity(a1.id, 1); // 100
      expect(latest(cart).offers[0].hold).toEqual({ reason: 'min-spend', minSpend: 300, qualifyingSubtotal: 100, shortfall: 200 });
      cart.add(a2); // +250 = 350
      expect(latest(cart).offers[0].status).toBe('applied');
      cart.remove(a2.id);
      expect(latest(cart).offers[0].status).toBe('held');
      cart.remove(a1.id);
      expect(latest(cart).offers.map((o) => [o.status, o.charged])).toEqual([['held', 0]]);
      expect(pricingOf(cart).total).toBe(0);
    });

    it('never counts offers or delivery toward a minimum', () => {
      const cart = setup(storage);
      cart.addOffer(offerById('r-combo'), 20);
      cart.addOffer(offerById('r-npr-one'));
      expect(pricingOf(cart).qualifyingSubtotal).toBe(0);
      expect(pricingOf(cart).deliveryFee).toBe(100);
      expect(latest(cart).offers.map((o) => o.status)).toEqual(['applied', 'held']);
    });

    it('reprices after a change in another tab', () => {
      const cart = setup(storage);
      cart.addOffer(offerById('r-npr-one'));
      window.dispatchEvent(new StorageEvent('storage', {
        key: CART_STORAGE_KEY,
        newValue: JSON.stringify(v3(R, [{ itemId: 'a2', quantity: 1 }], [{ offerId: 'r-npr-one', quantity: 1 }])),
      }));
      expect(latest(cart).offers[0].status).toBe('applied');
      expect(pricingOf(cart).total).toBe(250 + 1 + 100);
    });
  });

  describe('checkout readiness', () => {
    it('blocks checkout only while an offer is held (applied offers and offer-only carts may check out)', () => {
      const cart = setup(storage);
      expect(latest(cart).checkoutBlock).toBeNull(); // empty cart: no checkout action is shown at all
      cart.add(a1);
      expect(latest(cart).checkoutBlock).toBeNull();
      cart.addOffer(offerById('r-npr-one'));
      expect(latest(cart).checkoutBlock).toBe('held');
      cart.setQuantity(a1.id, 2);
      expect(latest(cart).checkoutBlock).toBeNull();
      cart.remove(a1.id);
      expect(latest(cart).checkoutBlock).toBe('held');
      cart.removeOffer('r-npr-one');
      expect(latest(cart).checkoutBlock).toBeNull();
      cart.addOffer(offerById('r-combo'));
      expect(latest(cart).checkoutBlock).toBeNull(); // a combo on its own is a valid order
    });
  });

  describe('saved offers that are no longer valid', () => {
    it('are removed once the offers load, with one notice, and never charged', () => {
      const cart = setup(storage, v3(R, [{ itemId: 'a1', quantity: 1 }], [
        { offerId: 'r-combo', quantity: 2 },
        { offerId: 'o-combo', quantity: 1 }, // another restaurant's
        { offerId: 'r-inactive', quantity: 1 },
        { offerId: 'no-such-offer', quantity: 1 },
        { offerId: 'r-bogo', quantity: 5 }, // over its limit of one
        { offerId: 'r-combo', quantity: 9 }, // a repeat is ignored
      ]));
      let removed = -1;
      cart.removedUnavailable$.subscribe((n) => (removed = n));
      expect(removed).toBe(4);
      expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v3(R, [{ itemId: 'a1', quantity: 1 }], [{ offerId: 'r-combo', quantity: 2 }]));
      expect(latest(cart).pricing.rejected).toEqual([]);
      expect(latest(cart).pricing.total).toBe(100 + 300 + 100);
    });

    it('are kept, shown as unpriced and never charged when the offers cannot load', () => {
      TestBed.configureTestingModule({
        providers: [
          { provide: MenuService, useValue: { getAllMenus: () => of(MULTI_MENU_FIXTURE) } },
          { provide: CART_STORAGE, useValue: storage },
          { provide: OfferService, useValue: { getOffers: () => throwError(() => new Error('offline')) } },
        ],
      });
      const saved = JSON.stringify(v3(R, [{ itemId: 'a1', quantity: 1 }], [{ offerId: 'r-combo', quantity: 1 }]));
      storage.setItem(CART_STORAGE_KEY, saved);
      const cart = TestBed.inject(CartService);
      const view = latest(cart);
      expect(view.pricing.rejected).toEqual([{ kind: 'offer', id: 'r-combo', reason: 'unknown-offer' }]);
      expect(view.pricing.total).toBe(100 + 100);
      expect(view.checkoutBlock).toBe('rejected');
      expect(storage.getItem(CART_STORAGE_KEY)).toBe(saved);
    });
  });
});
