import { Injectable } from '@angular/core';
import { Observable, combineLatest, map } from 'rxjs';

import { MenuItem } from '../models/menu.models';
import { CategoryResults, PlatformCategory, categoryResults, platformCategories } from '../utils/platform-categories';
import { MenuService } from './menu.service';
import { RestaurantService } from './restaurant.service';

/** Platform-wide categories, built from every restaurant's menu. */
@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly data$ = combineLatest([this.menus.getAllMenus(), this.restaurants.getRestaurants()]);

  constructor(
    private readonly menus: MenuService,
    private readonly restaurants: RestaurantService,
  ) {}

  getCategories(): Observable<PlatformCategory[]> {
    return this.data$.pipe(map(([menu, restaurants]) => platformCategories(menu, restaurants)));
  }

  /** Categories that have dishes, each pictured by its first featured dish (or its first dish). */
  getBrowseEntries(): Observable<{ category: PlatformCategory; item: MenuItem }[]> {
    return this.data$.pipe(
      map(([menu, restaurants]) =>
        platformCategories(menu, restaurants).flatMap((category) => {
          const items = categoryResults(menu, restaurants, category.id)!.groups.flatMap((g) => g.items);
          const item = items.find((i) => i.featured) ?? items[0];
          return item ? [{ category, item }] : [];
        }),
      ),
    );
  }

  /** The category's dishes grouped by restaurant, or null for an unknown category. */
  getResults(id: string): Observable<CategoryResults | null> {
    return this.data$.pipe(map(([menu, restaurants]) => categoryResults(menu, restaurants, id)));
  }
}
