import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { CategoryPageComponent } from './category-page/category-page.component';
import { categoryTitle, knownCategory } from './category-routing';

export const CATEGORY_ROUTES: Routes = [
  // `/categories` itself has no page.
  { path: '', pathMatch: 'full', loadChildren: () => import('../not-found/not-found.module').then((m) => m.NotFoundModule) },
  { path: ':categoryId', canMatch: [knownCategory], title: categoryTitle, component: CategoryPageComponent },
];

@NgModule({
  declarations: [CategoryPageComponent],
  imports: [CommonModule, SharedModule, RouterModule.forChild(CATEGORY_ROUTES)],
})
export class CategoriesModule {}
