import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, combineLatest, distinctUntilChanged, map, switchMap } from 'rxjs';

import { CART_RULES } from '../../../core/config/cart-rules';
import { MenuItem } from '../../../core/models/menu.models';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { LoadState, toLoadState } from '../../../core/utils/load-state';
import { itemImage } from '../../../core/utils/menu-images';
import { restaurantMenuLink } from '../../../core/utils/restaurant-links';

@Component({
  selector: 'app-food-details',
  templateUrl: './food-details.component.html',
  styleUrls: ['./food-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FoodDetailsComponent {
  readonly image = itemImage;
  readonly max = CART_RULES.maxQuantityPerItem;

  /** Quantity chosen in the stepper before adding. */
  quantity = 1;

  private readonly retry$ = new BehaviorSubject<void>(undefined);

  /** The restaurant in the URL (inherited from `restaurants/:restaurantId`). */
  readonly restaurantId$ = this.route.paramMap.pipe(
    map((params) => params.get('restaurantId') ?? ''),
    distinctUntilChanged(),
  );

  /** For the back link; null until loaded (the link then just says "menu"). */
  readonly restaurant$ = this.restaurantId$.pipe(switchMap((id) => this.restaurants.getRestaurant(id)));

  readonly menuLink = restaurantMenuLink;

  /** Only a dish of the restaurant in the URL is shown; any other id is "not found". */
  readonly state$ = combineLatest([this.route.paramMap, this.retry$]).pipe(
    map(([params]) => [params.get('restaurantId') ?? '', params.get('itemId') ?? ''] as const),
    switchMap(([restaurantId, id]) =>
      combineLatest([toLoadState(this.menuService.getRestaurantItem(restaurantId, id)), this.cart.count$]).pipe(
        map(([state]) => {
          if (state.status !== 'ready' || !state.data) {
            return state;
          }
          return {
            status: 'ready',
            data: { ...state.data, inCart: this.cart.quantityOf(state.data.item.id) },
          } as LoadState<typeof state.data & { inCart: number }>;
        }),
      ),
    ),
  );

  constructor(
    private readonly route: ActivatedRoute,
    readonly menuService: MenuService,
    private readonly restaurants: RestaurantService,
    private readonly cart: CartService,
  ) {}

  /** Most that can still be added without passing the per-dish limit (at least 1 for display). */
  addable(inCart: number): number {
    return Math.max(1, this.max - inCart);
  }

  addToCart(item: MenuItem, inCart: number): void {
    if (inCart >= this.max) {
      return;
    }
    this.cart.add(item, Math.min(this.quantity, this.max - inCart));
    this.quantity = 1;
  }

  retry(): void {
    this.retry$.next();
  }
}
