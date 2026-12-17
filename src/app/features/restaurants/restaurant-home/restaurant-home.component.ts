import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, catchError, combineLatest, map, of, switchMap } from 'rxjs';

import { MenuCategoryData, MenuData, MenuItem } from '../../../core/models/menu.models';
import { Offer } from '../../../core/models/offer.models';
import { Restaurant } from '../../../core/models/restaurant.models';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { OfferService } from '../../../core/services/offer.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { toLoadState } from '../../../core/utils/load-state';
import { itemImage, menuImage } from '../../../core/utils/menu-images';
import { dishLink, restaurantMenuLink } from '../../../core/utils/restaurant-links';

export interface RestaurantHomeData {
  restaurant: Restaurant;
  featured: { item: MenuItem; category: string }[];
  /** Categories that have dishes, each pictured by its featured dish (or its first dish). */
  categories: { category: MenuCategoryData; item: MenuItem }[];
}

/** Pure builder for one restaurant's page (same sections as the Urban Bites homepage). */
export function buildRestaurantHome(restaurant: Restaurant, menu: MenuData): RestaurantHomeData {
  const names = new Map(menu.categories.map((c) => [c.id, c.name]));
  return {
    restaurant,
    featured: menu.items
      .filter((item) => item.featured)
      .map((item) => ({ item, category: names.get(item.categoryId) ?? '' })),
    categories: menu.categories.flatMap((category) => {
      const dishes = menu.items.filter((item) => item.categoryId === category.id);
      const item = dishes.find((dish) => dish.featured) ?? dishes[0];
      return item ? [{ category, item }] : [];
    }),
  };
}

@Component({
  selector: 'app-restaurant-home',
  templateUrl: './restaurant-home.component.html',
  // Same look as the Urban Bites homepage.
  styleUrls: ['../../home/home.component.scss', './restaurant-home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestaurantHomeComponent {
  readonly coverImage = menuImage;
  readonly image = itemImage;
  readonly menuLink = restaurantMenuLink;
  readonly dishLink = dishLink;
  readonly cardSizes = '(min-width: 1024px) 300px, (min-width: 600px) 50vw, 100vw';

  private readonly retry$ = new BehaviorSubject<void>(undefined);

  readonly state$ = combineLatest([this.route.paramMap, this.retry$]).pipe(
    map(([params]) => params.get('restaurantId') ?? ''),
    switchMap((id) =>
      toLoadState(
        combineLatest([this.restaurants.getRestaurant(id), this.menuService.getRestaurantMenu(id)]).pipe(
          map(([restaurant, menu]) => (restaurant ? buildRestaurantHome(restaurant, menu) : null)),
        ),
      ),
    ),
  );

  /** This restaurant's active offers; none if they can't be loaded (the page still works). */
  readonly offers$ = this.route.paramMap.pipe(
    switchMap((params) => this.offers.getRestaurantOffers(params.get('restaurantId') ?? '')),
    catchError(() => of<Offer[]>([])),
  );

  constructor(
    private readonly route: ActivatedRoute,
    private readonly restaurants: RestaurantService,
    private readonly menuService: MenuService,
    private readonly cart: CartService,
    private readonly offers: OfferService,
  ) {}

  /** Limits, refusals and the switch prompt are handled by the cart and the app shell, as on the homepage. */
  addOffer(offer: Offer): void {
    this.cart.addOffer(offer);
  }

  addToCart(item: MenuItem): void {
    this.cart.add(item);
  }

  retry(): void {
    this.retry$.next();
  }

  trackById(_: number, entry: { item: MenuItem }): string {
    return entry.item.id;
  }

  trackByCategory(_: number, entry: { category: MenuCategoryData }): string {
    return entry.category.id;
  }
}
