import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { CartPageComponent } from './cart-page/cart-page.component';

export const CART_ROUTES: Routes = [{ path: '', title: 'Cart | Urban Bites', component: CartPageComponent }];

@NgModule({
  declarations: [CartPageComponent],
  imports: [CommonModule, SharedModule, RouterModule.forChild(CART_ROUTES)],
})
export class CartModule {}
