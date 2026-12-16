import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { DEFAULT_RESTAURANT_ID as R } from '../config/restaurants';
import { MENU_FIXTURE, MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID } from '../../testing/menu-fixture';
import { CartView } from '../models/cart.models';
import { CART_STORAGE } from './cart-storage';
import { CART_STORAGE_KEY, CartService, LEGACY_CART_STORAGE_KEY, parseStoredCart, parseStoredCartState } from './cart.service';
import { MenuService } from './menu.service';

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

/** A saved version 2 cart. */
const v2 = (restaurantId: string, lines: unknown) => ({ version: 2, restaurantId, lines });

function setup(storage: Storage | null, stored?: unknown, key = CART_STORAGE_KEY): CartService {
  if (storage && stored !== undefined) {
    storage.setItem(key, typeof stored === 'string' ? stored : JSON.stringify(stored));
  }
  TestBed.configureTestingModule({
    providers: [
      { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MULTI_MENU_FIXTURE) } },
      { provide: CART_STORAGE, useValue: storage },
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
    expect(latest(cart)).toEqual({ restaurantId: null, entries: [], summary: null });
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
    expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v2(R, [{ itemId: 'a1', quantity: 2 }]));
    cart.remove(a1.id);
    expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();

    TestBed.resetTestingModule();
    const restored = setup(storage, v2(R, [{ itemId: 'b1', quantity: 4, price: 1 }]));
    const view = latest(restored);
    expect(view.entries[0].lineTotal).toBe(360); // price comes from the menu, not storage
    expect(restored.persistent).toBeTrue();
  });

  it('removes saved dishes that are no longer on the menu and says how many', () => {
    const cart = setup(storage, v2(R, [{ itemId: 'a1', quantity: 1 }, { itemId: 'gone', quantity: 2 }]));
    let removed = -1;
    cart.removedUnavailable$.subscribe((n) => (removed = n));
    expect(removed).toBe(1);
    expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v2(R, [{ itemId: 'a1', quantity: 1 }]));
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
      newValue: JSON.stringify(v2(R, [{ itemId: 'a2', quantity: 3 }])),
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
      expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual(v2(OTHER_RESTAURANT_ID, [{ itemId: 'o1', quantity: 1 }]));
    });
  });

  describe('saved carts and migration', () => {
    it('restores a version 2 cart with its restaurant after a refresh', () => {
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
      expect(saved).toEqual(v2(R, [{ itemId: 'a1', quantity: 3 }, { itemId: 'b1', quantity: 20 }]));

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

    it('ignores a leftover version 1 cart when a version 2 cart exists', () => {
      storage.setItem(CART_STORAGE_KEY, JSON.stringify(v2(OTHER_RESTAURANT_ID, [{ itemId: 'o1', quantity: 1 }])));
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
      for (const bad of ['not json', '[]', '{"version":2}', '{"version":2,"restaurantId":"","lines":[{"itemId":"a1","quantity":1}]}',
        '{"version":3,"restaurantId":"x","lines":[]}', JSON.stringify(v2(R, 'nope'))]) {
        expect(parseStoredCartState(bad)).withContext(bad).toEqual({ restaurantId: null, lines: [] });
      }
      const cart = setup(storage, '{"version":2,"restaurantId":"no-such-place","lines":[{"itemId":"a1","quantity":1}]}');
      expect(cart.hasItems).toBeFalse();
      expect(cart.restaurantId).toBeNull();
    });
  });
});
