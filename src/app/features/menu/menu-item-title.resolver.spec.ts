import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, convertToParamMap } from '@angular/router';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';

import { MenuService } from '../../core/services/menu.service';
import { MENU_FIXTURE } from '../../testing/menu-fixture';
import { menuItemTitleResolver } from './menu-item-title.resolver';

describe('menuItemTitleResolver', () => {
  function resolve(id: string, getItem: MenuService['getItem']): Promise<string> {
    TestBed.configureTestingModule({ providers: [{ provide: MenuService, useValue: { getItem } }] });
    const route = { paramMap: convertToParamMap({ itemId: id }) } as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() =>
      firstValueFrom(menuItemTitleResolver(route, {} as RouterStateSnapshot) as Observable<string>),
    );
  }

  it('uses the dish name', async () => {
    const item = MENU_FIXTURE.items[0];
    expect(await resolve('a1', () => of({ item, category: null }))).toBe('Alpha Dumpling | Urban Bites');
  });

  it('falls back for unknown dishes and load errors', async () => {
    expect(await resolve('x', () => of(null))).toBe('Dish not found | Urban Bites');
    TestBed.resetTestingModule();
    expect(await resolve('x', () => throwError(() => new Error('offline')))).toBe('Menu | Urban Bites');
  });
});
