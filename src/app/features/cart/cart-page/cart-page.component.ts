import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef } from '@angular/core';
import { catchError, of, switchMap } from 'rxjs';

import { CART_RULES } from '../../../core/config/cart-rules';
import { CartEntry, CartView } from '../../../core/models/cart.models';
import { Offer } from '../../../core/models/offer.models';
import { CartService } from '../../../core/services/cart.service';
import { OfferService } from '../../../core/services/offer.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { PricedOffer } from '../../../core/utils/cart-pricing';
import { menuImage } from '../../../core/utils/menu-images';
import { dishLink, restaurantLink } from '../../../core/utils/restaurant-links';

@Component({
  selector: 'app-cart-page',
  templateUrl: './cart-page.component.html',
  styleUrls: ['./cart-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPageComponent {
  readonly max = CART_RULES.maxQuantityPerItem;
  readonly view$ = this.cart.view$;
  readonly removedUnavailable$ = this.cart.removedUnavailable$;
  readonly image = menuImage;
  readonly dishLink = dishLink;
  readonly restaurantLink = restaurantLink;

  /** The restaurant every dish in the cart comes from. */
  readonly restaurant$ = this.cart.restaurantId$.pipe(
    switchMap((id) => (id ? this.restaurants.getRestaurant(id) : of(null))),
  );

  /** Active offers of the cart's own restaurant (none for an empty cart, or if the offers can't load). */
  readonly availableOffers$ = this.cart.restaurantId$.pipe(
    switchMap((id) => (id ? this.offerService.getRestaurantOffers(id).pipe(catchError(() => of([]))) : of([]))),
  );

  /** Polite announcement for quantity changes and removals. */
  announcement = '';

  constructor(
    readonly cart: CartService,
    private readonly restaurants: RestaurantService,
    private readonly offerService: OfferService,
    private readonly host: ElementRef<HTMLElement>,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  trackById(_: number, entry: CartEntry): string {
    return entry.item.id;
  }

  trackByOffer(_: number, entry: PricedOffer): string {
    return entry.offer.id;
  }

  trackByOfferId(_: number, offer: Offer): string {
    return offer.id;
  }

  /** How many of this offer the cart holds. */
  inCart(view: CartView, offer: Offer): number {
    return view.offers.find((entry) => entry.offer.id === offer.id)?.quantity ?? 0;
  }

  setQuantity(entry: CartEntry, quantity: number): void {
    this.cart.setQuantity(entry.item.id, quantity);
    const limit = quantity >= this.max ? ` That's the maximum of ${this.max} per dish.` : '';
    this.announce(`${entry.item.name}: quantity ${quantity}.${limit}`);
  }

  setOfferQuantity(entry: PricedOffer, quantity: number): void {
    const max = entry.offer.maxPerOrder;
    this.cart.setOfferQuantity(entry.offer.id, quantity);
    this.announce(`${entry.offer.title}: quantity ${quantity}.${quantity >= max ? ` That's the maximum of ${max} per order.` : ''}`);
  }

  remove(entry: CartEntry, entries: CartEntry[]): void {
    const index = entries.indexOf(entry);
    const next = entries[index + 1] ?? entries[index - 1] ?? null;
    this.cart.remove(entry.item.id);
    this.announce(`${entry.item.name} removed from your cart.`);
    this.focusAfterRemoval(next ? `[data-line="${next.item.id}"] .line__name a` : null);
  }

  removeOffer(entry: PricedOffer): void {
    this.cart.removeOffer(entry.offer.id);
    this.announce(`${entry.offer.title} removed from your cart.`);
    this.focusAfterRemoval(null);
  }

  /** Takes out everything the pricing could not price (counted in the notice above the cart). */
  removeUnpriced(view: CartView): void {
    for (const { kind, id } of view.pricing.rejected) {
      if (kind === 'line') {
        this.cart.remove(id);
      } else {
        this.cart.removeOffer(id);
      }
    }
    this.announce('Items that could not be priced were removed from your cart.');
  }

  /** Keep focus in a sensible place once a row is gone: the next dish, or the page heading. */
  private focusAfterRemoval(selector: string | null): void {
    setTimeout(() => {
      const root = this.host.nativeElement;
      const target = (selector && root.querySelector<HTMLElement>(selector)) || root.querySelector<HTMLElement>('h1');
      if (target) {
        if (target.tagName === 'H1') {
          target.setAttribute('tabindex', '-1');
        }
        target.focus();
      }
    });
  }

  private announce(message: string): void {
    // Clear first so repeating the same message is still announced.
    this.announcement = '';
    this.cdr.markForCheck();
    setTimeout(() => {
      this.announcement = message;
      this.cdr.markForCheck();
    }, 50);
  }
}
