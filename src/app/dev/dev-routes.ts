import { Routes } from '@angular/router';

/**
 * Development-only routes.
 * In production builds this file is swapped for dev-routes.prod.ts
 * (see "fileReplacements" in angular.json), so nothing here ships.
 */
export const DEV_ROUTES: Routes = [
  {
    path: 'style-guide',
    title: 'Style guide | Urban Bites',
    loadChildren: () =>
      import('./style-guide/style-guide.module').then((m) => m.StyleGuideModule),
  },
];
