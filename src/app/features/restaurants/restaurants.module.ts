import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { RestaurantDirectoryComponent } from './restaurant-directory/restaurant-directory.component';
import { RestaurantHomeComponent } from './restaurant-home/restaurant-home.component';
import { RestaurantOffersComponent } from './restaurant-offers/restaurant-offers.component';
import { confirmRestaurantSwitch, knownRestaurant, restaurantTitle } from './restaurant-routing';

export const RESTAURANT_ROUTES: Routes = [
  { path: '', title: 'Restaurants | Urban Bites', component: RestaurantDirectoryComponent },
  {
    path: ':restaurantId',
    canMatch: [knownRestaurant],
    canActivate: [confirmRestaurantSwitch],
    children: [
      { path: '', title: restaurantTitle(), component: RestaurantHomeComponent },
      { path: 'menu', loadChildren: () => import('../menu/menu.module').then((m) => m.MenuModule) },
    ],
  },
];

@NgModule({
  declarations: [RestaurantDirectoryComponent, RestaurantHomeComponent, RestaurantOffersComponent],
  imports: [CommonModule, SharedModule, RouterModule.forChild(RESTAURANT_ROUTES)],
})
export class RestaurantsModule {}
