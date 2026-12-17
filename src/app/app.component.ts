import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Observable, Subscription, filter } from 'rxjs';

import { AddOfferResult, AddToCartResult } from './core/models/cart.models';
import { CartService } from './core/services/cart.service';
import { RestaurantSwitchService } from './core/services/restaurant-switch.service';
import { addOfferMessage, addToCartMessage } from './core/utils/cart-messages';

import { NavLink } from './shared/models';
import { isRouteAvailable } from './shared/utils/route-availability';

/** Every navigation destination the app will eventually have. */
const PRIMARY_NAV: NavLink[] = [
  { label: 'Home', path: '/', exact: true },
  { label: 'Restaurants', path: '/restaurants' },
];
const ORDER_ACTION: NavLink = { label: 'Order now', path: '/restaurants' };
const CART_PATH = '/cart';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnDestroy {
  title = 'urban-bites';

  /** Only links whose routes are registered are shown, so nothing is a dead end. */
  readonly navLinks: NavLink[];
  readonly orderAction: NavLink | null;
  readonly cartRoute: string | null;

  /** Live number of dishes in the cart. */
  readonly cartCount$: Observable<number>;

  /** Confirmation shown after adding to the cart. */
  toastMessage: string | null = null;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private readonly addedSub: Subscription;

  @ViewChild('main', { static: true }) main?: ElementRef<HTMLElement>;

  private lastPath: string | null = null;
  private readonly navSub: Subscription;

  constructor(
    router: Router,
    private readonly cart: CartService,
    private readonly switcher: RestaurantSwitchService,
  ) {
    this.cartCount$ = cart.count$;
    this.addedSub = cart.added.subscribe((result) =>
      result.conflict ? this.confirmSwitchThenAdd(result) : this.showToast(addToCartMessage(result)),
    );
    this.addedSub.add(
      cart.offerAdded.subscribe((result) =>
        result.conflict ? this.confirmSwitchThenAddOffer(result) : this.showToast(addOfferMessage(result)),
      ),
    );

    const config = router.config;
    this.navLinks = PRIMARY_NAV.filter((link) => isRouteAvailable(config, link.path));
    this.orderAction = isRouteAvailable(config, ORDER_ACTION.path) ? ORDER_ACTION : null;
    this.cartRoute = isRouteAvailable(config, CART_PATH) ? CART_PATH : null;

    this.navSub = router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => this.onNavigated(event.urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.navSub.unsubscribe();
    this.addedSub.unsubscribe();
    clearTimeout(this.toastTimer);
  }

  showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toastMessage = message;
    this.toastTimer = setTimeout(() => (this.toastMessage = null), 6000);
  }

  /**
   * A dish from another restaurant was refused (e.g. from the Urban Bites homepage while
   * the cart holds another restaurant's dishes). Ask first; only on "Switch restaurant"
   * clear the cart, switch, and add the dish.
   */
  private async confirmSwitchThenAdd({ item, conflict }: AddToCartResult): Promise<void> {
    if (conflict && (await this.switcher.confirm(conflict.cartRestaurantId, conflict.itemRestaurantId))) {
      this.cart.switchRestaurant(conflict.itemRestaurantId);
      this.cart.add(item, conflict.requested);
    }
  }

  /** The same deliberate switch for a combo from another restaurant (single-use offers are refused instead). */
  private async confirmSwitchThenAddOffer({ offer, conflict }: AddOfferResult): Promise<void> {
    if (conflict && (await this.switcher.confirm(conflict.cartRestaurantId, conflict.offerRestaurantId))) {
      this.cart.switchRestaurant(conflict.offerRestaurantId);
      this.cart.addOffer(offer, conflict.requested);
    }
  }

  dismissToast(): void {
    clearTimeout(this.toastTimer);
    this.toastMessage = null;
  }

  /**
   * After moving to a different page, focus its heading so screen-reader and
   * keyboard users start at the new content. Query-only changes (menu search and
   * filters) and the first page load leave focus alone.
   */
  private onNavigated(url: string): void {
    const path = url.split(/[?#]/)[0];
    const previous = this.lastPath;
    this.lastPath = path;
    if (previous === null || previous === path) {
      return;
    }
    setTimeout(() => {
      const main = this.main?.nativeElement;
      if (!main) {
        return;
      }
      const heading = main.querySelector<HTMLElement>('h1');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      } else {
        main.focus({ preventScroll: true });
      }
    });
  }

  /** Moves focus to the main region without changing the URL (base href safe). */
  skipToMain(event: Event, main: HTMLElement): void {
    event.preventDefault();
    main.focus();
  }
}
