import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { MENU_FIXTURE, MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../testing/menu-fixture';
import { DEFAULT_RESTAURANT_ID as R } from '../config/restaurants';
import { CheckoutInput, PlacedOrder } from '../models/order.models';
import { CART_STORAGE } from './cart-storage';
import { CART_STORAGE_KEY, CartService } from './cart.service';
import { MenuService } from './menu.service';
import { RestaurantService } from './restaurant.service';
import {
  MAX_SAVED_ORDERS,
  ORDER_REFERENCE_FACTORY,
  LEGACY_ORDERS_STORAGE_KEY,
  ORDERS_STORAGE_KEY,
  OrderPlacementError,
  OrderService,
} from './order.service';

class MemoryStorage implements Storage {
  data = new Map<string, string>();
  failKey: string | null = null;
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(key: string) { return this.data.get(key) ?? null; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  removeItem(key: string) { this.data.delete(key); }
  setItem(key: string, value: string) {
    if (key === this.failKey) { throw new Error('QuotaExceededError'); }
    this.data.set(key, value);
  }
}

const [a1, a2, b1] = MENU_FIXTURE.items;

const delivery: CheckoutInput = {
  fulfilment: 'delivery',
  customer: { name: '  Asha Gurung ', phone: '9801234567', address: ' Ward 4, Lakeside ', landmark: ' Near the temple ' },
  notes: ' Less spicy ',
};
const pickup: CheckoutInput = {
  fulfilment: 'pickup',
  customer: { name: 'Bikash', phone: '9712345678', address: 'ignored', landmark: 'ignored' },
  notes: '',
};

describe('OrderService', () => {
  let storage: MemoryStorage;
  let references: string[];
  let cart: CartService;
  let service: OrderService;
  let knownRestaurants: typeof RESTAURANT_FIXTURE.restaurants;

  function setup(store: Storage | null = storage) {
    TestBed.configureTestingModule({
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MULTI_MENU_FIXTURE) } },
        { provide: RestaurantService, useValue: { getRestaurant: (id: string) => of(knownRestaurants.find((r) => r.id === id) ?? null) } },
        { provide: CART_STORAGE, useValue: store },
        { provide: ORDER_REFERENCE_FACTORY, useValue: () => references.shift() ?? 'UB-20261214-ZZZZ' },
      ],
    });
    cart = TestBed.inject(CartService);
    service = TestBed.inject(OrderService);
  }

  const saved = (): PlacedOrder[] => JSON.parse(storage.getItem(ORDERS_STORAGE_KEY) ?? '[]');

  beforeEach(() => {
    storage = new MemoryStorage();
    knownRestaurants = RESTAURANT_FIXTURE.restaurants;
    references = ['UB-20261214-AAAA', 'UB-20261214-BBBB', 'UB-20261214-CCCC', 'UB-20261214-DDDD', 'UB-20261214-EEEE', 'UB-20261214-FFFF'];
  });

  it('saves a delivery order snapshot with NPR 100 fee, then clears the cart', async () => {
    setup();
    cart.add(a1, 2);
    cart.add(b1);
    const order = await service.placeOrder(delivery);

    expect(order.reference).toBe('UB-20261214-AAAA');
    expect(order.lines).toEqual([
      { itemId: 'a1', name: 'Alpha Dumpling', unitPrice: 100, quantity: 2, lineTotal: 200 },
      { itemId: 'b1', name: 'Beta Soda', unitPrice: 90, quantity: 1, lineTotal: 90 },
    ]);
    expect(order.summary).toEqual({ itemCount: 3, subtotal: 290, fulfilment: 'delivery', deliveryFee: 100, total: 390 });
    expect(order.customer).toEqual({ name: 'Asha Gurung', phone: '9801234567', address: 'Ward 4, Lakeside', landmark: 'Near the temple' });
    expect(order.notes).toBe('Less spicy');
    expect(saved()).toEqual([JSON.parse(JSON.stringify(order))]);
    expect(storage.getItem(CART_STORAGE_KEY)).toBeNull();
    expect(cart.quantityOf('a1')).toBe(0);
  });

  it('charges nothing for pickup and stores no address', async () => {
    setup();
    cart.add(a2, 2);
    const order = await service.placeOrder(pickup);
    expect(order.summary).toEqual(jasmine.objectContaining({ fulfilment: 'pickup', deliveryFee: 0, subtotal: 500, total: 500 }));
    expect(order.customer).toEqual({ name: 'Bikash', phone: '9712345678' });
  });

  it('returns an immutable snapshot unaffected by later cart changes', async () => {
    setup();
    cart.add(a1);
    const order = await service.placeOrder(delivery);
    cart.add(a1, 5);
    expect(Object.isFrozen(order) && Object.isFrozen(order.lines[0]) && Object.isFrozen(order.summary)).toBeTrue();
    expect(() => ((order.lines[0] as { quantity: number }).quantity = 9)).toThrow();
    expect(service.getOrder(order.reference)?.lines[0].quantity).toBe(1);
  });

  it('keeps the newest five orders, newest first', async () => {
    setup();
    for (let i = 0; i < 6; i++) {
      cart.add(a1);
      await service.placeOrder(pickup);
    }
    const refs = saved().map((o) => o.reference);
    expect(refs.length).toBe(MAX_SAVED_ORDERS);
    expect(refs).toEqual(['UB-20261214-FFFF', 'UB-20261214-EEEE', 'UB-20261214-DDDD', 'UB-20261214-CCCC', 'UB-20261214-BBBB']);
    expect(service.getOrder('UB-20261214-AAAA')).toBeNull();
  });

  it('retries a colliding reference and gives up after ten collisions', async () => {
    setup();
    cart.add(a1);
    await service.placeOrder(pickup); // AAAA
    references = ['UB-20261214-AAAA', 'UB-20261214-AAAA', 'UB-20261214-NEW2'];
    cart.add(a1);
    expect((await service.placeOrder(pickup)).reference).toBe('UB-20261214-NEW2');

    references = Array(10).fill('UB-20261214-AAAA');
    cart.add(b1);
    await expectAsync(service.placeOrder(pickup)).toBeRejectedWith(jasmine.objectContaining({ reason: 'reference' }));
    expect(cart.quantityOf('b1')).toBe(1);
  });

  it('leaves the cart intact when saving fails or storage is unavailable', async () => {
    setup();
    cart.add(a1, 3);
    storage.failKey = ORDERS_STORAGE_KEY;
    await expectAsync(service.placeOrder(delivery)).toBeRejectedWith(jasmine.any(OrderPlacementError));
    expect(cart.quantityOf('a1')).toBe(3);
    expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();

    TestBed.resetTestingModule();
    setup(null);
    cart.add(a2);
    await expectAsync(service.placeOrder(delivery)).toBeRejectedWith(jasmine.objectContaining({ reason: 'storage-unavailable' }));
    expect(cart.quantityOf('a2')).toBe(1);
  });

  it('refuses an empty cart', async () => {
    setup();
    await expectAsync(service.placeOrder(delivery)).toBeRejectedWith(jasmine.objectContaining({ reason: 'empty-cart' }));
    expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();
  });

  it('rejects a second submission while one is in progress', async () => {
    setup();
    cart.add(a1);
    const first = service.placeOrder(delivery);
    expect(service.placing).toBeTrue();
    await expectAsync(service.placeOrder(delivery)).toBeRejectedWith(jasmine.objectContaining({ reason: 'in-progress' }));
    await first;
    expect(service.placing).toBeFalse();
    expect(saved().length).toBe(1);
  });

  it('skips damaged records and invalid references when reading', async () => {
    setup();
    cart.add(a1);
    const good = await service.placeOrder(pickup);
    const stored = saved();
    storage.setItem(ORDERS_STORAGE_KEY, JSON.stringify([
      null, 'text', { ...stored[0], reference: 'bad' }, { ...stored[0], lines: [] },
      { ...stored[0], reference: 'UB-20261214-XXXX', summary: { total: 'free' } }, stored[0],
    ]));
    expect(service.getOrders().map((o) => o.reference)).toEqual([good.reference]);
    expect(service.getOrder('../../etc')).toBeNull();

    storage.setItem(ORDERS_STORAGE_KEY, '{not json');
    expect(service.getOrders()).toEqual([]);
    cart.add(b1);
    expect((await service.placeOrder(pickup)).reference).toBe('UB-20261214-BBBB');
    expect(saved().length).toBe(1);
  });

  describe('restaurant identity', () => {
    const o1 = MULTI_MENU_FIXTURE.items.find((i) => i.id === 'o1')!;

    it('records the cart restaurant as a small snapshot (id and name only)', async () => {
      setup();
      cart.add(a1);
      const order = await service.placeOrder(pickup);
      expect(order.version).toBe(2);
      expect(order.restaurant).toEqual({ id: R, name: 'Default Test Restaurant' });
      expect(saved()[0].restaurant).toEqual({ id: R, name: 'Default Test Restaurant' });
    });

    it('keeps orders from different restaurants side by side, each with its own restaurant', async () => {
      setup();
      cart.add(a1);
      const first = await service.placeOrder(pickup);
      cart.add(o1, 2);
      const second = await service.placeOrder(delivery);
      cart.switchRestaurant(R); // a later selection must not touch saved orders
      expect(service.getOrders().map((o) => [o.reference, o.restaurant.id])).toEqual([
        [second.reference, OTHER_RESTAURANT_ID],
        [first.reference, R],
      ]);
      expect(service.getOrder(first.reference)!.restaurant.name).toBe('Default Test Restaurant');
      expect(second.lines.map((l) => l.itemId)).toEqual(['o1']);
    });

    it('keeps the restaurant name as it was when ordered, even if the catalogue changes', async () => {
      setup();
      cart.add(a1);
      const order = await service.placeOrder(pickup);
      knownRestaurants = [{ ...RESTAURANT_FIXTURE.restaurants[1], name: 'Renamed' }];
      expect(service.getOrder(order.reference)!.restaurant.name).toBe('Default Test Restaurant');
    });

    it('refuses an order for an unknown restaurant and leaves cart and history alone', async () => {
      setup();
      cart.add(a1);
      knownRestaurants = [];
      await expectAsync(service.placeOrder(pickup)).toBeRejectedWith(new OrderPlacementError('invalid-cart'));
      expect(cart.quantityOf('a1')).toBe(1);
      expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();
    });

    it('refuses an inconsistent cart (saved lines the view could not match)', async () => {
      setup();
      cart.add(a1);
      spyOnProperty(cart, 'lineCount').and.returnValue(2);
      await expectAsync(service.placeOrder(pickup)).toBeRejectedWith(new OrderPlacementError('invalid-cart'));
      expect(cart.quantityOf('a1')).toBe(1);
      expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();
    });
  });

  describe('old order history reset', () => {
    const cartValue = JSON.stringify({ version: 2, restaurantId: R, lines: [{ itemId: 'a1', quantity: 2 }] });

    it('deletes the old history key without touching the cart or other keys', () => {
      storage.setItem(LEGACY_ORDERS_STORAGE_KEY, '[{"version":1}]');
      storage.setItem(CART_STORAGE_KEY, cartValue);
      storage.setItem('something-else', 'kept');
      setup();
      expect(storage.getItem(LEGACY_ORDERS_STORAGE_KEY)).toBeNull();
      expect(storage.getItem(CART_STORAGE_KEY)).toBe(cartValue);
      expect(storage.getItem('something-else')).toBe('kept');
      expect(service.getOrders()).toEqual([]);
      expect(cart.quantityOf('a1')).toBe(2);
    });

    it('never clears new-format orders on later visits', async () => {
      setup();
      cart.add(a1);
      await service.placeOrder(pickup);
      const before = storage.getItem(ORDERS_STORAGE_KEY);
      TestBed.resetTestingModule();
      setup(); // a later visit
      expect(storage.getItem(ORDERS_STORAGE_KEY)).toBe(before);
      expect(service.getOrders().length).toBe(1);
    });

    it('ignores old-format records even if found under the new key', () => {
      storage.setItem(ORDERS_STORAGE_KEY, JSON.stringify([{ ...JSON.parse('{}'), version: 1, reference: 'UB-20261214-OLD1' }]));
      setup();
      expect(service.getOrders()).toEqual([]);
    });
  });
});
