import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { CheckoutPageComponent } from './checkout-page/checkout-page.component';

export const CHECKOUT_ROUTES: Routes = [
  { path: '', title: 'Checkout | Urban Bites', component: CheckoutPageComponent },
];

@NgModule({
  declarations: [CheckoutPageComponent],
  imports: [CommonModule, ReactiveFormsModule, SharedModule, RouterModule.forChild(CHECKOUT_ROUTES)],
})
export class CheckoutModule {}
