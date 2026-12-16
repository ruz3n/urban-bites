import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-not-found',
  template: `
    <div class="ub-container ub-section">
      <h1 class="ub-h1">Page not found</h1>
      <p class="ub-body-lg">The page you're looking for doesn't exist or has moved.</p>
      <p class="not-found__actions">
        <a class="ub-btn ub-btn--primary" routerLink="/menu">Browse the menu</a>
        <a class="ub-btn ub-btn--secondary" routerLink="/">Go to home</a>
      </p>
    </div>
  `,
  styles: ['.not-found__actions { display: flex; flex-wrap: wrap; gap: var(--ub-space-3); }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundComponent {}
