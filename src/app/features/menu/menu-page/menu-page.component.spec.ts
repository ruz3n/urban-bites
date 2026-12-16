import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject, of } from 'rxjs';

import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { SharedModule } from '../../../shared/shared.module';
import { MENU_FIXTURE_SORTED as MENU_FIXTURE } from '../../../testing/menu-fixture';
import { MenuPageComponent, buildView } from './menu-page.component';

describe('buildView', () => {
  it('groups all items by category order with a count message', () => {
    const view = buildView(MENU_FIXTURE, null, '');
    expect(view.sections.map((s) => s.category.id)).toEqual(['cat-a', 'cat-b']);
    expect(view.status).toBe('Showing 3 dishes');
    expect(view.activeId).toBe('all');
    expect(view.navCategories.map((c) => c.count)).toEqual([3, 2, 1]);
  });

  it('filters by category and query and describes the result', () => {
    const view = buildView(MENU_FIXTURE, 'cat-a', 'curry');
    expect(view.sections[0].items.map((i) => i.id)).toEqual(['a2']);
    expect(view.status).toBe('1 dish found for “curry” in Café A');
  });

  it('reports no results and ignores an unknown category', () => {
    expect(buildView(MENU_FIXTURE, null, 'pizza').status).toBe('No dishes found for “pizza”');
    expect(buildView(MENU_FIXTURE, 'bogus', '').activeId).toBe('all');
  });
});

describe('MenuPageComponent', () => {
  let fixture: ComponentFixture<MenuPageComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let router: Router;

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [MenuPageComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), lastMenuQuery: {} } },
        { provide: ActivatedRoute, useValue: { queryParamMap: params$ } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(MenuPageComponent);
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;

  it('renders a labelled search box, the category filter and every dish', () => {
    const input = el().querySelector<HTMLInputElement>('input[type=search]');
    expect(el().querySelector('label[for=menu-search]')?.textContent).toContain('Search the menu');
    expect(input?.id).toBe('menu-search');
    expect(el().querySelectorAll('app-food-card').length).toBe(3);
    expect(el().querySelector('[role=status]')?.textContent).toContain('Showing 3 dishes');
  });

  it('debounces typing into a q query param that replaces history', fakeAsync(() => {
    const input = el().querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = 'curry ';
    input.dispatchEvent(new Event('input'));
    tick(100);
    expect(router.navigate).not.toHaveBeenCalled();
    tick(200);
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: { q: 'curry' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }));
  }));

  it('filters from the URL and shows an empty state with recovery actions', () => {
    params$.next(convertToParamMap({ q: 'pizza', category: 'cat-b' }));
    fixture.detectChanges();
    expect(el().querySelectorAll('app-food-card').length).toBe(0);
    expect(el().textContent).toContain('No dishes found for “pizza” in Cat B');
    const buttons = Array.from(el().querySelectorAll('.menu-page__empty button')).map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['Clear search', 'Show all categories']);
  });

  it('selecting a category updates the category param', () => {
    (fixture.componentInstance).selectCategory('cat-b');
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { category: 'cat-b' } }));
    fixture.componentInstance.selectCategory('all');
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { category: null } }));
  });

  it('links each card to its details page', () => {
    const link = el().querySelector<HTMLAnchorElement>('app-food-card a.food-card__link');
    expect(link?.getAttribute('href')).toBe('/menu/a1');
  });

  it('adds a dish from its card with a labelled button, and alt text from the menu', () => {
    const button = el().querySelector<HTMLButtonElement>('button[aria-label="Add Alpha Curry to cart"]')!;
    expect(button.textContent?.trim()).toBe('Add');
    button.click();
    button.click();
    expect(TestBed.inject(CartService).quantityOf('a2')).toBe(2);
    expect(el().querySelector('img[alt="Alt a2"]')).toBeTruthy();
  });
});
