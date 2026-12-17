import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { CategoryCarouselComponent } from './category-carousel/category-carousel.component';
import { HomeComponent } from './home.component';
import { PromoCarouselComponent } from './promo-carousel/promo-carousel.component';
import { SpecialOffersComponent } from './special-offers/special-offers.component';

export const HOME_ROUTES: Routes = [{ path: '', title: 'Urban Bites', component: HomeComponent }];

@NgModule({
  declarations: [HomeComponent, PromoCarouselComponent, CategoryCarouselComponent, SpecialOffersComponent],
  imports: [CommonModule, SharedModule, RouterModule.forChild(HOME_ROUTES)],
})
export class HomeModule {}
