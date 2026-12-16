import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

import { OrderSummary } from '../../../core/models/cart.models';

/** Subtotal, fee for the chosen option (delivery or pickup) and total. Used by cart, checkout and confirmation. */
@Component({
  selector: 'app-order-summary',
  templateUrl: './order-summary.component.html',
  styleUrls: ['./order-summary.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderSummaryComponent {
  @Input() summary!: OrderSummary;
  @Input() headingId = 'order-summary-heading';
  @Input() heading = 'Order summary';
  /** Small print under the total; null hides it. */
  @Input() note: string | null = 'Free if you choose pickup at checkout.';
}
