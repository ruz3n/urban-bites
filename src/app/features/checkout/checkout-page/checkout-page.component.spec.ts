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
import { Offer } from '../../../core/models/offer.models';
import { OfferService } from '../../../core/services/offer.service';
import { OFFER_SERVICE_STUB, offerById } from '../../../testing/offer-fixture';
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
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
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
      expectedTotal: 300, // the total the page showed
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
    expect(text('.checkout__place-error')).toContain("this order can't be placed");
    expect(cart.quantityOf('a1')).toBe(1);
    expect(TestBed.inject(OrderService).getOrders()).toEqual([]);
    expect(router.navigate).not.toHaveBeenCalled();
  }));

  describe('offers', () => {
    const fillPickup = () => {
      q<HTMLInputElement>('input[value=pickup]').click();
      type('#checkout-name', 'Asha');
      type('#checkout-phone', '9801234567');
    };
    const offerText = (id: string) => el().querySelector<HTMLElement>(`[data-offer="${id}"]`)?.innerText.replace(/\s+/g, ' ').trim();
    const placeButton = () => q<HTMLButtonElement>('button[type=submit]');

    it('shows a combo with its items, regular price and saving, and places it as a version 3 order', fakeAsync(() => {
      cart.add(a1);
      cart.addOffer(offerById('r-combo'));
      fixture.detectChanges();
      expect(offerText('r-combo')).toBe('Offer applied Test Combo 1 × Alpha Dumpling, 1 × Beta Soda Regular price NPR 190 · You save NPR 40 NPR 150');
      expect(Array.from(el().querySelectorAll<HTMLElement>('.checkout__offer-totals div')).map((d) => d.innerText.replace(/\s+/g, ' ').trim())).toEqual([
        'Menu items NPR 100', 'Offers NPR 150', 'Offer savings NPR 40', 'Counts toward offer minimums NPR 100',
      ]);
      expect(rows()).toEqual(['Subtotal (3 items) = NPR 250', 'Delivery fee = NPR 100', 'Total = NPR 350']); // 1 dish + a 2-dish combo
      expect(el().querySelector('#checkout-problem')).toBeNull();
      fillPickup();
      fixture.detectChanges();
      expect(rows()).toEqual(['Subtotal (3 items) = NPR 250', 'Pickup = Free', 'Total = NPR 250']);
      submit();
      flush();
      const [order] = TestBed.inject(OrderService).getOrders();
      expect(order.version === 3 && order.offers.map((o) => [o.offerId, o.price])).toEqual([['r-combo', 150]]);
      expect(order.summary.total).toBe(250);
      expect(router.navigate).toHaveBeenCalledWith(['/order', 'UB-20261214-TEST'], { replaceUrl: true });
      expect(cart.hasItems).toBeFalse();
    }));

    it('shows Buy 1 Get 1 Free with its free unit, and the NPR 1 deal at its exact minimums', () => {
      cart.add(a1, 3); // 300: both minimums met
      cart.addOffer(offerById('r-bogo'));
      cart.addOffer(offerById('r-npr-one'));
      fixture.detectChanges();
      expect(offerText('r-bogo')).toBe('Offer applied Test BOGO 2 × Alpha Curry (1 free) Regular price NPR 500 · You save NPR 250 NPR 250');
      expect(offerText('r-npr-one')).toBe('Offer applied Test NPR 1 1 × Beta Soda Regular price NPR 90 · You save NPR 89 NPR 1');
      expect(rows()).toEqual(['Subtotal (6 items) = NPR 551', 'Delivery fee = NPR 100', 'Total = NPR 651']);
      expect(placeButton().disabled).toBeFalse();
    });

    it('opened directly with a held offer: explains why, links to the cart and disables placing', fakeAsync(() => {
      cart.add(a1); // 100 < 200
      cart.addOffer(offerById('r-npr-one'));
      fixture.detectChanges();
      expect(offerText('r-npr-one')).toContain('Offer on hold');
      expect(offerText('r-npr-one')).toContain('Not charged');
      expect(text('#checkout-problem')).toContain('An offer in your cart is on hold');
      expect(el().querySelector('#checkout-problem a')?.getAttribute('href')).toBe('/cart');
      expect(placeButton().disabled).toBeTrue();
      expect(placeButton().getAttribute('aria-describedby')).toBe('checkout-problem');
      fillPickup();
      submit(); // e.g. a scripted submit: the order service refuses it too
      flush();
      fixture.detectChanges();
      expect(text('.checkout__place-error[role=alert]')).toContain('Your cart is unchanged.');
      expect(TestBed.inject(OrderService).getOrders()).toEqual([]);
      expect(cart.offerQuantityOf('r-npr-one')).toBe(1);
      expect(router.navigate).not.toHaveBeenCalled();
    }));

    it('blocks placing as soon as an offer becomes held while checkout is open, and unblocks when fixed', () => {
      cart.add(a1, 2);
      cart.addOffer(offerById('r-npr-one'));
      fixture.detectChanges();
      expect(placeButton().disabled).toBeFalse();
      cart.setQuantity('a1', 1);
      fixture.detectChanges();
      expect(placeButton().disabled).toBeTrue();
      expect(text('#checkout-problem')).toContain('on hold');
      cart.setQuantity('a1', 2);
      fixture.detectChanges();
      expect(placeButton().disabled).toBeFalse();
    });

    it('refuses to place an order whose total changed since it was shown, keeping the cart', fakeAsync(() => {
      cart.addOffer(offerById('r-combo'));
      fixture.detectChanges();
      fillPickup();
      const offers = TestBed.inject(OfferService);
      spyOn(offers, 'getOffers').and.returnValue(of(dearerCombo()));
      submit();
      flush();
      fixture.detectChanges();
      expect(text('.checkout__place-error[role=alert]')).toContain('Prices or offers changed');
      expect(TestBed.inject(OrderService).getOrders()).toEqual([]);
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
    }));

    function dearerCombo() {
      return [{ ...offerById('r-combo'), price: 170 } as Offer];
    }
  });
});
