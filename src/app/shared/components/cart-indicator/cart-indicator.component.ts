import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Cart icon with an item-count badge.
 *
 * Presentation only: it displays the count it is given and holds no cart
 * state. When `route` is null (no cart page yet) it renders as a non-interactive
 * status element rather than a dead link.
 */
@Component({
  selector: 'app-cart-indicator',
  templateUrl: './cart-indicator.component.html',
  styleUrls: ['./cart-indicator.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartIndicatorComponent {
  /** Router path of the cart page, or null while it does not exist. */
  @Input() route: string | null = null;

  private itemCount = 0;

  /** Number of items in the cart. Negative or non-integer values are normalised. */
  @Input()
  set count(value: number | null | undefined) {
    const numeric = Number(value);
    this.itemCount = Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : 0;
  }
  get count(): number {
    return this.itemCount;
  }

  get isEmpty(): boolean {
    return this.itemCount === 0;
  }

  /** Badge text, capped so it always fits the badge. */
  get displayCount(): string {
    return this.itemCount > 99 ? '99+' : String(this.itemCount);
  }

  get accessibleLabel(): string {
    if (this.isEmpty) {
      return 'Cart, empty';
    }
    return `Cart, ${this.itemCount} ${this.itemCount === 1 ? 'item' : 'items'}`;
  }
}
