import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';

import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { OfferService } from '../../../core/services/offer.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { SharedModule } from '../../../shared/shared.module';
import { MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { OFFER_SERVICE_STUB } from '../../../testing/offer-fixture';
import { RestaurantOffersComponent } from '../restaurant-offers/restaurant-offers.component';
import { RestaurantHomeComponent } from './restaurant-home.component';

describe('RestaurantHomeComponent special offers', () => {
  function render(restaurantId: string, offers = OFFER_SERVICE_STUB) {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [RestaurantHomeComponent, RestaurantOffersComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ restaurantId })) } },
        { provide: RestaurantService, useValue: { getRestaurant: (id: string) => of(RESTAURANT_FIXTURE.restaurants.find((r) => r.id === id) ?? null) } },
        {
          provide: MenuService,
          useValue: {
            getAllMenus: () => of(MULTI_MENU_FIXTURE),
            getRestaurantMenu: (id: string) => of({ ...MULTI_MENU_FIXTURE, categories: MULTI_MENU_FIXTURE.categories.filter((c) => c.restaurantId === id), items: MULTI_MENU_FIXTURE.items.filter((i) => i.restaurantId === id) }),
          },
        },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: offers },
      ],
    });
    const fixture = TestBed.createComponent(RestaurantHomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, section: el.querySelector('app-restaurant-offers')! };
  }

  it("shows this restaurant's offers right after the hero, before its categories and featured dishes", () => {
    const { el, section } = render(R);
    const headings = Array.from(el.querySelectorAll('h1, h2, h3')).map((h) => h.textContent?.trim());
    expect(headings.slice(0, 6)).toEqual(['Default Test Restaurant', 'Special Offers', 'Combo Deals', 'Buy 1 Get 1 Free', 'NPR 1 Deals', 'Browse by category']);
    expect(Array.from(section.querySelectorAll('[data-offer]')).map((li) => li.getAttribute('data-offer'))).toEqual(['r-combo', 'r-bogo', 'r-npr-one']);
    section.querySelector<HTMLButtonElement>('button[aria-label="Add Test Combo to cart"]')!.click();
    expect(TestBed.inject(CartService).offerQuantityOf('r-combo')).toBe(1);
  });

  it('keeps the empty state for a restaurant with no offers, or when offers fail to load', () => {
    expect(render(OTHER_RESTAURANT_ID, { ...OFFER_SERVICE_STUB, getRestaurantOffers: () => of([]) }).section.textContent).toContain('No combos or deals are available right now.');
    TestBed.resetTestingModule();
    const failing = render(R, { ...OFFER_SERVICE_STUB, getRestaurantOffers: () => throwError(() => new Error('offline')) });
    expect(failing.section.textContent).toContain('No combos or deals are available right now.');
    expect(failing.section.querySelector('[data-offer]')).toBeNull();
    expect(failing.el.querySelector('#browse-heading')).not.toBeNull();
  });
});
