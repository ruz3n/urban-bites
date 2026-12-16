import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { OrderConfirmationComponent } from './order-confirmation/order-confirmation.component';
import { orderTitleResolver } from './order-title.resolver';

/** Lazy confirmation route: /order/:reference (a bare /order shows the not-found state). */
export const ORDER_ROUTES: Routes = [
  { path: '', pathMatch: 'full', title: 'Order not found | Urban Bites', component: OrderConfirmationComponent },
  { path: ':reference', title: orderTitleResolver, component: OrderConfirmationComponent },
];

@NgModule({
  declarations: [OrderConfirmationComponent],
  imports: [CommonModule, SharedModule, RouterModule.forChild(ORDER_ROUTES)],
})
export class OrderModule {}
