import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';

import { MenuCategoryData, MenuData, MenuItem } from '../models/menu.models';

export const MENU_DATA_URL = 'assets/data/menu.json';

/**
 * Loads the mock menu once and shares it. A failed load is not cached, so a
 * later subscription (e.g. a retry) requests the file again.
 */
@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly menu$: Observable<MenuData>;

  /** Last query params used on the menu page, so "Back to menu" restores filters. */
  lastMenuQuery: { category?: string; q?: string } = {};

  constructor(http: HttpClient) {
    this.menu$ = http.get<MenuData>(MENU_DATA_URL).pipe(
      map((data) => ({
        categories: [...data.categories].sort((a, b) => a.order - b.order),
        items: data.items,
      })),
      shareReplay(1),
    );
  }

  getMenu(): Observable<MenuData> {
    return this.menu$;
  }

  getFeatured(): Observable<MenuItem[]> {
    return this.menu$.pipe(map((menu) => menu.items.filter((item) => item.featured)));
  }

  /** Emits the item and its category, or null when the id is unknown. */
  getItem(id: string): Observable<{ item: MenuItem; category: MenuCategoryData | null } | null> {
    return this.menu$.pipe(
      map((menu) => {
        const item = menu.items.find((candidate) => candidate.id === id);
        if (!item) {
          return null;
        }
        return { item, category: menu.categories.find((c) => c.id === item.categoryId) ?? null };
      }),
    );
  }
}
