import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { FoodDetailsComponent } from './food-details/food-details.component';
import { restaurantTitle } from '../restaurants/restaurant-routing';
import { menuItemTitleResolver } from './menu-item-title.resolver';
import { MenuPageComponent } from './menu-page/menu-page.component';

/** Mounted under `restaurants/:restaurantId/menu`. */
export const MENU_ROUTES: Routes = [
  { path: '', title: restaurantTitle(' menu'), component: MenuPageComponent },
  { path: ':itemId', title: menuItemTitleResolver, component: FoodDetailsComponent },
];

@NgModule({
  declarations: [MenuPageComponent, FoodDetailsComponent],
  imports: [CommonModule, SharedModule, RouterModule.forChild(MENU_ROUTES)],
})
export class MenuModule {}
