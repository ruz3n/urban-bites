import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { DEV_ROUTES } from './dev/dev-routes';

/**
 * Page titles live on each feature's child routes (HOME_ROUTES, MENU_ROUTES,
 * NOT_FOUND_ROUTES), so every page sets its own title.
 */
export const APP_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadChildren: () => import('./features/home/home.module').then((m) => m.HomeModule),
  },
  {
    path: 'menu',
    loadChildren: () => import('./features/menu/menu.module').then((m) => m.MenuModule),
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
  imports: [RouterModule.forRoot(APP_ROUTES, { scrollPositionRestoration: 'enabled' })],
  exports: [RouterModule],
})
export class AppRoutingModule {}
