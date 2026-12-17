import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, map, switchMap } from 'rxjs';

import { MenuItem } from '../../../core/models/menu.models';
import { CartService } from '../../../core/services/cart.service';
import { CategoryService } from '../../../core/services/category.service';
import { toLoadState } from '../../../core/utils/load-state';
import { itemImage } from '../../../core/utils/menu-images';
import { CategoryGroup, CategoryResults } from '../../../core/utils/platform-categories';
import { dishLink, restaurantLink } from '../../../core/utils/restaurant-links';

/** One category across the platform: matching dishes under each restaurant that has them. */
@Component({
  selector: 'app-category-page',
  templateUrl: './category-page.component.html',
  styleUrls: ['./category-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryPageComponent {
  readonly image = itemImage;
  readonly dishLink = dishLink;
  readonly restaurantLink = restaurantLink;
  readonly cardSizes = '(min-width: 1024px) 300px, (min-width: 600px) 50vw, 100vw';

  private readonly retry$ = new BehaviorSubject<void>(undefined);

  readonly state$ = this.route.paramMap.pipe(
    map((params) => params.get('categoryId') ?? ''),
    switchMap((id) => this.retry$.pipe(switchMap(() => toLoadState(this.categories.getResults(id))))),
  );

  constructor(
    private readonly route: ActivatedRoute,
    private readonly categories: CategoryService,
    private readonly cart: CartService,
  ) {}

  /** e.g. "8 dishes from 2 restaurants". */
  summary(results: CategoryResults): string {
    const dishes = results.groups.reduce((sum, g) => sum + g.items.length, 0);
    const restaurants = results.groups.length;
    return `${dishes} ${dishes === 1 ? 'dish' : 'dishes'} from ${restaurants} ${restaurants === 1 ? 'restaurant' : 'restaurants'}`;
  }

  // A dish from another restaurant than the cart's goes through the app's switch prompt.
  addToCart(item: MenuItem): void {
    this.cart.add(item);
  }

  retry(): void {
    this.retry$.next();
  }

  trackGroup(_: number, group: CategoryGroup): string {
    return group.restaurant.id;
  }

  trackItem(_: number, item: MenuItem): string {
    return item.id;
  }
}
