import { ChangeDetectionStrategy, Component } from '@angular/core';
import { catchError, combineLatest, map, of } from 'rxjs';

import { MenuItem } from '../../../core/models/menu.models';
import { Offer } from '../../../core/models/offer.models';
import { Restaurant } from '../../../core/models/restaurant.models';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { OfferService } from '../../../core/services/offer.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { PricedOfferItem, priceCart } from '../../../core/utils/cart-pricing';
import { toLoadState } from '../../../core/utils/load-state';
import { menuImage } from '../../../core/utils/menu-images';

export interface OfferCard {
  offer: Offer;
  restaurant: string;
  items: PricedOfferItem[];
  regularValue: number;
  price: number;
}

const TYPE_LABELS: Record<Offer['type'], string> = { combo: 'Combo', bogo: 'Buy 1 Get 1 Free', 'npr-one': 'NPR 1 deal' };

/**
 * The homepage offer catalogue: every active offer, with its contents and prices worked out by the
 * pricing engine for one redemption. Whether it applies to a real cart is still up to the cart and pricing.
 */
@Component({
  selector: 'app-special-offers',
  templateUrl: './special-offers.component.html',
  styleUrls: ['./special-offers.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpecialOffersComponent {
  readonly image = menuImage;
  readonly typeLabels = TYPE_LABELS;
  readonly cardSizes = '(min-width: 1024px) 380px, (min-width: 600px) 50vw, 100vw';

  readonly state$ = toLoadState(
    combineLatest([this.offers.getOffers(), this.menus.getAllMenus(), this.restaurants.getRestaurants()]).pipe(
      map(([offers, menu, restaurants]) =>
        offers.flatMap((offer) => {
          const card = toCard(offer, menu.items, restaurants);
          return card ? [card] : [];
        }),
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
    private readonly restaurants: RestaurantService,
    private readonly cart: CartService,
  ) {}

  /** Adding, limits, other-restaurant refusals and the switch prompt are handled by the cart and the app shell. */
  add(card: OfferCard): void {
    this.cart.addOffer(card.offer);
  }

  quantity(quantities: Map<string, number> | null, card: OfferCard): number {
    return quantities?.get(card.offer.id) ?? 0;
  }

  trackById(_: number, card: OfferCard): string {
    return card.offer.id;
  }
}

/** One redemption priced on its own; null if the pricing can't price it (e.g. a dish left the menu). */
function toCard(offer: Offer, menuItems: MenuItem[], restaurants: Restaurant[]): OfferCard | null {
  const restaurant = restaurants.find((r) => r.id === offer.restaurantId);
  const [priced] = priceCart({
    restaurantId: offer.restaurantId,
    lines: [],
    offerLines: [{ offerId: offer.id, quantity: 1 }],
    menuItems,
    offers: [offer],
    fulfilment: 'pickup',
  }).offers;
  return restaurant && priced
    ? { offer, restaurant: restaurant.name, items: priced.items, regularValue: priced.regularValue, price: priced.offerPrice }
    : null;
}
