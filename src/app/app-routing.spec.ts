import { Route, Routes } from '@angular/router';

import { APP_ROUTES } from './app-routing.module';
import { HOME_ROUTES } from './features/home/home.module';
import { MENU_ROUTES } from './features/menu/menu.module';
import { RESTAURANT_ROUTES } from './features/restaurants/restaurants.module';
import { NOT_FOUND_ROUTES } from './features/not-found/not-found.module';
import { DEV_ROUTES } from './dev/dev-routes';
import { CART_ROUTES } from './features/cart/cart.module';
import { CHECKOUT_ROUTES } from './features/checkout/checkout.module';
import { ORDER_ROUTES } from './features/checkout/order.module';

describe('route titles', () => {
  // Page routes, including the children of `restaurants/:restaurantId`.
  const pages = (routes: Routes): Routes =>
    routes.flatMap((r) => (r.children ? pages(r.children) : r.component ? [r] : []));
  const pageRoutes: Routes = [...HOME_ROUTES, ...pages(RESTAURANT_ROUTES), ...MENU_ROUTES, ...CART_ROUTES, ...CHECKOUT_ROUTES, ...ORDER_ROUTES, ...NOT_FOUND_ROUTES, ...DEV_ROUTES];

  it('gives every page route a title so titles never go stale', () => {
    const missing = pageRoutes.filter((route: Route) => !route.title).map((r) => r.path);
    expect(missing).toEqual([]);
  });

  it('uses the agreed static titles', () => {
    expect(HOME_ROUTES[0].title).toBe('Urban Bites');
    expect(RESTAURANT_ROUTES.find((r) => r.path === '')?.title).toBe('Restaurants | Urban Bites');
    expect(NOT_FOUND_ROUTES[0].title).toBe('Page not found | Urban Bites');
    expect(CART_ROUTES[0].title).toBe('Cart | Urban Bites');
    expect(CHECKOUT_ROUTES[0].title).toBe('Checkout | Urban Bites');
    expect(ORDER_ROUTES.map((r) => r.path)).toEqual(['', ':reference']);
    expect(ORDER_ROUTES[0].title).toBe('Order not found | Urban Bites');
  });

  it('registers home, restaurants, the old menu path, cart and a final catch-all route', () => {
    expect(APP_ROUTES.map((r) => r.path)).toContain('');
    expect(APP_ROUTES.map((r) => r.path)).toContain('restaurants');
    expect(APP_ROUTES.map((r) => r.path)).toContain('menu');
    expect(APP_ROUTES.map((r) => r.path)).toContain('cart');
    expect(APP_ROUTES.map((r) => r.path)).toContain('checkout');
    expect(APP_ROUTES.map((r) => r.path)).toContain('order');
    expect(APP_ROUTES[APP_ROUTES.length - 1].path).toBe('**');
  });
});
