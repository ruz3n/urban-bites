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
import { RestaurantHomeComponent } from './restaurant-home.component';

describe('RestaurantHomeComponent combos and deals', () => {
  function render(restaurantId: string, offers = OFFER_SERVICE_STUB) {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [RestaurantHomeComponent],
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
    const section = (fixture.nativeElement as HTMLElement).querySelector('.home__combos')!;
    return { fixture, section };
  }

  it("lists only this restaurant's active offers and adds one through the cart", () => {
    const { section } = render(R);
    expect(Array.from(section.querySelectorAll('[data-offer]')).map((li) => li.getAttribute('data-offer'))).toEqual(['r-combo', 'r-bogo', 'r-npr-one']);
    expect(section.textContent).not.toContain('No combos or deals');
    section.querySelector<HTMLButtonElement>('button[aria-label="Add Test Combo to cart"]')!.click();
    expect(TestBed.inject(CartService).offerQuantityOf('r-combo')).toBe(1);
  });

  it('still says there are no deals when a restaurant has none, or offers fail to load', () => {
    expect(render(OTHER_RESTAURANT_ID, { ...OFFER_SERVICE_STUB, getRestaurantOffers: () => of([]) }).section.textContent).toContain('No combos or deals are available right now.');
    TestBed.resetTestingModule();
    const failing = render(R, { ...OFFER_SERVICE_STUB, getRestaurantOffers: () => throwError(() => new Error('offline')) });
    expect(failing.section.textContent).toContain('No combos or deals are available right now.');
    expect(failing.section.querySelector('[data-offer]')).toBeNull();
  });
});
