import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BehaviorSubject, map, switchMap } from 'rxjs';

import { MenuCategoryData, MenuItem } from '../../core/models/menu.models';
import { CartService } from '../../core/services/cart.service';
import { MenuService } from '../../core/services/menu.service';
import { toLoadState } from '../../core/utils/load-state';
import { itemImage, menuImage } from '../../core/utils/menu-images';

interface HomeData {
  featured: { item: MenuItem; category: string }[];
  categories: { category: MenuCategoryData; count: number }[];
}

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
  readonly hero = menuImage('hero');
  readonly image = itemImage;
  readonly cardSizes = '(min-width: 1024px) 300px, (min-width: 600px) 50vw, 100vw';

  private readonly retry$ = new BehaviorSubject<void>(undefined);

  readonly state$ = this.retry$.pipe(
    switchMap(() =>
      toLoadState(
        this.menuService.getMenu().pipe(
          map((menu): HomeData => {
            const names = new Map(menu.categories.map((c) => [c.id, c.name]));
            return {
              featured: menu.items
                .filter((item) => item.featured)
                .map((item) => ({ item, category: names.get(item.categoryId) ?? '' })),
              categories: menu.categories.map((category) => ({
                category,
                count: menu.items.filter((item) => item.categoryId === category.id).length,
              })),
            };
          }),
        ),
      ),
    ),
  );

  constructor(
    private readonly menuService: MenuService,
    private readonly cart: CartService,
  ) {}

  addToCart(item: MenuItem): void {
    this.cart.add(item);
  }

  retry(): void {
    this.retry$.next();
  }

  trackById(_: number, entry: { item: MenuItem } | { category: MenuCategoryData }): string {
    return 'item' in entry ? entry.item.id : entry.category.id;
  }
}
