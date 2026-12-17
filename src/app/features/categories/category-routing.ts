import { inject } from '@angular/core';
import { CanMatchFn, ResolveFn } from '@angular/router';
import { catchError, map, of, take } from 'rxjs';

import { CategoryService } from '../../core/services/category.service';

/**
 * Only matches known categories, so an unknown id falls through to the app's
 * "Page not found" route (with the URL unchanged). If the data can't load, the
 * page matches and shows its own error and retry instead.
 */
export const knownCategory: CanMatchFn = (_route, segments) =>
  inject(CategoryService)
    .getCategories()
    .pipe(
      take(1),
      map((categories) => categories.some((c) => c.id === segments[0]?.path)),
      catchError(() => of(true)),
    );

/** Page title from the category's name, e.g. "Desserts | Urban Bites". */
export const categoryTitle: ResolveFn<string> = (route) =>
  inject(CategoryService)
    .getCategories()
    .pipe(
      take(1),
      map((categories) => categories.find((c) => c.id === route.paramMap.get('categoryId'))),
      map((category) => (category ? `${category.name} | Urban Bites` : 'Categories | Urban Bites')),
      catchError(() => of('Categories | Urban Bites')),
    );
