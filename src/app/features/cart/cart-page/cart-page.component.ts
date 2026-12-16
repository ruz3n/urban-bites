import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef } from '@angular/core';

import { CART_RULES } from '../../../core/config/cart-rules';
import { CartEntry } from '../../../core/models/cart.models';
import { CartService } from '../../../core/services/cart.service';
import { menuImage } from '../../../core/utils/menu-images';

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

  /** Polite announcement for quantity changes and removals. */
  announcement = '';

  constructor(
    readonly cart: CartService,
    private readonly host: ElementRef<HTMLElement>,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  trackById(_: number, entry: CartEntry): string {
    return entry.item.id;
  }

  setQuantity(entry: CartEntry, quantity: number): void {
    this.cart.setQuantity(entry.item.id, quantity);
    const limit = quantity >= this.max ? ` That's the maximum of ${this.max} per dish.` : '';
    this.announce(`${entry.item.name}: quantity ${quantity}.${limit}`);
  }

  remove(entry: CartEntry, entries: CartEntry[]): void {
    const index = entries.indexOf(entry);
    const next = entries[index + 1] ?? entries[index - 1] ?? null;
    this.cart.remove(entry.item.id);
    this.announce(`${entry.item.name} removed from your cart.`);
    // Keep focus in a sensible place once the row is gone.
    setTimeout(() => {
      const root = this.host.nativeElement;
      const target = next
        ? root.querySelector<HTMLElement>(`[data-line="${next.item.id}"] .line__name a`)
        : root.querySelector<HTMLElement>('h1');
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
