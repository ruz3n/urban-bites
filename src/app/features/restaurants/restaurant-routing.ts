import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, ResolveFn, Router } from '@angular/router';
import { catchError, map, of, take } from 'rxjs';

import { DEFAULT_RESTAURANT_ID } from '../../core/config/restaurants';
import { CartService } from '../../core/services/cart.service';
import { MenuService } from '../../core/services/menu.service';
import { RestaurantSwitchService } from '../../core/services/restaurant-switch.service';
import { RestaurantService } from '../../core/services/restaurant.service';
import { dishLink, restaurantLink, restaurantMenuLink } from '../../core/utils/restaurant-links';

/**
 * Only matches known restaurants, so an unknown id falls through to the app's
 * "Page not found" route (with the URL unchanged). If the list can't load, the
 * page matches and shows its own error and retry instead.
 */
export const knownRestaurant: CanMatchFn = (_route, segments) =>
  inject(RestaurantService)
    .getRestaurant(segments[0]?.path ?? '')
    .pipe(
      take(1),
      map((restaurant) => restaurant !== null),
      catchError(() => of(true)),
    );

/**
 * Entering another restaurant's pages (directory link, typed URL, back/forward) while
 * the cart holds dishes asks first. Same restaurant or an empty cart: no question.
 * Cancel keeps the cart and the current page; on a first page load (nothing to stay
 * on) it opens the cart's restaurant instead of the one requested.
 */
export const confirmRestaurantSwitch: CanActivateFn = async (route) => {
  const cart = inject(CartService);
  const router = inject(Router);
  const switcher = inject(RestaurantSwitchService);
  const target = route.paramMap.get('restaurantId') ?? '';
  const current = cart.restaurantId;
  if (!cart.hasItems || !current || current === target) {
    return true;
  }
  if (await switcher.confirm(current, target)) {
    cart.switchRestaurant(target);
    return true;
  }
  return router.navigated ? false : router.createUrlTree(restaurantLink(current));
};

/** Page title from the restaurant's name, e.g. "Momo Mandala | Urban Bites". */
export function restaurantTitle(suffix = ''): ResolveFn<string> {
  return (route) =>
    inject(RestaurantService)
      .getRestaurant(route.paramMap.get('restaurantId') ?? '')
      .pipe(
        take(1),
        map((restaurant) => (restaurant ? `${restaurant.name}${suffix} | Urban Bites` : 'Restaurants | Urban Bites')),
        catchError(() => of('Restaurants | Urban Bites')),
      );
}

/** Old `/menu` was the original restaurant's menu: send it there, keeping filters. */
export const legacyMenuRedirect: CanActivateFn = (route) =>
  inject(Router).createUrlTree(restaurantMenuLink(DEFAULT_RESTAURANT_ID), { queryParams: route.queryParams });

/**
 * Old `/menu/:itemId` goes to the dish under its own restaurant. Unknown dishes go
 * to the original restaurant's menu, where the page shows "Dish not found".
 */
export const legacyDishRedirect: CanActivateFn = (route) => {
  const router = inject(Router);
  const itemId = route.paramMap.get('itemId') ?? '';
  return inject(MenuService)
    .findDish(itemId)
    .pipe(
      take(1),
      catchError(() => of(null)),
      map((dish) => router.createUrlTree(dishLink(dish?.restaurantId ?? DEFAULT_RESTAURANT_ID, itemId))),
    );
};
