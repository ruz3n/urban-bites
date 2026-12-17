import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ReplaySubject, catchError, combineLatest, map, of, switchMap } from 'rxjs';

import { MenuItem } from '../../../core/models/menu.models';
import { OFFER_TYPES, Offer } from '../../../core/models/offer.models';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { OfferService } from '../../../core/services/offer.service';
import { PricedOfferItem, priceCart } from '../../../core/utils/cart-pricing';
import { toLoadState } from '../../../core/utils/load-state';
import { menuImage } from '../../../core/utils/menu-images';
import { restaurantMenuLink } from '../../../core/utils/restaurant-links';

export interface OfferCard {
  offer: Offer;
  items: PricedOfferItem[];
  regularValue: number;
  price: number;
}

export interface OfferGroup {
  type: Offer['type'];
  heading: string;
  cards: OfferCard[];
}

/**
 * A restaurant's active offers, grouped by type, near the top of its page. Contents and prices come
 * from the pricing engine for one redemption; adding, limits and refusals are the cart's.
 */
@Component({
  selector: 'app-restaurant-offers',
  templateUrl: './restaurant-offers.component.html',
  styleUrls: ['./restaurant-offers.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantOffersComponent {
  @Input() set restaurantId(id: string) {
    this.currentId = id;
    this.restaurantId$.next(id);
  }
  /** The current restaurant id, for the menu link. */
  currentId = '';
  @Input() restaurantName = '';

  readonly image = menuImage;
  readonly menuLink = restaurantMenuLink;

  private readonly restaurantId$ = new ReplaySubject<string>(1);

  readonly state$ = this.restaurantId$.pipe(
    switchMap((id) =>
      toLoadState(
        combineLatest([this.offers.getRestaurantOffers(id), this.menus.getRestaurantMenu(id)]).pipe(
          map(([offers, menu]) => groupOffers(offers, menu.items)),
        ),
      ),
    ),
  );

  /** How many of each offer the cart holds, read from the cart itself (empty if it can't be priced). */
  readonly inCart$ = this.cart.view$.pipe(
    map((view) => new Map(view.offers.map((entry) => [entry.offer.id, entry.quantity]))),
    catchError(() => of(new Map<string, number>())),
  );

  constructor(
    private readonly offers: OfferService,
    private readonly menus: MenuService,
    private readonly cart: CartService,
  ) {}

  /** Limits, duplicates, other-restaurant refusals and the switch prompt are handled by the cart and the app shell. */
  add(card: OfferCard): void {
    this.cart.addOffer(card.offer);
  }

  quantity(quantities: Map<string, number> | null, card: OfferCard): number {
    return quantities?.get(card.offer.id) ?? 0;
  }

  trackByType(_: number, group: OfferGroup): string {
    return group.type;
  }

  trackById(_: number, card: OfferCard): string {
    return card.offer.id;
  }
}

/** Priced cards grouped in `OFFER_TYPES` order; offers the pricing can't price (a dish left the menu) are skipped. */
export function groupOffers(offers: Offer[], menuItems: MenuItem[]): OfferGroup[] {
  const cards = offers.flatMap((offer) => {
    const card = toCard(offer, menuItems);
    return card ? [card] : [];
  });
  return OFFER_TYPES.map(({ type, heading }) => ({ type, heading, cards: cards.filter((c) => c.offer.type === type) })).filter(
    (group) => group.cards.length,
  );
}

function toCard(offer: Offer, menuItems: MenuItem[]): OfferCard | null {
  const [priced] = priceCart({
    restaurantId: offer.restaurantId,
    lines: [],
    offerLines: [{ offerId: offer.id, quantity: 1 }],
    menuItems,
    offers: [offer],
    fulfilment: 'pickup',
  }).offers;
  return priced ? { offer, items: priced.items, regularValue: priced.regularValue, price: priced.offerPrice } : null;
}
