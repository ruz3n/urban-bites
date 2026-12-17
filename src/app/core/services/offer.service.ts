import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';

import { Offer, OfferData } from '../models/offer.models';
import { isOffer } from '../utils/offer-validation';

export const OFFER_DATA_URL = 'assets/data/offers.json';

/**
 * Loads the (sample) offers once and shares them, sorted by `order`. Malformed
 * records are skipped; a file without an offers list fails like a failed load.
 * A failed load is not cached, so a retry requests the file again.
 * Only active offers are ever returned.
 */
@Injectable({ providedIn: 'root' })
export class OfferService {
  private readonly offers$: Observable<Offer[]>;

  constructor(http: HttpClient) {
    this.offers$ = http.get<OfferData>(OFFER_DATA_URL).pipe(
      map((data) => {
        if (!Array.isArray(data?.offers)) {
          throw new Error('Malformed offer data');
        }
        return data.offers.filter((o) => isOffer(o) && o.active).sort((a, b) => a.order - b.order);
      }),
      shareReplay(1),
    );
  }

  /** Every active offer, in display order. */
  getOffers(): Observable<Offer[]> {
    return this.offers$;
  }

  /** Active offers belonging to this restaurant. */
  getRestaurantOffers(restaurantId: string): Observable<Offer[]> {
    return this.offers$.pipe(map((offers) => offers.filter((o) => o.restaurantId === restaurantId)));
  }

  /** The active offer with this id, or null when unknown or inactive. */
  getOffer(id: string): Observable<Offer | null> {
    return this.offers$.pipe(map((offers) => offers.find((o) => o.id === id) ?? null));
  }
}
