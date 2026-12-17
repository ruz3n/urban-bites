import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { MENU_FIXTURE, MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../testing/menu-fixture';
import { DEFAULT_RESTAURANT_ID as R } from '../config/restaurants';
import { CheckoutInput, PlacedOrder } from '../models/order.models';
import { CART_STORAGE } from './cart-storage';
import { CART_STORAGE_KEY, CartService } from './cart.service';
import { MenuService } from './menu.service';
import { RestaurantService } from './restaurant.service';
import { OfferService } from './offer.service';
import { OFFER_SERVICE_STUB, OFFER_FIXTURE, offerById } from '../../testing/offer-fixture';
import { MenuData } from '../models/menu.models';
import { Offer } from '../models/offer.models';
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
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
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
    expect(order.version).toBe(3);
    expect(order.version === 3 && order.offers).toEqual([]);
    expect(order.summary).toEqual({
      itemCount: 3, subtotal: 290, fulfilment: 'delivery', deliveryFee: 100, total: 390,
      itemSubtotal: 290, offerSubtotal: 0, qualifyingSubtotal: 290, discount: 0,
    });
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
      expect(order.version).toBe(3);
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

    it('refuses a cart whose dish left the menu before the order was placed', async () => {
      setup();
      cart.add(a1);
      cart.add(a2);
      spyOn(TestBed.inject(MenuService), 'getAllMenus').and.returnValue(of({ ...MULTI_MENU_FIXTURE, items: MULTI_MENU_FIXTURE.items.filter((i) => i.id !== 'a1') }));
      const error = await service.placeOrder(pickup).catch((e: OrderPlacementError) => e);
      expect(error).toEqual(new OrderPlacementError('invalid-cart'));
      expect((error as OrderPlacementError).problem).toBe('unpriced');
      expect(cart.quantityOf('a1')).toBe(1);
      expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();
    });
  });

  describe('old order history reset', () => {
    const cartValue = JSON.stringify({ version: 3, restaurantId: R, lines: [{ itemId: 'a1', quantity: 2 }], offers: [] });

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
  describe('orders with offers (version 3)', () => {
    const offerService = () => TestBed.inject(OfferService);
    const failure = (input: CheckoutInput) => service.placeOrder(input).then(
      () => fail('order was placed'),
      (e: OrderPlacementError) => ({ reason: e.reason, problem: e.problem }),
    );
    const v3 = (order: PlacedOrder) => (order.version === 3 ? order : fail('not a version 3 order')!);
    /** Same order, re-read from storage: proves the saved totals add up from the saved lines and offers. */
    const reloaded = (order: PlacedOrder) => service.getOrder(order.reference)!;

    it('saves a combo on its own with its items, regular value, price and saving', async () => {
      setup();
      cart.addOffer(offerById('r-combo'));
      const order = v3(await service.placeOrder(delivery));
      expect(order.lines).toEqual([]);
      expect(order.offers).toEqual([{
        offerId: 'r-combo', type: 'combo', restaurantId: R, title: 'Test Combo', description: 'Test offer.', quantity: 1,
        items: [
          { itemId: 'a1', name: 'Alpha Dumpling', quantity: 1, free: 0, unitPrice: 100 },
          { itemId: 'b1', name: 'Beta Soda', quantity: 1, free: 0, unitPrice: 90 },
        ],
        regularValue: 190, price: 150, discount: 40, minSpend: null,
      }]);
      expect(order.summary).toEqual({
        itemCount: 2, subtotal: 150, fulfilment: 'delivery', deliveryFee: 100, total: 250,
        itemSubtotal: 0, offerSubtotal: 150, qualifyingSubtotal: 0, discount: 40,
      });
      expect(reloaded(order)).toEqual(JSON.parse(JSON.stringify(order)));
      expect(cart.hasItems).toBeFalse();
    });

    it('saves Buy 1 Get 1 Free at exactly its minimum, with the paid and free units', async () => {
      setup();
      cart.add(a1, 3); // 300 = the minimum
      cart.addOffer(offerById('r-bogo'));
      const order = v3(await service.placeOrder(pickup));
      expect(order.offers[0]).toEqual(jasmine.objectContaining({
        type: 'bogo', items: [{ itemId: 'a2', name: 'Alpha Curry', quantity: 2, free: 1, unitPrice: 250 }],
        regularValue: 500, price: 250, discount: 250, minSpend: 300,
      }));
      expect(order.summary).toEqual(jasmine.objectContaining({ itemSubtotal: 300, offerSubtotal: 250, qualifyingSubtotal: 300, discount: 250, deliveryFee: 0, total: 550 }));
    });

    it('saves the NPR 1 deal at exactly its minimum', async () => {
      setup();
      cart.add(a1, 2); // 200 = the minimum
      cart.addOffer(offerById('r-npr-one'));
      const order = v3(await service.placeOrder(delivery));
      expect(order.offers[0]).toEqual(jasmine.objectContaining({
        type: 'npr-one', items: [{ itemId: 'b1', name: 'Beta Soda', quantity: 1, free: 0, unitPrice: 90 }],
        regularValue: 90, price: 1, discount: 89, minSpend: 200,
      }));
      expect(order.summary.total).toBe(200 + 1 + 100);
    });

    it('saves several offers together, and the total is exactly lines + offers + fee', async () => {
      setup();
      cart.add(a1, 3);
      cart.addOffer(offerById('r-bogo'));
      cart.addOffer(offerById('r-npr-one'));
      cart.addOffer(offerById('r-combo'), 2);
      const order = v3(await service.placeOrder(delivery));
      expect(order.offers.map((o) => [o.offerId, o.quantity, o.price, o.discount])).toEqual([
        ['r-bogo', 1, 250, 250], ['r-npr-one', 1, 1, 89], ['r-combo', 2, 300, 80],
      ]);
      const s = order.summary;
      expect([s.itemSubtotal, s.offerSubtotal, s.discount, s.deliveryFee, s.total]).toEqual([300, 551, 419, 100, 951]);
      expect(s.total).toBe(order.lines.reduce((t, l) => t + l.lineTotal, 0) + order.offers.reduce((t, o) => t + o.price, 0) + s.deliveryFee);
      expect(s.itemCount).toBe(3 + 2 + 1 + 2 * 2); // dishes, both BOGO units, the NPR 1 item, 2 combos of 2 dishes
    });

    it('keeps the saved order unchanged when menu prices and offers change later', async () => {
      setup();
      cart.add(a1, 3);
      cart.addOffer(offerById('r-bogo'));
      const order = await service.placeOrder(pickup);
      const before = JSON.stringify(reloaded(order));
      const repriced: MenuData = { ...MULTI_MENU_FIXTURE, items: MULTI_MENU_FIXTURE.items.map((i) => ({ ...i, price: i.price * 2, name: 'Renamed' })) };
      spyOn(TestBed.inject(MenuService), 'getAllMenus').and.returnValue(of(repriced));
      spyOn(offerService(), 'getOffers').and.returnValue(of([]));
      expect(JSON.stringify(reloaded(order))).toBe(before);
    });

    it('never saves a held offer, and keeps the cart', async () => {
      setup();
      cart.add(a1); // 100 < 200
      cart.addOffer(offerById('r-npr-one'));
      expect(await failure(pickup)).toEqual({ reason: 'invalid-cart', problem: 'held' });
      expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();
      expect(cart.offerQuantityOf('r-npr-one')).toBe(1);
      expect(cart.quantityOf('a1')).toBe(1);
    });

    it('refuses an offer that became held because its definition changed before placing', async () => {
      setup();
      cart.add(a1, 2);
      cart.addOffer(offerById('r-npr-one')); // applied at 200
      const stricter = OFFER_FIXTURE.map((o) => (o.id === 'r-npr-one' ? { ...o, minSpend: 1000 } : o)) as Offer[];
      spyOn(offerService(), 'getOffers').and.returnValue(of(stricter));
      expect(await failure(delivery)).toEqual({ reason: 'invalid-cart', problem: 'held' });
      expect(cart.offerQuantityOf('r-npr-one')).toBe(1);
      expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();
    });

    it('refuses an offer that was withdrawn before placing (an entry the pricing rejects is never ordered)', async () => {
      setup();
      cart.add(a1);
      cart.addOffer(offerById('r-combo'));
      spyOn(offerService(), 'getOffers').and.returnValue(of(OFFER_FIXTURE.filter((o) => o.id !== 'r-combo')));
      expect(await failure(delivery)).toEqual({ reason: 'invalid-cart', problem: 'unpriced' });
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
    });

    it('refuses to charge a different amount than checkout showed when an offer price changed, and charges it once shown', async () => {
      setup();
      cart.addOffer(offerById('r-combo'));
      const dearer = OFFER_FIXTURE.map((o) => (o.id === 'r-combo' ? { ...o, price: 170 } : o)) as Offer[];
      spyOn(offerService(), 'getOffers').and.returnValue(of(dearer));
      expect(await failure({ ...delivery, expectedTotal: 250 })).toEqual({ reason: 'invalid-cart', problem: 'changed' });
      expect(storage.getItem(ORDERS_STORAGE_KEY)).toBeNull();
      expect(v3(await service.placeOrder({ ...delivery, expectedTotal: 270 })).offers[0].price).toBe(170);
    });

    it('refuses when the offers cannot be loaded, keeping the cart', async () => {
      setup();
      cart.addOffer(offerById('r-combo'));
      spyOn(offerService(), 'getOffers').and.returnValue(throwError(() => new Error('offline')));
      expect(await failure(delivery)).toEqual({ reason: 'invalid-cart', problem: 'unpriced' });
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
    });

    it('keeps the cart with its offers when saving fails, and clears it only after a successful save', async () => {
      setup();
      cart.addOffer(offerById('r-combo'));
      storage.failKey = ORDERS_STORAGE_KEY;
      await expectAsync(service.placeOrder(delivery)).toBeRejectedWith(new OrderPlacementError('storage-write'));
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
      storage.failKey = null;
      await service.placeOrder(delivery);
      expect(cart.offerQuantityOf('r-combo')).toBe(0);
    });

    it('never loads offers for a cart without them', async () => {
      setup();
      const spy = spyOn(offerService(), 'getOffers').and.callThrough();
      cart.add(a1);
      await service.placeOrder(pickup);
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('reading version 2 and version 3 orders', () => {
    const v2 = (reference: string): PlacedOrder => ({
      version: 2, reference, restaurant: { id: R, name: 'Default Test Restaurant' }, placedAt: '2026-12-14T06:30:00.000Z',
      fulfilment: 'pickup', customer: { name: 'Asha', phone: '9801234567' }, notes: '',
      lines: [{ itemId: 'a1', name: 'Alpha Dumpling', unitPrice: 100, quantity: 2, lineTotal: 200 }],
      summary: { itemCount: 2, subtotal: 200, fulfilment: 'pickup', deliveryFee: 0, total: 200 },
    });

    it('reads valid version 2 history exactly as saved', () => {
      const history = [v2('UB-20261214-OLD1'), v2('UB-20261214-OLD2')];
      storage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(history));
      setup();
      expect(service.getOrders()).toEqual(history);
      expect(service.getOrder('UB-20261214-OLD2')).toEqual(history[1]);
    });

    it('keeps version 2 history beside new orders, and the newest five across both', async () => {
      storage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(['1', '2', '3', '4'].map((n) => v2(`UB-20261214-OLD${n}`))));
      setup();
      cart.addOffer(offerById('r-combo'));
      await service.placeOrder(pickup);
      expect(service.getOrders().map((o) => [o.reference, o.version])).toEqual([
        ['UB-20261214-AAAA', 3], ['UB-20261214-OLD1', 2], ['UB-20261214-OLD2', 2], ['UB-20261214-OLD3', 2], ['UB-20261214-OLD4', 2],
      ]);
      cart.add(a1);
      await service.placeOrder(pickup);
      expect(service.getOrders().map((o) => o.reference)).toEqual([
        'UB-20261214-BBBB', 'UB-20261214-AAAA', 'UB-20261214-OLD1', 'UB-20261214-OLD2', 'UB-20261214-OLD3',
      ]);
      expect(service.getOrders()[0]).toEqual(jasmine.objectContaining({ version: 3, offers: [] }));
    });

    it('skips damaged or unsupported records and keeps the valid ones', async () => {
      setup();
      cart.addOffer(offerById('r-combo'));
      const good = v3orderJson(await service.placeOrder(pickup));
      const damaged = [
        { ...good, version: 4, reference: 'UB-20261214-BAD1' },
        { ...good, reference: 'UB-20261214-BAD2', summary: { ...good.summary, total: 1 } }, // total doesn't add up
        { ...good, reference: 'UB-20261214-BAD3', offers: [{ ...good.offers[0], discount: 0 }] }, // saving doesn't match
        { ...good, reference: 'UB-20261214-BAD4', offers: 'combo' },
        { ...good, reference: 'UB-20261214-BAD5', lines: [], offers: [], summary: { ...good.summary, offerSubtotal: 0, discount: 0, subtotal: 0, total: 0 } },
        { ...v2('UB-20261214-BAD6'), lines: [] }, // version 2 orders always had dishes
        { ...v2('UB-20261214-BAD7'), version: 3 }, // claims 3, missing offers
      ];
      storage.setItem(ORDERS_STORAGE_KEY, JSON.stringify([...damaged, good, v2('UB-20261214-OLD1')]));
      expect(service.getOrders().map((o) => o.reference)).toEqual([good.reference, 'UB-20261214-OLD1']);
    });

    function v3orderJson(order: PlacedOrder) {
      return JSON.parse(JSON.stringify(order));
    }
  });
});
