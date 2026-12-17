import { DEFAULT_RESTAURANT_ID as R } from '../core/config/restaurants';
import { Offer } from '../core/models/offer.models';
import { OfferService } from '../core/services/offer.service';
import { of } from 'rxjs';
import { OTHER_RESTAURANT_ID as O } from './menu-fixture';

const base = { description: 'Test offer.', image: 'a1', imageAlt: 'Alt a1', active: true };

/** Small test-only offers (not app content) on the MULTI_MENU_FIXTURE dishes. */
export const OFFER_FIXTURE: Offer[] = [
  // a1 (100) + b1 (90) = 190 for 150.
  { ...base, id: 'r-combo', restaurantId: R, title: 'Test Combo', order: 1, type: 'combo', price: 150, items: [{ itemId: 'a1', quantity: 1 }, { itemId: 'b1', quantity: 1 }], maxPerOrder: 20 },
  // Two a2 (250 each) for 250, with 300 of other dishes.
  { ...base, id: 'r-bogo', restaurantId: R, title: 'Test BOGO', order: 2, type: 'bogo', itemId: 'a2', minSpend: 300, maxPerOrder: 1 },
  // b1 (90) for 1, with 200 of other dishes.
  { ...base, id: 'r-npr-one', restaurantId: R, title: 'Test NPR 1', order: 3, type: 'npr-one', itemId: 'b1', price: 1, minSpend: 200, maxPerOrder: 1 },
  { ...base, id: 'o-combo', restaurantId: O, title: 'Other Combo', order: 4, type: 'combo', price: 100, items: [{ itemId: 'o1', quantity: 1 }, { itemId: 'o2', quantity: 1 }], maxPerOrder: 20 },
  { ...base, id: 'o-npr-one', restaurantId: O, title: 'Other NPR 1', order: 5, type: 'npr-one', itemId: 'o2', price: 1, minSpend: 100, maxPerOrder: 1 },
  { ...base, id: 'r-inactive', restaurantId: R, title: 'Old Combo', order: 6, type: 'combo', price: 100, items: [{ itemId: 'a1', quantity: 1 }], maxPerOrder: 20, active: false },
];

export const offerById = (id: string): Offer => OFFER_FIXTURE.find((o) => o.id === id)!;

/** OfferService stand-in that serves OFFER_FIXTURE (active offers only, like the real one). */
export const OFFER_SERVICE_STUB: Pick<OfferService, 'getOffers' | 'getRestaurantOffers' | 'getOffer'> = {
  getOffers: () => of(OFFER_FIXTURE.filter((o) => o.active)),
  getRestaurantOffers: (id: string) => of(OFFER_FIXTURE.filter((o) => o.active && o.restaurantId === id)),
  getOffer: (id: string) => of(OFFER_FIXTURE.find((o) => o.active && o.id === id) ?? null),
};
