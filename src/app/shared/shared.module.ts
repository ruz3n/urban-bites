import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { CartIndicatorComponent } from './components/cart-indicator/cart-indicator.component';
import { CategoryNavComponent } from './components/category-nav/category-nav.component';
import { FoodCardComponent } from './components/food-card/food-card.component';
import { FooterComponent } from './components/footer/footer.component';
import { HeaderComponent } from './components/header/header.component';
import { OrderSummaryComponent } from './components/order-summary/order-summary.component';
import { QuantityStepperComponent } from './components/quantity-stepper/quantity-stepper.component';
import { SwitchRestaurantDialogComponent } from './components/switch-restaurant-dialog/switch-restaurant-dialog.component';
import { ToastComponent } from './components/toast/toast.component';

const SHARED_COMPONENTS = [
  HeaderComponent,
  FooterComponent,
  FoodCardComponent,
  CategoryNavComponent,
  CartIndicatorComponent,
  QuantityStepperComponent,
  ToastComponent,
  OrderSummaryComponent,
  SwitchRestaurantDialogComponent,
];

/** Reusable presentation components shared by every Urban Bites screen. */
@NgModule({
  declarations: SHARED_COMPONENTS,
  imports: [CommonModule, RouterModule],
  exports: SHARED_COMPONENTS,
})
export class SharedModule {}
