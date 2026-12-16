import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';

import { DEFAULT_RESTAURANT_ID } from '../config/restaurants';
import { MenuCategoryData, MenuData, MenuItem } from '../models/menu.models';

export const MENU_DATA_URL = 'assets/data/menu.json';

/** One restaurant's categories (sorted by `order`) and dishes. */
export function restaurantMenu(menu: MenuData, restaurantId: string): MenuData {
  return {
    categories: menu.categories
      .filter((category) => category.restaurantId === restaurantId)
      .sort((a, b) => a.order - b.order),
    items: menu.items.filter((item) => item.restaurantId === restaurantId),
  };
}

/**
 * Loads every restaurant's menu once and shares it. A failed load is not cached,
 * so a later subscription (e.g. a retry) requests the file again.
 */
@Injectable({ providedIn: 'root' })
export class MenuService {
  private readonly all$: Observable<MenuData>;
  private readonly menu$: Observable<MenuData>;

  /** Last query params used on each restaurant's menu page, so "Back to menu" restores filters. */
  lastMenuQuery: Record<string, { category?: string; q?: string }> = {};

  constructor(http: HttpClient) {
    this.all$ = http.get<MenuData>(MENU_DATA_URL).pipe(shareReplay(1));
    // The Urban Bites homepage (`/`) shows the original restaurant's menu.
    this.menu$ = this.getRestaurantMenu(DEFAULT_RESTAURANT_ID).pipe(shareReplay(1));
  }

  /** The original restaurant's menu, which the Urban Bites homepage shows. */
  getMenu(): Observable<MenuData> {
    return this.menu$;
  }

  /** Every restaurant's dishes, e.g. to resolve cart lines from any restaurant. */
  getAllMenus(): Observable<MenuData> {
    return this.all$;
  }

  /** A dish from any restaurant, or null when unknown (used to redirect old `/menu/:itemId` links). */
  findDish(id: string): Observable<MenuItem | null> {
    return this.all$.pipe(map((menu) => menu.items.find((item) => item.id === id) ?? null));
  }

  /** One restaurant's categories (sorted) and dishes; empty for an unknown restaurant. */
  getRestaurantMenu(restaurantId: string): Observable<MenuData> {
    return this.all$.pipe(map((menu) => restaurantMenu(menu, restaurantId)));
  }

  getFeatured(): Observable<MenuItem[]> {
    return this.menu$.pipe(map((menu) => menu.items.filter((item) => item.featured)));
  }

  /** Emits the item and its category, or null when the id is unknown. */
  getItem(id: string): Observable<{ item: MenuItem; category: MenuCategoryData | null } | null> {
    return this.menu$.pipe(map((menu) => findItem(menu, id)));
  }

  /** Emits a dish of the given restaurant, or null when unknown or from another restaurant. */
  getRestaurantItem(
    restaurantId: string,
    itemId: string,
  ): Observable<{ item: MenuItem; category: MenuCategoryData | null } | null> {
    return this.getRestaurantMenu(restaurantId).pipe(map((menu) => findItem(menu, itemId)));
  }
}

function findItem(menu: MenuData, id: string): { item: MenuItem; category: MenuCategoryData | null } | null {
  const item = menu.items.find((candidate) => candidate.id === id);
  if (!item) {
    return null;
  }
  return { item, category: menu.categories.find((c) => c.id === item.categoryId) ?? null };
}
