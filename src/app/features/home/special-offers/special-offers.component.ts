import { ChangeDetectionStrategy, Component } from '@angular/core';
import { combineLatest, map } from 'rxjs';

import { OFFER_TYPES, Offer } from '../../../core/models/offer.models';
import { Restaurant } from '../../../core/models/restaurant.models';
import { OfferService } from '../../../core/services/offer.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { toLoadState } from '../../../core/utils/load-state';
import { menuImage } from '../../../core/utils/menu-images';
import { restaurantLink } from '../../../core/utils/restaurant-links';

export interface OfferRestaurant {
  restaurant: Restaurant;
  /** This restaurant's active offers of the section's type, in display order. */
  offers: Offer[];
}

export interface OfferSection {
  type: Offer['type'];
  heading: string;
  restaurants: OfferRestaurant[];
}

/**
 * Homepage offer promotion: for each offer type, the restaurants with at least one active offer of
 * that type, each once, linking to the restaurant page where the offers themselves are shown.
 */
@Component({
  selector: 'app-special-offers',
  templateUrl: './special-offers.component.html',
  styleUrls: ['./special-offers.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpecialOffersComponent {
  readonly image = menuImage;
  readonly restaurantLink = restaurantLink;
  readonly cardSizes = '(min-width: 1024px) 380px, (min-width: 600px) 50vw, 100vw';

  readonly state$ = toLoadState(
    combineLatest([this.offers.getOffers(), this.restaurants.getRestaurants()]).pipe(
      map(([offers, restaurants]) => offerSections(offers, restaurants)),
    ),
  );

  constructor(
    private readonly offers: OfferService,
    private readonly restaurants: RestaurantService,
  ) {}

  summary({ offers }: OfferRestaurant): string {
    return offers.map((o) => o.title).join(' · ');
  }

  trackByType(_: number, section: OfferSection): string {
    return section.type;
  }

  trackByRestaurant(_: number, entry: OfferRestaurant): string {
    return entry.restaurant.id;
  }
}

/** Groups active offers by type, then by restaurant (in directory order); a type with no restaurants is dropped. */
export function offerSections(offers: Offer[], restaurants: Restaurant[]): OfferSection[] {
  const ordered = [...restaurants].sort((a, b) => a.order - b.order);
  return OFFER_TYPES.map(({ type, heading }) => ({
    type,
    heading,
    restaurants: ordered.flatMap((restaurant) => {
      const own = offers.filter((o) => o.type === type && o.restaurantId === restaurant.id);
      return own.length ? [{ restaurant, offers: own }] : [];
    }),
  })).filter((section) => section.restaurants.length);
}
