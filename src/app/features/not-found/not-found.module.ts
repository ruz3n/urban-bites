import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { NotFoundComponent } from './not-found.component';

export const NOT_FOUND_ROUTES: Routes = [
  { path: '', title: 'Page not found | Urban Bites', component: NotFoundComponent },
];

@NgModule({
  declarations: [NotFoundComponent],
  imports: [RouterModule.forChild(NOT_FOUND_ROUTES)],
})
export class NotFoundModule {}
