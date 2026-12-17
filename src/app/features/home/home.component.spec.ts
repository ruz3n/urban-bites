import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';

import { CART_STORAGE } from '../../core/services/cart-storage';
import { CartService } from '../../core/services/cart.service';
import { MenuService } from '../../core/services/menu.service';
import { RestaurantService } from '../../core/services/restaurant.service';
import { SharedModule } from '../../shared/shared.module';
import { MENU_FIXTURE_SORTED as MENU_FIXTURE, RESTAURANT_FIXTURE } from '../../testing/menu-fixture';
import { FEATURED_LIMIT, HomeComponent } from './home.component';
import { PromoCarouselComponent } from './promo-carousel/promo-carousel.component';
import { CategoryCarouselComponent } from './category-carousel/category-carousel.component';
import { SpecialOffersComponent } from './special-offers/special-offers.component';
import { OfferService } from '../../core/services/offer.service';
import { OFFER_SERVICE_STUB } from '../../testing/offer-fixture';

describe('HomeComponent', () => {
  it('shows the offers carousel instead of the old hero, then category browsing, combos and featured dishes', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANT_FIXTURE.restaurants) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(el.querySelector('h1')?.textContent).toBe('Urban Bites');
    expect(el.querySelector('.hero')).toBeNull();
    expect(el.textContent).not.toContain('Nepali favourites and café classics');
    expect(el.textContent).not.toContain('Browse the menu');
    expect(el.querySelectorAll('.promo__slide').length).toBe(3);
    // The carousel comes first, before every section below it.
    const promo = el.querySelector('app-promo-carousel')!;
    expect(promo.compareDocumentPosition(el.querySelector('.home__browse')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(Array.from(el.querySelectorAll('section:not(.promo) h2')).map((h) => h.textContent?.trim())).toEqual([
      'Browse by category',
      'Combo Deals',
      'Buy 1 Get 1 Free',
      'NPR 1 Deals',
      'Featured dishes',
    ]);
    expect(el.textContent).not.toContain('Explore the menu');
    expect(el.querySelectorAll('.home__featured app-food-card').length).toBe(1);
  });

  it('links each category, pictured by its featured or first dish, to its platform-wide category page', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANT_FIXTURE.restaurants) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.cats__link'),
    );

    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/categories/cafe-a', '/categories/cat-b']);
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Café A', 'Cat B']);
    // Cat A's featured dish is a1; Cat B has no featured dish, so its first dish b1 is used.
    expect(links.map((a) => a.querySelector('img')?.getAttribute('src'))).toEqual([
      'assets/images/menu/a1-400.webp',
      'assets/images/menu/b1-400.webp',
    ]);
    // The image is decorative: the category name is the link's accessible name.
    expect(links.every((a) => a.querySelector('img')?.getAttribute('alt') === '')).toBeTrue();
  });

  it('leaves out categories with no dishes', async () => {
    const menu = {
      ...MENU_FIXTURE,
      categories: [...MENU_FIXTURE.categories, { id: 'cat-c', restaurantId: MENU_FIXTURE.categories[0].restaurantId, name: 'Empty', description: 'None.', order: 3 }],
    };
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(menu), getAllMenus: () => of(menu) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANT_FIXTURE.restaurants) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.cats__link').length).toBe(2);
  });

  it('has no Combos & deals section or its "Browse the full menu" link', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANT_FIXTURE.restaurants) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.home__combos, #combos-heading')).toBeNull();
    expect(el.textContent).not.toContain('Combos');
    expect(el.textContent).not.toContain('No combos or deals are available right now.');
    expect(el.textContent).not.toContain('Browse the full menu');
    expect(el.querySelector('a[href="/menu"]')).toBeNull();
    // The sections around it are still there.
    expect(el.querySelector('app-promo-carousel')).not.toBeNull();
    expect(el.querySelector('.home__browse app-category-carousel')).not.toBeNull();
    expect(el.querySelector('.home__featured app-food-card')).not.toBeNull();
  });

  it('adds a featured dish to the cart from its card', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANT_FIXTURE.restaurants) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Add Alpha Dumpling to cart"]',
    )!;
    button.click();
    expect(TestBed.inject(CartService).quantityOf('a1')).toBe(1);
  });

  it('keeps the carousel, categories and Featured dishes when offers fail to load', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANT_FIXTURE.restaurants) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB, getOffers: () => throwError(() => new Error('offline')) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.promo__slide').length).toBe(3);
    expect(el.querySelectorAll('.cats__link').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.home__featured app-food-card').length).toBe(1);
    expect(el.querySelector('.offers__note')?.textContent).toContain("Special offers couldn't be loaded");
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it('shows only the first FEATURED_LIMIT featured dishes, in menu order, without repeats', async () => {
    const items = MENU_FIXTURE.items.map((item, i) => ({ ...item, featured: i < FEATURED_LIMIT + 2 }));
    const menu = { ...MENU_FIXTURE, items };
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(menu), getAllMenus: () => of(menu) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANT_FIXTURE.restaurants) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const names = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.home__featured .food-card__name')).map((n) => n.textContent?.trim());
    expect(FEATURED_LIMIT).toBe(4);
    expect(names).toEqual(items.slice(0, FEATURED_LIMIT).map((i) => i.name));
  });
});
