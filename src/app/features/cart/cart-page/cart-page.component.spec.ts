import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';

import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { OfferService } from '../../../core/services/offer.service';
import { OFFER_SERVICE_STUB, offerById } from '../../../testing/offer-fixture';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { SharedModule } from '../../../shared/shared.module';
import { MENU_FIXTURE, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { CartPageComponent } from './cart-page.component';

describe('CartPageComponent', () => {
  let fixture: ComponentFixture<CartPageComponent>;
  let cart: CartService;
  const [a1, a2, b1] = MENU_FIXTURE.items;

  async function configure(offerService: unknown = OFFER_SERVICE_STUB): Promise<void> {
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
        { provide: OfferService, useValue: offerService },
      ],
    }).compileComponents();
    cart = TestBed.inject(CartService);
    fixture = TestBed.createComponent(CartPageComponent);
  }

  beforeEach(() => configure());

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
  describe('offers', () => {
    const offerRow = (id: string) => el().querySelector<HTMLElement>(`[data-offer="${id}"]`);
    const rowText = (id: string) => offerRow(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const summaryRows = () => Array.from(el().querySelectorAll('.summary__row, .offer-totals div')).map((r) =>
      Array.from(r.children).map((c) => c.textContent?.replace(/\s+/g, ' ').trim()).join(' | '),
    );

    it("lists only the cart restaurant's active offers to add, and adds one from there", () => {
      cart.add(a1);
      fixture.detectChanges();
      const items = Array.from(el().querySelectorAll('[data-add-offer]')).map((i) => i.getAttribute('data-add-offer'));
      expect(items).toEqual(['r-combo', 'r-bogo', 'r-npr-one']);
      el().querySelector<HTMLButtonElement>('button[aria-label="Add Test Combo to cart"]')!.click();
      fixture.detectChanges();
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
      expect(offerRow('r-combo')).not.toBeNull();
    });

    it('shows a combo with its dishes, prices, saving and a quantity stepper up to 20', fakeAsync(() => {
      cart.add(a1);
      cart.addOffer(offerById('r-combo'));
      fixture.detectChanges();
      expect(rowText('r-combo')).toContain('Offer applied');
      expect(Array.from(offerRow('r-combo')!.querySelectorAll('.offer__items li')).map((li) => li.textContent?.trim()))
        .toEqual(['1 × Alpha Dumpling', '1 × Beta Soda']);
      expect(rowText('r-combo')).toContain('Regular price NPR 190 · Offer price NPR 150 · You save NPR 40');
      expect(offerRow('r-combo')!.querySelector('.line__total')?.textContent).toContain('NPR 150');

      offerRow('r-combo')!.querySelector<HTMLButtonElement>('button[aria-label="Increase quantity of Test Combo"]')!.click();
      tick(60);
      fixture.detectChanges();
      expect(cart.offerQuantityOf('r-combo')).toBe(2);
      expect(offerRow('r-combo')!.querySelector('.line__total')?.textContent).toContain('NPR 300');
      expect(text('[role=status][aria-live=polite]')).toBe('Test Combo: quantity 2.');

      cart.setOfferQuantity('r-combo', 20);
      fixture.detectChanges();
      expect(rowText('r-combo')).toContain('Maximum of 20 per order.');
      expect(el().querySelector('button[aria-label="Add Test Combo to cart"]')?.hasAttribute('disabled')).toBeTrue();
    }));

    it('shows a held offer with its shortfall, does not charge it and blocks checkout', () => {
      cart.add(a1); // 100 of the 200 needed
      cart.addOffer(offerById('r-npr-one'));
      fixture.detectChanges();
      expect(rowText('r-npr-one')).toContain('Offer on hold');
      expect(rowText('r-npr-one')).toContain('Add NPR 100 more of other menu items to use this offer (NPR 100 of NPR 200 so far).');
      expect(rowText('r-npr-one')).toContain('Only regular menu items count toward the minimum.');
      expect(offerRow('r-npr-one')!.querySelector('.line__total')?.textContent?.trim()).toBe('Not charged');
      expect(rowText('r-npr-one')).toContain('Once per order.');
      expect(offerRow('r-npr-one')!.querySelector('app-quantity-stepper')).toBeNull();
      expect(summaryRows()).toContain('Total | NPR 200');
      expect(el().querySelector('a[href="/checkout"]')).toBeNull();
      expect(el().querySelector('button.cart-page__checkout')?.hasAttribute('disabled')).toBeTrue();
      expect(text('#checkout-blocked')).toBe('An offer is on hold. Add more menu items to unlock it, or remove it, to check out.');
    });

    it('applies Buy 1 Get 1 Free at its minimum and reconciles every figure with the pricing', () => {
      cart.add(a1, 3); // 300: exactly the minimum
      cart.addOffer(offerById('r-bogo'));
      fixture.detectChanges();
      expect(rowText('r-bogo')).toContain('Offer applied');
      expect(rowText('r-bogo')).toContain('2 × Alpha Curry (1 free)');
      expect(rowText('r-bogo')).toContain('You get 2 Alpha Currys and pay for 1.');
      expect(rowText('r-bogo')).toContain('Unlocked by NPR 300 of other menu items.');
      expect(summaryRows()).toEqual([
        'Menu items | NPR 300', 'Offers | NPR 250', 'Offer savings | NPR 250', 'Counts toward offer minimums | NPR 300',
        'Subtotal (5 items) | NPR 550', 'Delivery fee | NPR 100', 'Total | NPR 650',
      ]);
      expect(el().querySelector('#checkout-blocked')).toBeNull();
      expect(el().querySelector('a.cart-page__checkout')?.getAttribute('href')).toBe('/checkout');
    });

    it('removes an offer, leaving a normal cart that can go to checkout again', fakeAsync(() => {
      cart.add(a1);
      cart.addOffer(offerById('r-combo'));
      fixture.detectChanges();
      el().querySelector<HTMLButtonElement>('button[aria-label="Remove Test Combo from cart"]')!.click();
      fixture.detectChanges();
      tick(60);
      fixture.detectChanges();
      expect(offerRow('r-combo')).toBeNull();
      expect(text('[role=status][aria-live=polite]')).toBe('Test Combo removed from your cart.');
      expect(el().querySelector('a.cart-page__checkout')?.getAttribute('href')).toBe('/checkout');
      expect(el().querySelector('#checkout-blocked')).toBeNull();
    }));

    it('blocks checkout for a cart holding only a held offer, with nothing charged', () => {
      cart.addOffer(offerById('r-bogo'));
      fixture.detectChanges();
      expect(summaryRows()).toContain('Total | NPR 0');
      expect(el().querySelector('button.cart-page__checkout')?.hasAttribute('disabled')).toBeTrue();
    });
  });

  it('says when items cannot be priced, leaves them out of the total, blocks checkout and lets you remove them', async () => {
    TestBed.resetTestingModule();
    await configure({ getOffers: () => throwError(() => new Error('offline')), getRestaurantOffers: () => throwError(() => new Error('offline')) });
    cart.add(a1);
    cart.addOffer(offerById('r-combo'));
    fixture.detectChanges();
    expect(text('.cart-page__unpriced span')).toBe("One item in your cart can't be priced right now and isn't included in the total.");
    expect(el().querySelector('[data-offer]')).toBeNull();
    expect(el().querySelector('.summary__row--total')?.textContent).toContain('NPR 200');
    expect(text('#checkout-blocked')).toBe("Remove the items that can't be priced before checking out.");
    el().querySelector<HTMLButtonElement>('.cart-page__unpriced button')!.click();
    fixture.detectChanges();
    expect(cart.offerQuantityOf('r-combo')).toBe(0);
    expect(el().querySelector('.cart-page__unpriced')).toBeNull();
    expect(el().querySelector('a.cart-page__checkout')).not.toBeNull();
  });
});
