import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BehaviorSubject, combineLatest, map, switchMap } from 'rxjs';

import { MenuItem } from '../../core/models/menu.models';
import { CartService } from '../../core/services/cart.service';
import { CategoryService } from '../../core/services/category.service';
import { MenuService } from '../../core/services/menu.service';
import { toLoadState } from '../../core/utils/load-state';
import { itemImage } from '../../core/utils/menu-images';
import { CategoryEntry } from './category-carousel/category-carousel.component';

interface HomeData {
  featured: { item: MenuItem; category: string }[];
  /** Platform-wide categories that have dishes, each listed once. */
  categories: CategoryEntry[];
}

export const FEATURED_LIMIT = 4;

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss', './home-featured.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  readonly image = itemImage;
  readonly cardSizes = '(min-width: 1024px) 300px, (min-width: 600px) 50vw, 100vw';

  private readonly retry$ = new BehaviorSubject<void>(undefined);

  readonly state$ = this.retry$.pipe(
    switchMap(() =>
      toLoadState(
        combineLatest([this.menuService.getMenu(), this.categoryService.getBrowseEntries()]).pipe(
          map(([menu, categories]): HomeData => {
            const names = new Map(menu.categories.map((c) => [c.id, c.name]));
            return {
              featured: menu.items
                .filter((item) => item.featured)
                // As many as fit one desktop row (4 × 260px+ cards in the 1200px container).
                .slice(0, FEATURED_LIMIT)
                .map((item) => ({ item, category: names.get(item.categoryId) ?? '' })),
              categories,
            };
          }),
        ),
      ),
    ),
  );

  constructor(
    private readonly menuService: MenuService,
    private readonly cart: CartService,
    private readonly categoryService: CategoryService,
  ) {}

  addToCart(item: MenuItem): void {
    this.cart.add(item);
  }

  retry(): void {
    this.retry$.next();
  }

  trackById(_: number, entry: { item: MenuItem }): string {
    return entry.item.id;
  }
}
