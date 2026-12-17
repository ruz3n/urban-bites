import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';

import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { AddOfferResult } from '../../../core/models/cart.models';
import { MenuData } from '../../../core/models/menu.models';
import { Offer, OfferData } from '../../../core/models/offer.models';
import { RestaurantData } from '../../../core/models/restaurant.models';
import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { OfferService } from '../../../core/services/offer.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { addOfferMessage } from '../../../core/utils/cart-messages';
import { SharedModule } from '../../../shared/shared.module';
import { MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { OFFER_FIXTURE } from '../../../testing/offer-fixture';
import { SpecialOffersComponent } from './special-offers.component';

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

async function load<T>(path: string): Promise<T> {
  return (await fetch(path)).json();
}

describe('SpecialOffersComponent', () => {
  let fixture: ComponentFixture<SpecialOffersComponent>;
  let cart: CartService;
  let getOffers: jasmine.Spy;

  function setup(offers$: Observable<Offer[]>, menu: MenuData = MULTI_MENU_FIXTURE, restaurants: RestaurantData = RESTAURANT_FIXTURE) {
    getOffers = jasmine.createSpy('getOffers').and.returnValue(offers$);
    TestBed.configureTestingModule({
      imports: [SharedModule],
      declarations: [SpecialOffersComponent],
      providers: [
        { provide: OfferService, useValue: { getOffers, getRestaurantOffers: () => of([]), getOffer: () => of(null) } },
        { provide: MenuService, useValue: { getMenu: () => of(menu), getAllMenus: () => of(menu) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(restaurants.restaurants) } },
        { provide: CART_STORAGE, useValue: new MemoryStorage() },
      ],
    });
    cart = TestBed.inject(CartService);
    fixture = TestBed.createComponent(SpecialOffersComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const card = (id: string) => el().querySelector<HTMLElement>(`[data-offer="${id}"]`);
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim();
  const part = (id: string, selector: string) => text(card(id)?.querySelector(selector));
  const add = (id: string) => card(id)!.querySelector<HTMLButtonElement>('button')!.click();

  describe('with the real offers, menu and restaurants', () => {
    let real: { offers: Offer[]; menu: MenuData; restaurants: RestaurantData };

    beforeAll(async () => {
      real = {
        offers: (await load<OfferData>('/assets/data/offers.json')).offers,
        menu: await load<MenuData>('/assets/data/menu.json'),
        restaurants: await load<RestaurantData>('/assets/data/restaurants.json'),
      };
    });

    beforeEach(() => setup(of(real.offers.filter((o) => o.active)), real.menu, real.restaurants));

    it('shows the three active offers from OfferService, in order, each with its restaurant', () => {
      expect(getOffers).toHaveBeenCalled();
      expect(text(el().querySelector('h2'))).toBe('Special Offers');
      expect(Array.from(el().querySelectorAll<HTMLElement>('[data-offer]')).map((c) => [c.dataset['offer'], text(c.querySelector('.offer__meta'))])).toEqual([
        ['sk-momo-burger-combo', 'Combo Saathi Kitchen'],
        ['eb-classic-chicken-burger-bogo', 'Buy 1 Get 1 Free Ember & Bun'],
        ['sk-fresh-lime-soda-npr-one', 'NPR 1 deal Saathi Kitchen'],
      ]);
      expect(Array.from(el().querySelectorAll('img')).every((img) => img.getAttribute('src')!.startsWith('assets/images/menu/'))).toBeTrue();
    });

    it('shows the combo contents, NPR 499 price, regular value and saving', () => {
      const id = 'sk-momo-burger-combo';
      expect(part(id, 'h3')).toBe('Momo & Burger Combo');
      expect(Array.from(card(id)!.querySelectorAll('.offer__items li')).map(text)).toEqual([
        '1 × Chicken Steam Momo', '1 × Urban Chicken Burger', '1 × Fresh Lime Soda',
      ]);
      expect(part(id, '.offer__price')).toBe('NPR 499 Regular price NPR 1,050 You save NPR 551');
      expect(part(id, '.offer__minimum')).toBe('Up to 20 per order.');
      expect(part(id, 'button')).toBe('Add combo');
    });

    it('shows Buy 1 Get 1 Free with two burgers, one free, and its NPR 600 minimum', () => {
      const id = 'eb-classic-chicken-burger-bogo';
      expect(part(id, '.offer__items')).toBe('2 × Classic Chicken Burger (1 free)');
      expect(part(id, '.offer__price')).toBe('NPR 560 Regular price NPR 1,120 You save NPR 560');
      expect(part(id, '.offer__minimum')).toBe('With at least NPR 600 of other menu items from Ember & Bun. Once per order.');
      expect(card(id)!.querySelector('button')!.getAttribute('aria-label')).toBe('Add Buy 1 Get 1 Free: Classic Chicken Burger to cart');
    });

    it('shows the NPR 1 Fresh Lime Soda and its NPR 500 minimum', () => {
      const id = 'sk-fresh-lime-soda-npr-one';
      expect(part(id, '.offer__items')).toBe('1 × Fresh Lime Soda');
      expect(part(id, '.offer__price')).toBe('NPR 1 Regular price NPR 180 You save NPR 179');
      expect(part(id, '.offer__minimum')).toBe('With at least NPR 500 of other menu items from Saathi Kitchen. Once per order.');
    });
  });

  describe('adding offers', () => {
    let results: AddOfferResult[];
    const last = () => results[results.length - 1];
    const o1 = MULTI_MENU_FIXTURE.items.find((i) => i.id === 'o1')!;

    beforeEach(() => {
      setup(of(OFFER_FIXTURE.filter((o) => o.active)));
      results = [];
      cart.offerAdded.subscribe((r) => results.push(r));
    });

    it('shows only what OfferService returns', () => {
      expect(el().querySelectorAll('[data-offer]').length).toBe(5);
      expect(card('r-inactive')).toBeNull();
    });

    it('adds the combo to an empty cart', () => {
      add('r-combo');
      expect(cart.restaurantId).toBe(R);
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
      expect(addOfferMessage(last())).toBe('Added Test Combo to your cart.');
    });

    it("asks to switch for a combo when the cart has another restaurant's items, and changes nothing until confirmed", () => {
      cart.add(o1);
      add('r-combo');
      expect(last().conflict).toEqual({ cartRestaurantId: OTHER_RESTAURANT_ID, offerRestaurantId: R, requested: 1 });
      // Cancelling the prompt (handled by the app shell) takes no further action, so the cart stays as it was.
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(cart.quantityOf('o1')).toBe(1);
      expect(cart.offerQuantityOf('r-combo')).toBe(0);
    });

    it("refuses Buy 1 Get 1 Free and the NPR 1 deal for another restaurant's cart, without switching", () => {
      cart.add(o1);
      for (const id of ['r-bogo', 'r-npr-one']) {
        add(id);
        expect(last().refused).withContext(id).toBe('other-restaurant');
        expect(addOfferMessage(last())).toContain("your cart has another restaurant's items");
      }
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(cart.offerQuantityOf('r-bogo') + cart.offerQuantityOf('r-npr-one')).toBe(0);
    });

    it('does not add a single-use offer twice', () => {
      add('r-npr-one');
      add('r-npr-one');
      expect(cart.offerQuantityOf('r-npr-one')).toBe(1);
      expect(addOfferMessage(last())).toBe('Test NPR 1 is already in your cart. It can be used once per order.');
    });

    it('shows In cart from the cart itself, and keeps the button usable so the cart can explain duplicates', () => {
      const button = (id: string) => card(id)!.querySelector<HTMLButtonElement>('button')!;
      add('r-npr-one');
      add('r-combo');
      add('r-combo');
      fixture.detectChanges();
      expect(text(button('r-npr-one'))).toBe('In cart');
      expect(button('r-npr-one').getAttribute('aria-label')).toBe('Test NPR 1 is in your cart');
      expect(button('r-npr-one').disabled).toBeFalse();
      expect(card('r-npr-one')!.classList).toContain('offer--in-cart');
      expect(text(button('r-combo'))).toBe('Add combo');
      expect(part('r-combo', '.offer__in-cart')).toBe('2 in cart');
      expect(text(button('r-bogo'))).toBe('Add offer');
      button('r-npr-one').click();
      expect(addOfferMessage(last())).toBe('Test NPR 1 is already in your cart. It can be used once per order.');
      cart.removeOffer('r-npr-one');
      cart.removeOffer('r-combo');
      fixture.detectChanges();
      expect(text(button('r-npr-one'))).toBe('Add offer');
      expect(card('r-combo')!.querySelector('.offer__in-cart')).toBeNull();
    });

    it('stops at 20 combos', () => {
      cart.addOffer(OFFER_FIXTURE[0], 20);
      add('r-combo');
      expect(cart.offerQuantityOf('r-combo')).toBe(20);
      expect(last().added).toBe(0);
      expect(addOfferMessage(last())).toContain('maximum of 20');
    });
  });

  describe('loading, empty and failed offers', () => {
    it('shows a loading note until offers arrive', () => {
      const offers$ = new Subject<Offer[]>();
      setup(offers$);
      expect(text(el().querySelector('[role=status]'))).toBe('Loading offers…');
      expect(el().querySelector('section')?.getAttribute('aria-busy')).toBe('true');
      offers$.next(OFFER_FIXTURE.slice(0, 1));
      fixture.detectChanges();
      expect(el().querySelector('[role=status]')).toBeNull();
      expect(el().querySelectorAll('[data-offer]').length).toBe(1);
    });

    it('renders nothing when there are no active offers', () => {
      setup(of([]));
      expect(el().querySelector('section')).toBeNull();
    });

    it('explains a load failure without any cards', () => {
      setup(throwError(() => new Error('offline')));
      expect(text(el().querySelector('.offers__note'))).toContain("Special offers couldn't be loaded right now.");
      expect(el().querySelector('[data-offer]')).toBeNull();
    });

    it('skips an offer whose dishes are no longer on the menu', () => {
      setup(of(OFFER_FIXTURE.filter((o) => o.active)), { ...MULTI_MENU_FIXTURE, items: MULTI_MENU_FIXTURE.items.filter((i) => i.id !== 'b1') });
      expect(card('r-combo')).toBeNull();
      expect(card('r-bogo')).not.toBeNull();
    });
  });
});
