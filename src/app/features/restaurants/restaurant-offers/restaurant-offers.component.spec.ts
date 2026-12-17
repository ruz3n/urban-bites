import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Observable, Subject, of, throwError } from 'rxjs';

import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { AddOfferResult } from '../../../core/models/cart.models';
import { MenuData } from '../../../core/models/menu.models';
import { Offer, OfferData } from '../../../core/models/offer.models';
import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { OfferService } from '../../../core/services/offer.service';
import { addOfferMessage } from '../../../core/utils/cart-messages';
import { MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID } from '../../../testing/menu-fixture';
import { OFFER_FIXTURE, OFFER_SERVICE_STUB, offerById } from '../../../testing/offer-fixture';
import { RestaurantOffersComponent } from './restaurant-offers.component';

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

async function load<T>(path: string): Promise<T> {
  return (await fetch(path)).json();
}

describe('RestaurantOffersComponent', () => {
  let fixture: ComponentFixture<RestaurantOffersComponent>;
  let cart: CartService;

  /** `offersFor` plays OfferService.getRestaurantOffers: it gets the restaurant id the page asked for. */
  function setup(restaurantId: string, name: string, offersFor: (id: string) => Observable<Offer[]>, menu: MenuData = MULTI_MENU_FIXTURE) {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [RestaurantOffersComponent],
      providers: [
        { provide: OfferService, useValue: { ...OFFER_SERVICE_STUB, getRestaurantOffers: offersFor } },
        {
          provide: MenuService,
          useValue: {
            getAllMenus: () => of(menu),
            getRestaurantMenu: (id: string) => of({ ...menu, items: menu.items.filter((i) => i.restaurantId === id) }),
          },
        },
        { provide: CART_STORAGE, useValue: new MemoryStorage() },
      ],
    });
    cart = TestBed.inject(CartService);
    fixture = TestBed.createComponent(RestaurantOffersComponent);
    fixture.componentInstance.restaurantId = restaurantId;
    fixture.componentInstance.restaurantName = name;
    fixture.detectChanges();
  }

  const fromFixture = (extra: Offer[] = []) => (id: string) => of([...OFFER_FIXTURE, ...extra].filter((o) => o.active && o.restaurantId === id));
  const el = () => fixture.nativeElement as HTMLElement;
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim();
  const card = (id: string) => el().querySelector<HTMLElement>(`[data-offer="${id}"]`);
  const part = (id: string, selector: string) => text(card(id)?.querySelector(selector));
  const button = (id: string) => card(id)!.querySelector<HTMLButtonElement>('button')!;
  /** [heading, offer ids] per offer-type subsection, in page order. */
  const groups = () =>
    Array.from(el().querySelectorAll<HTMLElement>('[data-offer-type]')).map((g) => [
      text(g.querySelector('h3')),
      Array.from(g.querySelectorAll<HTMLElement>('[data-offer]')).map((c) => c.dataset['offer']),
    ]);

  describe('with the real offers and menu', () => {
    let real: { offers: Offer[]; menu: MenuData };
    const realOffers = (id: string) => of(real.offers.filter((o) => o.active && o.restaurantId === id));

    beforeAll(async () => {
      real = { offers: (await load<OfferData>('/assets/data/offers.json')).offers, menu: await load<MenuData>('/assets/data/menu.json') };
    });

    it("groups all of Saathi Kitchen's offers under their headings, keeping the approved ones' prices and conditions", () => {
      setup('saathi-kitchen', 'Saathi Kitchen', realOffers, real.menu);
      expect(text(el().querySelector('h2'))).toBe('Special Offers');
      expect(groups()).toEqual([
        ['Combo Deals', ['sk-momo-burger-combo', 'sk-thakali-lassi-combo', 'sk-paneer-feast-combo']],
        ['Buy 1 Get 1 Free', ['sk-veg-steam-momo-bogo', 'sk-chicken-tikka-wrap-bogo']],
        ['NPR 1 Deals', ['sk-fresh-lime-soda-npr-one', 'sk-masala-chiya-npr-one', 'sk-juju-dhau-npr-one']],
      ]);
      expect(part('sk-paneer-feast-combo', '.offer__price')).toBe('NPR 799 Regular NPR 1,000 Save NPR 201');
      expect(part('sk-momo-burger-combo', '.offer__title')).toBe('Momo & Burger Combo');
      expect(part('sk-momo-burger-combo', '.offer__items')).toBe('1 × Chicken Steam Momo, 1 × Urban Chicken Burger, 1 × Fresh Lime Soda');
      expect(part('sk-momo-burger-combo', '.offer__price')).toBe('NPR 499 Regular NPR 1,050 Save NPR 551');
      expect(part('sk-momo-burger-combo', '.offer__condition')).toBe('Up to 20 per order.');
      expect(part('sk-fresh-lime-soda-npr-one', '.offer__price')).toBe('NPR 1 Regular NPR 180 Save NPR 179');
      expect(part('sk-fresh-lime-soda-npr-one', '.offer__condition')).toBe('With at least NPR 500 of other menu items from Saathi Kitchen. Once per order.');
      expect(Array.from(el().querySelectorAll('img')).every((img) => img.getAttribute('src')!.startsWith('assets/images/menu/'))).toBeTrue();
    });

    it("shows Ember & Bun's offers, with the approved burger BOGO's free burger and NPR 600 minimum", () => {
      setup('ember-and-bun', 'Ember & Bun', realOffers, real.menu);
      expect(groups()).toEqual([
        ['Combo Deals', ['eb-burger-meal-combo', 'eb-grill-platter-combo']],
        ['Buy 1 Get 1 Free', ['eb-classic-chicken-burger-bogo', 'eb-smoky-paneer-burger-bogo']],
        ['NPR 1 Deals', ['eb-fresh-lime-soda-npr-one', 'eb-iced-americano-npr-one']],
      ]);
      expect(part('eb-classic-chicken-burger-bogo', '.offer__items')).toBe('2 × Classic Chicken Burger (1 free)');
      expect(part('eb-classic-chicken-burger-bogo', '.offer__price')).toBe('NPR 560 Regular NPR 1,120 Save NPR 560');
      expect(part('eb-classic-chicken-burger-bogo', '.offer__condition')).toBe('With at least NPR 600 of other menu items from Ember & Bun. Once per order.');
    });

    it('shows only the offer types a restaurant has: Chiya Chautari has no combos', () => {
      setup('chiya-chautari', 'Chiya Chautari', realOffers, real.menu);
      expect(groups()).toEqual([
        ['Buy 1 Get 1 Free', ['cc-masala-chiya-bogo', 'cc-sweet-lassi-bogo']],
        ['NPR 1 Deals', ['cc-gulab-jamun-npr-one', 'cc-rice-kheer-npr-one']],
      ]);
      expect(el().querySelector('.offers__note')).toBeNull();
    });

    it('keeps the empty state, with a menu link, for a restaurant without active offers', () => {
      setup('momo-mandala', 'Momo Mandala', () => of([]), real.menu);
      expect(el().querySelector('[data-offer]')).toBeNull();
      expect(text(el().querySelector('.offers__note'))).toBe('No combos or deals are available right now. Browse the full menu to build your own order.');
      expect(el().querySelector('.offers__note a')!.getAttribute('href')).toBe('/restaurants/momo-mandala/menu');
    });
  });

  describe('grouping', () => {
    it("asks only for this restaurant's offers and shows several of one type as separate cards under one heading", () => {
      const second = { ...offerById('r-combo'), id: 'r-combo-2', title: 'Second Combo', order: 7 } as Offer;
      const offersFor = jasmine.createSpy('getRestaurantOffers').and.callFake(fromFixture([second]));
      setup(R, 'Default Test Restaurant', offersFor);
      expect(offersFor).toHaveBeenCalledOnceWith(R);
      expect(groups()).toEqual([
        ['Combo Deals', ['r-combo', 'r-combo-2']],
        ['Buy 1 Get 1 Free', ['r-bogo']],
        ['NPR 1 Deals', ['r-npr-one']],
      ]);
      expect(card('o-combo')).toBeNull();
      expect(card('r-inactive')).toBeNull();
    });

    it("shows the other restaurant's own offers only, and leaves out the type it lacks", () => {
      setup(OTHER_RESTAURANT_ID, 'Other Test Restaurant', fromFixture());
      expect(groups()).toEqual([
        ['Combo Deals', ['o-combo']],
        ['NPR 1 Deals', ['o-npr-one']],
      ]);
    });

    it('skips an offer whose dishes are no longer on the menu', () => {
      setup(R, 'Default Test Restaurant', fromFixture(), { ...MULTI_MENU_FIXTURE, items: MULTI_MENU_FIXTURE.items.filter((i) => i.id !== 'b1') });
      expect(card('r-combo')).toBeNull();
      expect(card('r-bogo')).not.toBeNull();
    });
  });

  describe('adding offers through the cart', () => {
    let results: AddOfferResult[];
    const last = () => results[results.length - 1];
    const o1 = MULTI_MENU_FIXTURE.items.find((i) => i.id === 'o1')!;

    beforeEach(() => {
      setup(R, 'Default Test Restaurant', fromFixture());
      results = [];
      cart.offerAdded.subscribe((r) => results.push(r));
    });

    it('adds the combo to an empty cart', () => {
      button('r-combo').click();
      expect(cart.restaurantId).toBe(R);
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
      expect(addOfferMessage(last())).toBe('Added Test Combo to your cart.');
    });

    it("asks to switch for a combo when the cart has another restaurant's items, and changes nothing until confirmed", () => {
      cart.add(o1);
      button('r-combo').click();
      expect(last().conflict).toEqual({ cartRestaurantId: OTHER_RESTAURANT_ID, offerRestaurantId: R, requested: 1 });
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(cart.offerQuantityOf('r-combo')).toBe(0);
    });

    it("refuses Buy 1 Get 1 Free and the NPR 1 deal for another restaurant's cart, without switching", () => {
      cart.add(o1);
      for (const id of ['r-bogo', 'r-npr-one']) {
        button(id).click();
        expect(last().refused).withContext(id).toBe('other-restaurant');
      }
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
    });

    it('shows In cart from the cart itself and keeps the button usable so the cart can explain duplicates', () => {
      button('r-npr-one').click();
      button('r-combo').click();
      button('r-combo').click();
      fixture.detectChanges();
      expect(text(button('r-npr-one'))).toBe('In cart');
      expect(button('r-npr-one').getAttribute('aria-label')).toBe('Test NPR 1 is in your cart');
      expect(card('r-npr-one')!.classList).toContain('offer--in-cart');
      expect(text(button('r-combo'))).toBe('Add');
      expect(part('r-combo', '.offer__in-cart')).toBe('2 in cart');
      button('r-npr-one').click();
      expect(cart.offerQuantityOf('r-npr-one')).toBe(1);
      expect(addOfferMessage(last())).toBe('Test NPR 1 is already in your cart. It can be used once per order.');
      cart.removeOffer('r-npr-one');
      fixture.detectChanges();
      expect(text(button('r-npr-one'))).toBe('Add');
    });

    it('stops at 20 combos', () => {
      cart.addOffer(offerById('r-combo'), 20);
      button('r-combo').click();
      expect(cart.offerQuantityOf('r-combo')).toBe(20);
      expect(addOfferMessage(last())).toContain('maximum of 20');
    });
  });

  describe('loading and failure', () => {
    it('shows a loading note until offers arrive', () => {
      const offers$ = new Subject<Offer[]>();
      setup(R, 'Default Test Restaurant', () => offers$);
      expect(text(el().querySelector('[role=status]'))).toBe('Loading offers…');
      offers$.next([offerById('r-combo')]);
      fixture.detectChanges();
      expect(el().querySelector('[role=status]')).toBeNull();
      expect(groups()).toEqual([['Combo Deals', ['r-combo']]]);
    });

    it('falls back to the empty state when offers fail to load', () => {
      setup(R, 'Default Test Restaurant', () => throwError(() => new Error('offline')));
      expect(el().querySelector('[data-offer]')).toBeNull();
      expect(text(el().querySelector('.offers__note'))).toContain('No combos or deals are available right now.');
    });
  });
});
