import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

import { PlacedOrder, PlacedOrderV3 } from '../../../core/models/order.models';
import { OrderService } from '../../../core/services/order.service';
import { restaurantMenuLink } from '../../../core/utils/restaurant-links';

export const DEMO_CONFIRMATION_NOTICE =
  'This is a demonstration. No restaurant has received this order and no payment was taken.';

/** Shows a saved order by reference. Reads only the stored snapshot, never the menu or cart. */
@Component({
  selector: 'app-order-confirmation',
  templateUrl: './order-confirmation.component.html',
  styleUrls: ['./order-confirmation.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderConfirmationComponent {
  readonly notice = DEMO_CONFIRMATION_NOTICE;
  readonly restaurantMenuLink = restaurantMenuLink;

  readonly state$ = this.route.paramMap.pipe(
    map((params) => ({ order: this.orders.getOrder(params.get('reference') ?? '') })),
  );

  /** The order when it can hold offers (version 3); version 2 orders have none and show no offer details. */
  asV3(order: PlacedOrder): PlacedOrderV3 | null {
    return order.version === 3 ? order : null;
  }

  /** Formatted with the browser's Intl API (keeps Angular's date-pipe code out of the main bundle). */
  placedAt(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  }

  constructor(
    private readonly route: ActivatedRoute,
    private readonly orders: OrderService,
  ) {}
}
