import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, combineLatest, map, switchMap } from 'rxjs';

import { CART_RULES } from '../../../core/config/cart-rules';
import { MenuItem } from '../../../core/models/menu.models';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { LoadState, toLoadState } from '../../../core/utils/load-state';
import { itemImage } from '../../../core/utils/menu-images';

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

  readonly state$ = combineLatest([this.route.paramMap, this.retry$]).pipe(
    map(([params]) => params.get('itemId') ?? ''),
    switchMap((id) =>
      combineLatest([toLoadState(this.menuService.getItem(id)), this.cart.count$]).pipe(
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
