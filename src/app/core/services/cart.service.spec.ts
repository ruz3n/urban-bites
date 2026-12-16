import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { MENU_FIXTURE } from '../../testing/menu-fixture';
import { CartView } from '../models/cart.models';
import { CART_STORAGE } from './cart-storage';
import { CART_STORAGE_KEY, CartService, parseStoredCart } from './cart.service';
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

function setup(storage: Storage | null, stored?: unknown): CartService {
  if (storage && stored !== undefined) {
    storage.setItem(CART_STORAGE_KEY, typeof stored === 'string' ? stored : JSON.stringify(stored));
  }
  TestBed.configureTestingModule({
    providers: [
      { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE) } },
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
    expect(latest(cart)).toEqual({ entries: [], summary: null });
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
    expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual([{ itemId: 'a1', quantity: 2 }]);
    cart.remove(a1.id);
    expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();

    TestBed.resetTestingModule();
    const restored = setup(storage, [{ itemId: 'b1', quantity: 4, price: 1 }]);
    const view = latest(restored);
    expect(view.entries[0].lineTotal).toBe(360); // price comes from the menu, not storage
    expect(restored.persistent).toBeTrue();
  });

  it('removes saved dishes that are no longer on the menu and says how many', () => {
    const cart = setup(storage, [{ itemId: 'a1', quantity: 1 }, { itemId: 'gone', quantity: 2 }]);
    let removed = -1;
    cart.removedUnavailable$.subscribe((n) => (removed = n));
    expect(removed).toBe(1);
    expect(JSON.parse(storage.getItem(CART_STORAGE_KEY)!)).toEqual([{ itemId: 'a1', quantity: 1 }]);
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
      newValue: JSON.stringify([{ itemId: 'a2', quantity: 3 }]),
    }));
    expect(cart.quantityOf(a2.id)).toBe(3);
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: '[]' }));
    expect(cart.quantityOf(a2.id)).toBe(3);
  });
});
