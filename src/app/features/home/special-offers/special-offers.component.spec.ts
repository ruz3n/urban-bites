import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { Observable, Subject, of, throwError } from 'rxjs';

import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { Offer, OfferData } from '../../../core/models/offer.models';
import { RestaurantData } from '../../../core/models/restaurant.models';
import { OfferService } from '../../../core/services/offer.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { SharedModule } from '../../../shared/shared.module';
import { OTHER_RESTAURANT_ID as O, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { OFFER_FIXTURE, offerById } from '../../../testing/offer-fixture';
import { SpecialOffersComponent } from './special-offers.component';

@Component({ template: '' })
class BlankComponent {}

async function load<T>(path: string): Promise<T> {
  return (await fetch(path)).json();
}

describe('SpecialOffersComponent (homepage offer sections)', () => {
  let fixture: ComponentFixture<SpecialOffersComponent>;

  function setup(offers$: Observable<Offer[]>, restaurants: RestaurantData = RESTAURANT_FIXTURE) {
    TestBed.configureTestingModule({
      imports: [SharedModule, RouterTestingModule.withRoutes([{ path: 'restaurants/:id', component: BlankComponent }])],
      declarations: [SpecialOffersComponent, BlankComponent],
      providers: [
        { provide: OfferService, useValue: { getOffers: () => offers$, getRestaurantOffers: () => of([]), getOffer: () => of(null) } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(restaurants.restaurants) } },
      ],
    });
    fixture = TestBed.createComponent(SpecialOffersComponent);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim();
  /** [heading, restaurant ids] per section, in page order. */
  const sections = () =>
    Array.from(el().querySelectorAll<HTMLElement>('[data-offer-type]')).map((s) => [
      text(s.querySelector('h2')),
      Array.from(s.querySelectorAll<HTMLElement>('[data-restaurant]')).map((r) => r.dataset['restaurant']),
    ]);
  const entry = (type: string, restaurantId: string) =>
    el().querySelector<HTMLElement>(`[data-offer-type="${type}"] [data-restaurant="${restaurantId}"]`)!;

  it('with the real data: four restaurants in every section, each once, linking to its page', async () => {
    const offers = (await load<OfferData>('/assets/data/offers.json')).offers.filter((o) => o.active);
    setup(of(offers), await load<RestaurantData>('/assets/data/restaurants.json'));
    expect(sections()).toEqual([
      ['Combo Deals', ['saathi-kitchen', 'momo-mandala', 'ember-and-bun', 'copper-pot-curry-house']],
      ['Buy 1 Get 1 Free', ['saathi-kitchen', 'momo-mandala', 'ember-and-bun', 'chiya-chautari']],
      ['NPR 1 Deals', ['saathi-kitchen', 'ember-and-bun', 'copper-pot-curry-house', 'chiya-chautari']],
    ]);
    const card = entry('bogo', 'ember-and-bun');
    expect(text(card.querySelector('.food-card__name'))).toBe('Ember & Bun');
    expect(text(card.querySelector('.food-card__description'))).toBe('Buy 1 Get 1 Free: Classic Chicken Burger · Buy 1 Get 1 Free: Smoky Paneer Burger');
    expect(card.querySelector('img')!.getAttribute('src')).toMatch(/^assets\/images\/menu\/.+-400\.webp$/);
    expect(card.querySelector('a.ub-btn')!.getAttribute('href')).toBe('/restaurants/ember-and-bun');
  });

  it('lists each restaurant once per type, in directory order, and lets a restaurant appear in several sections', () => {
    const extra = { ...offerById('r-combo'), id: 'r-combo-2', title: 'Second Combo', order: 7 } as Offer;
    setup(of([...OFFER_FIXTURE.filter((o) => o.active), extra]));
    expect(sections()).toEqual([
      ['Combo Deals', [R, O]],
      ['Buy 1 Get 1 Free', [R]],
      ['NPR 1 Deals', [R, O]],
    ]);
    expect(text(entry('combo', R).querySelector('.food-card__description'))).toBe('Test Combo · Second Combo');
  });

  it('hides a section with no matching active offers, and ignores offers of unknown restaurants', () => {
    setup(of([offerById('o-npr-one'), { ...offerById('r-bogo'), restaurantId: 'gone' } as Offer]));
    expect(sections()).toEqual([['NPR 1 Deals', [O]]]);
  });

  it('renders nothing when there are no active offers', () => {
    setup(of([]));
    expect(el().querySelector('.offers')).toBeNull();
  });

  it('opens the restaurant page from the card', async () => {
    setup(of(OFFER_FIXTURE.filter((o) => o.active)));
    entry('bogo', R).querySelector<HTMLAnchorElement>('a.ub-btn')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(`/restaurants/${R}`);
  });

  it('shows a loading note until offers arrive', () => {
    const offers$ = new Subject<Offer[]>();
    setup(offers$);
    expect(text(el().querySelector('[role=status]'))).toBe('Loading offers…');
    offers$.next([offerById('r-combo')]);
    fixture.detectChanges();
    expect(el().querySelector('[role=status]')).toBeNull();
    expect(sections()).toEqual([['Combo Deals', [R]]]);
  });

  it('explains a load failure without any restaurants', () => {
    setup(throwError(() => new Error('offline')));
    expect(text(el().querySelector('.offers__note'))).toContain("Special offers couldn't be loaded right now.");
    expect(el().querySelector('[data-restaurant]')).toBeNull();
  });
});
