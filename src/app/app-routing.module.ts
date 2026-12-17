import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { DEV_ROUTES } from './dev/dev-routes';
import { legacyDishRedirect, legacyMenuRedirect } from './features/restaurants/restaurant-routing';

/**
 * Page titles live on each feature's child routes (HOME_ROUTES, RESTAURANT_ROUTES,
 * CATEGORY_ROUTES, MENU_ROUTES, NOT_FOUND_ROUTES), so every page sets its own title.
 */
export const APP_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./features/home/home.module').then((m) => m.HomeModule),
  },
  {
    path: 'restaurants',
    loadChildren: () => import('./features/restaurants/restaurants.module').then((m) => m.RestaurantsModule),
  },
  {
    path: 'categories',
    loadChildren: () => import('./features/categories/categories.module').then((m) => m.CategoriesModule),
  },
  {
    // Old single-restaurant links: redirected to the restaurant-specific pages.
    path: 'menu',
    children: [
      { path: '', pathMatch: 'full', canActivate: [legacyMenuRedirect], children: [] },
      { path: ':itemId', canActivate: [legacyDishRedirect], children: [] },
    ],
  },
  {
    path: 'cart',
    loadChildren: () => import('./features/cart/cart.module').then((m) => m.CartModule),
  },
  {
    path: 'checkout',
    loadChildren: () => import('./features/checkout/checkout.module').then((m) => m.CheckoutModule),
  },
  {
    path: 'order',
    loadChildren: () => import('./features/checkout/order.module').then((m) => m.OrderModule),
  },
  ...DEV_ROUTES,
  {
    path: '**',
    loadChildren: () => import('./features/not-found/not-found.module').then((m) => m.NotFoundModule),
  },
];

@NgModule({
  imports: [RouterModule.forRoot(APP_ROUTES, {
      scrollPositionRestoration: 'enabled',
      // A cancelled back/forward navigation (e.g. a declined restaurant switch) puts the history position back.
      canceledNavigationResolution: 'computed',
    })],
  exports: [RouterModule],
})
export class AppRoutingModule {}
