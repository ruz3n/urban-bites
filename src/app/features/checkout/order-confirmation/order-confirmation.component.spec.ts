import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, ActivatedRouteSnapshot, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';

import { PlacedOrder } from '../../../core/models/order.models';
import { CART_STORAGE } from '../../../core/services/cart-storage';
import { MenuService } from '../../../core/services/menu.service';
import { of } from 'rxjs';
import { MENU_FIXTURE, OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { ORDERS_STORAGE_KEY } from '../../../core/services/order.service';
import { SharedModule } from '../../../shared/shared.module';
import { orderTitleResolver } from '../order-title.resolver';
import { DEMO_CONFIRMATION_NOTICE, OrderConfirmationComponent } from './order-confirmation.component';

const ORDER: PlacedOrder = {
  version: 2,
  reference: 'UB-20261214-K7QX',
  // Deliberately differs from the catalogue name: the page must show the saved snapshot.
  restaurant: { id: R, name: 'Default Test Restaurant (as ordered)' },
  placedAt: '2026-12-14T06:30:00.000Z',
  fulfilment: 'delivery',
  customer: { name: 'Asha Gurung', phone: '9801234567', address: 'Ward 4, Lakeside', landmark: 'Near the temple' },
  notes: 'Less spicy',
  lines: [{ itemId: 'gone-dish', name: 'Retired Dish', unitPrice: 300, quantity: 2, lineTotal: 600 }],
  summary: { itemCount: 2, subtotal: 600, fulfilment: 'delivery', deliveryFee: 100, total: 700 },
};

describe('OrderConfirmationComponent', () => {
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let store: Map<string, string>;

  beforeEach(async () => {
    store = new Map([[ORDERS_STORAGE_KEY, JSON.stringify([ORDER, { ...ORDER, reference: 'UB-20261214-PICK', restaurant: { id: OTHER_RESTAURANT_ID, name: 'Other Test Restaurant' }, fulfilment: 'pickup', customer: { name: 'Bikash', phone: '9712345678' }, notes: '', summary: { ...ORDER.summary, fulfilment: 'pickup', deliveryFee: 0, total: 600 } }])]]);
    params$ = new BehaviorSubject(convertToParamMap({ reference: ORDER.reference }));
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [OrderConfirmationComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: params$ } },
        { provide: RestaurantService, useValue: { getRestaurant: (id: string) => of(RESTAURANT_FIXTURE.restaurants.find((r) => r.id === id) ?? null) } },
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: { getItem: (k: string) => store.get(k) ?? null, setItem: () => undefined, removeItem: () => undefined } },
      ],
    }).compileComponents();
  });

  function render() {
    const fixture = TestBed.createComponent(OrderConfirmationComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, text: (s: string) => el.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() };
  }

  it('shows the saved snapshot with the exact demo wording, even for dishes no longer on the menu', () => {
    const { el, text } = render();
    expect(text('h1')).toBe('Order placed (demo)');
    expect(text('.confirmation__notice')).toBe(DEMO_CONFIRMATION_NOTICE);
    expect(DEMO_CONFIRMATION_NOTICE).toBe('This is a demonstration. No restaurant has received this order and no payment was taken.');
    expect(text('.confirmation__reference')).toBe('UB-20261214-K7QX');
    expect(el.textContent).toContain('Ward 4, Lakeside');
    expect(el.textContent).toContain('Near the temple');
    expect(el.textContent).toContain('Less spicy');
    expect(text('.confirmation__item > span:first-child')).toContain('Retired Dish × 2');
    expect(text('.confirmation__unit')).toBe('NPR 300 each');
    expect(text('.confirmation__line-total')).toBe('NPR 600');
    const rows = Array.from(el.querySelectorAll('.summary__row')).map((r) => Array.from(r.children).map((c) => c.textContent?.trim()).join(' = '));
    expect(rows).toEqual(['Subtotal (2 items) = NPR 600', 'Delivery fee = NPR 100', 'Total = NPR 700']);
    expect(Array.from(el.querySelectorAll('.confirmation__actions a')).map((a) => a.getAttribute('href'))).toEqual([`/restaurants/${R}/menu`, '/']);
    expect(text('.confirmation__actions a')).toBe('Back to Default Test Restaurant (as ordered) menu');
    expect(el.querySelector('.confirmation__facts')?.textContent).toContain('RestaurantDefault Test Restaurant (as ordered)');
    expect(el.textContent).not.toMatch(/paid|payment received|card|cash/i);
  });

  it('shows pickup orders as "Pickup — free" without an address', () => {
    params$.next(convertToParamMap({ reference: 'UB-20261214-PICK' }));
    const { el, text } = render();
    expect(text('#confirmation-details-title')).toBe('Pickup — free');
    expect(el.textContent).not.toContain('Delivery address');
  });

  it('shows each order with its own restaurant, whichever order is opened', () => {
    params$.next(convertToParamMap({ reference: 'UB-20261214-PICK' }));
    const { el } = render();
    expect(el.querySelector('.confirmation__facts')?.textContent).toContain('Other Test Restaurant');
    expect(el.querySelector('.confirmation__actions a')?.getAttribute('href')).toBe(`/restaurants/${OTHER_RESTAURANT_ID}/menu`);
  });

  it('shows Order not found for unknown or malformed references', () => {
    for (const reference of ['UB-20261214-NONE', 'not-a-ref']) {
      params$.next(convertToParamMap({ reference }));
      const { el, text } = render();
      expect(text('h1')).withContext(reference).toBe('Order not found');
      expect(el.querySelector('.confirmation__actions a')?.getAttribute('href')).toBe('/restaurants');
    }
  });

  it('titles the page from the saved order', () => {
    const resolve = (reference: string) => TestBed.runInInjectionContext(() =>
      orderTitleResolver({ paramMap: convertToParamMap({ reference }) } as ActivatedRouteSnapshot, {} as never));
    expect(resolve(ORDER.reference)).toBe('Order UB-20261214-K7QX | Urban Bites');
    expect(resolve('UB-20261214-NONE')).toBe('Order not found | Urban Bites');
  });
});
