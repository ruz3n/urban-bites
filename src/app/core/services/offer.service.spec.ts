import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { Offer } from '../models/offer.models';
import { isOffer } from '../utils/offer-validation';
import { OFFER_DATA_URL, OfferService } from './offer.service';

const base = { description: 'd', image: 'img', imageAlt: 'alt', active: true };
const COMBO: Offer = {
  ...base, id: 'a-combo', restaurantId: 'r-a', title: 'Combo', order: 3, type: 'combo', price: 499,
  items: [{ itemId: 'x', quantity: 1 }, { itemId: 'y', quantity: 2 }], maxPerOrder: 20,
};
const BOGO: Offer = { ...base, id: 'b-bogo', restaurantId: 'r-b', title: 'BOGO', order: 1, type: 'bogo', itemId: 'z', minSpend: 600, maxPerOrder: 1 };
const NPR_ONE: Offer = {
  ...base, id: 'a-one', restaurantId: 'r-a', title: 'NPR 1', order: 2, type: 'npr-one', itemId: 'w', price: 1, minSpend: 500, maxPerOrder: 1,
};
const INACTIVE: Offer = { ...NPR_ONE, id: 'a-off', order: 0, active: false };

describe('OfferService', () => {
  let service: OfferService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(OfferService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const flush = (offers: unknown[]) => http.expectOne(OFFER_DATA_URL).flush({ notice: 'n', offers });

  it('loads the file once, shares it, sorts by order and leaves out inactive offers', () => {
    let first: string[] = [];
    let second: string[] = [];
    service.getOffers().subscribe((list) => (first = list.map((o) => o.id)));
    service.getOffers().subscribe((list) => (second = list.map((o) => o.id)));
    flush([COMBO, INACTIVE, BOGO, NPR_ONE]);
    expect(first).toEqual(['b-bogo', 'a-one', 'a-combo']);
    expect(second).toEqual(first);
  });

  it("returns only the given restaurant's active offers", () => {
    let a: string[] = [];
    let b: string[] = [];
    let none: unknown[] = ['unset'];
    service.getRestaurantOffers('r-a').subscribe((list) => (a = list.map((o) => o.id)));
    service.getRestaurantOffers('r-b').subscribe((list) => (b = list.map((o) => o.id)));
    service.getRestaurantOffers('r-unknown').subscribe((list) => (none = list));
    flush([COMBO, INACTIVE, BOGO, NPR_ONE]);
    expect(a).toEqual(['a-one', 'a-combo']);
    expect(b).toEqual(['b-bogo']);
    expect(none).toEqual([]);
  });

  it('finds an active offer by id; unknown and inactive ids give null', () => {
    let found: Offer | null = null;
    let inactive: unknown = 'unset';
    let unknown: unknown = 'unset';
    service.getOffer('b-bogo').subscribe((o) => (found = o));
    service.getOffer('a-off').subscribe((o) => (inactive = o));
    service.getOffer('nope').subscribe((o) => (unknown = o));
    flush([COMBO, INACTIVE, BOGO, NPR_ONE]);
    expect(found!.type).toBe('bogo');
    expect(inactive).toBeNull();
    expect(unknown).toBeNull();
  });

  it('skips malformed records and keeps the valid ones', () => {
    let ids: string[] = [];
    service.getOffers().subscribe((list) => (ids = list.map((o) => o.id)));
    flush([null, { ...BOGO, id: 'bad-type', type: 'half-price' }, { ...NPR_ONE, id: 'bad-price', price: 5 }, COMBO]);
    expect(ids).toEqual(['a-combo']);
  });

  it('fails when the file has no offers list, and does not cache a failed load', () => {
    let failed = 0;
    service.getOffers().subscribe({ error: () => failed++ });
    http.expectOne(OFFER_DATA_URL).flush({ notice: 'n' });
    service.getOffers().subscribe({ error: () => failed++ });
    http.expectOne(OFFER_DATA_URL).flush('offline', { status: 0, statusText: 'Unknown Error' });
    expect(failed).toBe(2);

    let loaded = 0;
    service.getOffers().subscribe((list) => (loaded = list.length));
    flush([COMBO]);
    expect(loaded).toBe(1);
  });
});

describe('isOffer', () => {
  it('accepts each valid offer type', () => {
    expect([COMBO, BOGO, NPR_ONE, INACTIVE].every(isOffer)).toBeTrue();
  });

  it('rejects fields that do not fit the offer type', () => {
    const bad: unknown[] = [
      { ...COMBO, price: 499.5 },
      { ...COMBO, price: 0 },
      { ...COMBO, items: [] },
      { ...COMBO, items: [{ itemId: 'x', quantity: 0 }] },
      { ...COMBO, items: [{ itemId: 'x', quantity: 1.5 }] },
      { ...COMBO, items: [{ itemId: 'x', quantity: 1 }, { itemId: 'x', quantity: 1 }] },
      { ...BOGO, maxPerOrder: 2 },
      { ...BOGO, minSpend: -600 },
      { ...BOGO, itemId: '' },
      { ...NPR_ONE, price: 0 },
      { ...NPR_ONE, maxPerOrder: 3 },
      { ...NPR_ONE, minSpend: '500' },
      { ...NPR_ONE, active: 'yes' },
      { ...NPR_ONE, restaurantId: '' },
    ];
    for (const offer of bad) {
      expect(isOffer(offer)).withContext(JSON.stringify(offer)).toBeFalse();
    }
  });
});
