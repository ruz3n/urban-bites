import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { SharedModule } from '../../shared/shared.module';
import { StyleGuideComponent } from './style-guide.component';

/** Development-only preview of the design system. Never shipped in production. */
@NgModule({
  declarations: [StyleGuideComponent],
  imports: [
    CommonModule,
    FormsModule,
    SharedModule,
    RouterModule.forChild([{ path: '', component: StyleGuideComponent }]),
  ],
})
export class StyleGuideModule {}
