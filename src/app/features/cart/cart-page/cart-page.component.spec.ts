import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { SharedModule } from '../../../shared/shared.module';
import { MENU_FIXTURE, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { CartPageComponent } from './cart-page.component';

describe('CartPageComponent', () => {
  let fixture: ComponentFixture<CartPageComponent>;
  let cart: CartService;
  const [a1, a2, b1] = MENU_FIXTURE.items;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [CartPageComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
        {
          provide: RestaurantService,
          useValue: { getRestaurant: (id: string) => of(RESTAURANT_FIXTURE.restaurants.find((r) => r.id === id) ?? null) },
        },
      ],
    }).compileComponents();
    cart = TestBed.inject(CartService);
    fixture = TestBed.createComponent(CartPageComponent);
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const text = (selector: string) => el().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  it('shows the empty state with a way back to the menu and no summary', () => {
    fixture.detectChanges();
    expect(text('h1')).toBe('Your cart');
    expect(text('.cart-page__empty-title')).toBe('Your cart is empty');
    expect(el().querySelector('.cart-page__empty a')?.getAttribute('href')).toBe('/restaurants');
    expect(el().querySelector('app-order-summary')).toBeNull();
    expect(el().querySelector('a[href="/checkout"]')).toBeNull();
    expect(el().textContent).not.toContain('Delivery fee');
  });

  it('lists each dish and an order summary of subtotal, NPR 100 delivery and total', () => {
    cart.add(a1, 2);
    cart.add(b1);
    fixture.detectChanges();
    const lines = el().querySelectorAll('.line');
    expect(lines.length).toBe(2);
    expect(lines[0].querySelector('.line__name a')?.getAttribute('href')).toBe(`/restaurants/${R}/menu/a1`);
    expect(lines[0].querySelector('img')?.getAttribute('alt')).toBe('Alt a1');
    expect(lines[0].querySelector('.line__total')?.textContent).toContain('NPR 200');
    const rows = Array.from(el().querySelectorAll('.summary__row')).map((r) =>
      Array.from(r.children).map((c) => c.textContent?.replace(/\s+/g, ' ').trim()).join(' | '),
    );
    expect(rows).toEqual(['Subtotal (3 items) | NPR 290', 'Delivery fee | NPR 100', 'Total | NPR 390']);
    expect(text('.summary__note')).toBe('Free if you choose pickup at checkout.');
    const checkout = el().querySelector<HTMLAnchorElement>('a.cart-page__checkout');
    expect(checkout?.textContent?.trim()).toBe('Proceed to checkout');
    expect(checkout?.getAttribute('href')).toBe('/checkout');
    expect(el().textContent).not.toMatch(/VAT|service charge|tax/i);
  });

  it('changes quantities with the stepper and announces them', fakeAsync(() => {
    cart.add(a2);
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('button[aria-label="Increase quantity of Alpha Curry"]')!.click();
    tick(60);
    fixture.detectChanges();
    expect(cart.quantityOf('a2')).toBe(2);
    expect(text('.line__total')).toContain('NPR 500');
    expect(text('[role=status][aria-live=polite]')).toBe('Alpha Curry: quantity 2.');
  }));

  it('shows the limit at 20 per dish', () => {
    cart.add(MENU_FIXTURE.items[1], 20);
    fixture.detectChanges();
    expect(text('.line__limit')).toBe('Maximum of 20 per dish.');
    expect(el().querySelector('button[aria-label="Increase quantity of Alpha Curry"]')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('removes a dish and moves focus to the next one, then to the heading', fakeAsync(() => {
    cart.add(a1);
    cart.add(b1);
    fixture.detectChanges();
    el().querySelector<HTMLButtonElement>('button[aria-label="Remove Alpha Dumpling from cart"]')!.click();
    fixture.detectChanges();
    tick(60);
    expect(cart.quantityOf('a1')).toBe(0);
    expect(document.activeElement?.textContent).toBe('Beta Soda');

    el().querySelector<HTMLButtonElement>('button[aria-label="Remove Beta Soda from cart"]')!.click();
    fixture.detectChanges();
    tick(60);
    expect(document.activeElement?.tagName).toBe('H1');
    expect(text('.cart-page__empty-title')).toBe('Your cart is empty');
  }));

  it('explains when the cart cannot be saved on this device', () => {
    fixture.detectChanges();
    expect(text('.cart-page__notice')).toContain('only last for this visit');
  });

  it('names the restaurant the dishes come from and links each dish under it', () => {
    const cart = TestBed.inject(CartService);
    cart.add(MENU_FIXTURE.items[0]);
    fixture.detectChanges();
    const from = fixture.nativeElement.querySelector('.cart-page__restaurant') as HTMLElement;
    expect(from.textContent?.replace(/\s+/g, ' ').trim()).toBe('From Default Test Restaurant');
    expect(from.querySelector('a')?.getAttribute('href')).toBe(`/restaurants/${R}`);
    expect(fixture.nativeElement.querySelector('.line__name a')?.getAttribute('href')).toBe(`/restaurants/${R}/menu/a1`);
  });
});
