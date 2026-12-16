import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { catchError, map, of, take } from 'rxjs';

import { MenuService } from '../../core/services/menu.service';

/** Page title for a dish of the restaurant in the URL: "<Dish> | Urban Bites", or a not-found title. */
export const menuItemTitleResolver: ResolveFn<string> = (route) =>
  inject(MenuService)
    .getRestaurantItem(route.paramMap.get('restaurantId') ?? '', route.paramMap.get('itemId') ?? '')
    .pipe(
      take(1),
      map((result) => (result ? `${result.item.name} | Urban Bites` : 'Dish not found | Urban Bites')),
      catchError(() => of('Menu | Urban Bites')),
    );
