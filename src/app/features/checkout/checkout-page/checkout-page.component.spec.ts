import { ComponentFixture, TestBed, fakeAsync, flush, flushMicrotasks, tick } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { ORDER_REFERENCE_FACTORY, OrderPlacementError, OrderService } from '../../../core/services/order.service';
import { SharedModule } from '../../../shared/shared.module';
import { MENU_FIXTURE, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { CheckoutPageComponent } from './checkout-page.component';

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

describe('CheckoutPageComponent', () => {
  let fixture: ComponentFixture<CheckoutPageComponent>;
  let cart: CartService;
  let router: Router;
  const [a1, a2] = MENU_FIXTURE.items;
  let knownRestaurants: typeof RESTAURANT_FIXTURE.restaurants;

  beforeEach(async () => {
    knownRestaurants = RESTAURANT_FIXTURE.restaurants;
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, ReactiveFormsModule, SharedModule],
      declarations: [CheckoutPageComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: new MemoryStorage() },
        { provide: RestaurantService, useValue: { getRestaurant: (id: string) => of(knownRestaurants.find((r) => r.id === id) ?? null) } },
        { provide: ORDER_REFERENCE_FACTORY, useValue: () => 'UB-20261214-TEST' },
      ],
    }).compileComponents();
    cart = TestBed.inject(CartService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(CheckoutPageComponent);
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement>(s: string) => el().querySelector<T>(s)!;
  const text = (s: string) => el().querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim();
  const type = (selector: string, value: string) => {
    const input = q<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  };
  const rows = () => Array.from(el().querySelectorAll('.summary__row')).map((r) =>
    Array.from(r.children).map((c) => c.textContent?.trim()).join(' = '));
  const submit = () => q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));

  it('shows an empty state with no form when the cart is empty', () => {
    fixture.detectChanges();
    expect(text('h1')).toBe('Checkout');
    expect(text('.checkout__empty-title')).toBe('Your cart is empty');
    expect(el().querySelector('form')).toBeNull();
    expect(el().querySelector('.checkout__empty a')?.getAttribute('href')).toBe('/restaurants');
  });

  it('defaults to delivery and shows a read-only review with the NPR 100 fee and Edit cart link', () => {
    cart.add(a1, 2);
    fixture.detectChanges();
    expect(q<HTMLInputElement>('input[value=delivery]').checked).toBeTrue();
    const item = q('.checkout__item');
    expect(Array.from(item.children).map((c) => c.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Alpha Dumpling × 2', 'NPR 200']);
    expect(rows()).toEqual(['Subtotal (2 items) = NPR 200', 'Delivery fee = NPR 100', 'Total = NPR 300']);
    expect(el().querySelector('a.checkout__edit')?.getAttribute('href')).toBe('/cart');
    expect(text('.checkout__restaurant')).toBe('From Default Test Restaurant');
    expect(el().querySelector('app-quantity-stepper')).toBeNull();
    expect(text('.checkout__demo')).toContain('no payment is taken');
    const labels = Array.from(el().querySelectorAll('.checkout__option')).map((l) => l.textContent?.trim());
    expect(labels).toEqual(['Delivery — NPR 100', 'Pickup — free']);
  });

  it('switching to pickup hides the address, recalculates and announces the total', () => {
    cart.add(a2);
    fixture.detectChanges();
    expect(el().querySelector('#checkout-address')).toBeTruthy();
    q<HTMLInputElement>('input[value=pickup]').click();
    fixture.detectChanges();
    expect(el().querySelector('#checkout-address')).toBeNull();
    expect(rows()).toEqual(['Subtotal (1 item) = NPR 250', 'Pickup = Free', 'Total = NPR 250']);
    expect(text('.checkout > [role=status]')).toBe('Pickup selected. Pickup is free. Total NPR 250.');
    q<HTMLInputElement>('input[value=delivery]').click();
    fixture.detectChanges();
    expect(text('.checkout > [role=status]')).toBe('Delivery selected. Delivery fee NPR 100. Total NPR 350.');
  });

  it('shows field errors only after the field is left', () => {
    cart.add(a1);
    fixture.detectChanges();
    expect(el().querySelector('.ub-error')).toBeNull();
    type('#checkout-phone', '9612345678');
    fixture.detectChanges();
    expect(text('#checkout-phone-error')).toContain('starting with 97 or 98');
    expect(q('#checkout-phone').getAttribute('aria-invalid')).toBe('true');
    expect(q('#checkout-phone').getAttribute('aria-describedby')).toBe('checkout-phone-hint checkout-phone-error');
    expect(q('#checkout-phone').getAttribute('type')).toBe('tel');
    expect(q('#checkout-name').getAttribute('autocomplete')).toBe('name');
  });

  it('on invalid submission shows a linked error summary, focuses it and places nothing', fakeAsync(() => {
    cart.add(a1);
    fixture.detectChanges();
    const place = spyOn(TestBed.inject(OrderService), 'placeOrder').and.callThrough();
    submit();
    fixture.detectChanges();
    tick();
    const links = Array.from(el().querySelectorAll<HTMLAnchorElement>('.checkout__errors a'));
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['#checkout-name', '#checkout-phone', '#checkout-address']);
    expect(document.activeElement).toBe(q('.checkout__errors'));
    links[1].click();
    expect(document.activeElement).toBe(q('#checkout-phone'));
    expect(place).not.toHaveBeenCalled();
    expect(cart.quantityOf('a1')).toBe(1);
  }));

  it('does not require an address for pickup', fakeAsync(() => {
    cart.add(a1);
    fixture.detectChanges();
    type('#checkout-name', 'Asha');
    type('#checkout-phone', '9801234567');
    q<HTMLInputElement>('input[value=pickup]').click();
    fixture.detectChanges();
    submit();
    flush();
    expect(router.navigate).toHaveBeenCalledWith(['/order', 'UB-20261214-TEST'], { replaceUrl: true });
  }));

  it('places a valid delivery order once, clears the cart and replaces history', fakeAsync(() => {
    cart.add(a1, 2);
    fixture.detectChanges();
    type('#checkout-name', 'Asha Gurung');
    type('#checkout-phone', '9801234567');
    type('#checkout-address', 'Ward 4, Lakeside');
    fixture.detectChanges();
    const place = spyOn(TestBed.inject(OrderService), 'placeOrder').and.callThrough();
    submit();
    submit();
    fixture.detectChanges();
    expect(text('button[type=submit]')).toBe('Placing order…');
    flush();
    fixture.detectChanges();
    expect(place).toHaveBeenCalledTimes(1);
    expect(place.calls.mostRecent().args[0]).toEqual({
      fulfilment: 'delivery',
      customer: { name: 'Asha Gurung', phone: '9801234567', address: 'Ward 4, Lakeside', landmark: '' },
      notes: '',
    });
    expect(cart.quantityOf('a1')).toBe(0);
    expect(TestBed.inject(OrderService).getOrder('UB-20261214-TEST')?.restaurant).toEqual({ id: R, name: 'Default Test Restaurant' });
    expect(router.navigate).toHaveBeenCalledWith(['/order', 'UB-20261214-TEST'], { replaceUrl: true });
    expect(el().querySelector('.checkout__empty')).toBeNull();
  }));

  it('keeps the cart and explains when the order cannot be saved', fakeAsync(() => {
    cart.add(a1);
    fixture.detectChanges();
    spyOn(TestBed.inject(OrderService), 'placeOrder').and.rejectWith(new OrderPlacementError('storage-write'));
    type('#checkout-name', 'Asha');
    type('#checkout-phone', '9801234567');
    type('#checkout-address', 'Lakeside');
    submit();
    flushMicrotasks();
    fixture.detectChanges();
    tick();
    expect(text('.checkout__place-error')).toContain("hasn't been placed. Your cart is unchanged.");
    expect(document.activeElement).toBe(q('.checkout__place-error'));
    expect(cart.quantityOf('a1')).toBe(1);
    expect(text('button[type=submit]')).toBe('Place order');
    expect(router.navigate).not.toHaveBeenCalled();
  }));

  it('refuses to place an order when the cart restaurant is not valid, keeping the cart', fakeAsync(() => {
    cart.add(a1);
    knownRestaurants = [];
    fixture.detectChanges();
    type('#checkout-name', 'Asha');
    type('#checkout-phone', '9801234567');
    type('#checkout-address', 'Lakeside');
    submit();
    flush();
    fixture.detectChanges();
    expect(text('.checkout__place-error')).toContain("the order hasn't been placed");
    expect(cart.quantityOf('a1')).toBe(1);
    expect(TestBed.inject(OrderService).getOrders()).toEqual([]);
    expect(router.navigate).not.toHaveBeenCalled();
  }));
});
