import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';

import { OrderService } from '../../core/services/order.service';

/** "Order UB-… | Urban Bites", or "Order not found | Urban Bites". */
export const orderTitleResolver: ResolveFn<string> = (route) => {
  const order = inject(OrderService).getOrder(route.paramMap.get('reference') ?? '');
  return order ? `Order ${order.reference} | Urban Bites` : 'Order not found | Urban Bites';
};
