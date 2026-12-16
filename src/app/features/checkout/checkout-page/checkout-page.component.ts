import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Inject,
  LOCALE_ID,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { formatNumber } from '@angular/common';
import { FormBuilder } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { CART_RULES } from '../../../core/config/cart-rules';
import { FulfilmentMethod } from '../../../core/models/cart.models';
import { CartService } from '../../../core/services/cart.service';
import { OrderPlacementError, OrderService } from '../../../core/services/order.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import {
  CHECKOUT_RULES,
  checkoutErrorMessage,
  deliveryAddressValidator,
  nameValidator,
  notesValidator,
  phoneValidator,
} from '../../../core/utils/checkout-validators';
import { calculateOrderSummary } from '../../../core/utils/order-summary';

export type CheckoutField = 'name' | 'phone' | 'address' | 'notes';

const FIELD_ORDER: CheckoutField[] = ['name', 'phone', 'address', 'notes'];
const FIELD_LABELS: Record<CheckoutField, string> = {
  name: 'Full name',
  phone: 'Phone number',
  address: 'Delivery address',
  notes: 'Order notes',
};

@Component({
  selector: 'app-checkout-page',
  templateUrl: './checkout-page.component.html',
  styleUrls: ['./checkout-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutPageComponent implements OnDestroy {
  readonly rules = CHECKOUT_RULES;
  readonly deliveryFee = CART_RULES.deliveryFee;

  readonly form = this.fb.nonNullable.group({
    name: ['', nameValidator],
    phone: ['', phoneValidator],
    fulfilment: this.fb.nonNullable.control<FulfilmentMethod>('delivery'),
    address: ['', deliveryAddressValidator],
    landmark: [''],
    notes: ['', notesValidator],
  });

  private readonly fulfilment$ = this.form.controls.fulfilment.valueChanges.pipe(
    startWith(this.form.controls.fulfilment.value),
  );

  /** The cart's own restaurant (never one passed in from elsewhere). */
  readonly restaurant$ = this.cart.restaurantId$.pipe(
    switchMap((id) => (id ? this.restaurants.getRestaurant(id) : of(null))),
    catchError(() => of(null)),
  );

  /** Live cart with the summary recalculated for the chosen option; null if the menu could not load. */
  readonly view$ = combineLatest([this.cart.view$, this.fulfilment$]).pipe(
    map(([view, fulfilment]) => ({ entries: view.entries, summary: calculateOrderSummary(view.entries, fulfilment) })),
    catchError(() => of(null)),
  );

  submitted = false;
  /** True from a valid submission until navigation, so the emptied cart never flashes. */
  placing = false;
  placeError: string | null = null;
  errorList: { field: CheckoutField; message: string }[] = [];
  announcement = '';

  @ViewChild('errorSummary') errorSummary?: ElementRef<HTMLElement>;
  @ViewChild('placeErrorBox') placeErrorBox?: ElementRef<HTMLElement>;

  private readonly sub: Subscription;

  constructor(
    private readonly fb: FormBuilder,
    private readonly cart: CartService,
    private readonly orders: OrderService,
    private readonly router: Router,
    private readonly restaurants: RestaurantService,
    private readonly host: ElementRef<HTMLElement>,
    private readonly cdr: ChangeDetectorRef,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) {
    // The address rule depends on its sibling, which only exists once the group is built.
    this.form.controls.address.updateValueAndValidity();
    this.sub = this.form.controls.fulfilment.valueChanges.subscribe((fulfilment) => {
      this.form.controls.address.updateValueAndValidity();
      this.announceFulfilment(fulfilment);
    });
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  get isDelivery(): boolean {
    return this.form.controls.fulfilment.value === 'delivery';
  }

  /** Error text once the field was left or the form submitted. */
  error(field: CheckoutField): string | null {
    const control = this.form.controls[field];
    if (!(control.touched || this.submitted)) {
      return null;
    }
    return checkoutErrorMessage(field, control.errors);
  }

  length(field: 'address' | 'notes'): number {
    return this.form.controls[field].value.trim().length;
  }

  focusField(field: CheckoutField, event: Event): void {
    event.preventDefault();
    this.host.nativeElement.querySelector<HTMLElement>(`#checkout-${field}`)?.focus();
  }

  async submit(): Promise<void> {
    if (this.placing) {
      return;
    }
    this.submitted = true;
    this.placeError = null;
    this.form.markAllAsTouched();
    this.errorList = FIELD_ORDER.flatMap((field) => {
      const message = field === 'address' && !this.isDelivery ? null : this.error(field);
      return message ? [{ field, message: `${FIELD_LABELS[field]}: ${message}` }] : [];
    });
    if (this.errorList.length) {
      this.cdr.markForCheck();
      setTimeout(() => this.errorSummary?.nativeElement.focus());
      return;
    }

    this.placing = true;
    this.cdr.markForCheck();
    const { name, phone, fulfilment, address, landmark, notes } = this.form.getRawValue();
    try {
      const order = await this.orders.placeOrder({
        fulfilment,
        customer: { name, phone, address, landmark },
        notes,
      });
      await this.router.navigate(['/order', order.reference], { replaceUrl: true });
    } catch (error) {
      this.placing = false;
      this.placeError = this.describeFailure(error);
      this.cdr.markForCheck();
      setTimeout(() => this.placeErrorBox?.nativeElement.focus());
    }
  }

  private describeFailure(error: unknown): string {
    const reason = error instanceof OrderPlacementError ? error.reason : null;
    switch (reason) {
      case 'storage-unavailable':
      case 'storage-write':
        return "Your order couldn't be saved on this device, so it hasn't been placed. Your cart is unchanged. Check that your browser allows this site to store data, then try again.";
      case 'invalid-cart':
        return "Your cart couldn't be checked against the restaurant's menu, so the order hasn't been placed. Please review your cart and try again.";
      case 'empty-cart':
        return 'Your cart is empty, so there is nothing to order.';
      case 'in-progress':
        return 'Your order is already being placed.';
      default:
        return 'Something went wrong while placing your order, so it hasn\'t been placed. Your cart is unchanged. Please try again.';
    }
  }

  private announceFulfilment(fulfilment: FulfilmentMethod): void {
    this.cart.view$.subscribe({
      next: (view) => {
        const summary = calculateOrderSummary(view.entries, fulfilment);
        if (!summary) {
          return;
        }
        const total = formatNumber(summary.total, this.locale, '1.0-0');
        this.announcement =
          fulfilment === 'pickup'
            ? `Pickup selected. Pickup is free. Total NPR ${total}.`
            : `Delivery selected. Delivery fee NPR ${formatNumber(summary.deliveryFee, this.locale, '1.0-0')}. Total NPR ${total}.`;
        this.cdr.markForCheck();
      },
      error: () => undefined,
    }).unsubscribe();
  }
}
