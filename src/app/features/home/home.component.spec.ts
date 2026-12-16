import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { CART_STORAGE } from '../../core/services/cart-storage';
import { CartService } from '../../core/services/cart.service';
import { MenuService } from '../../core/services/menu.service';
import { SharedModule } from '../../shared/shared.module';
import { MENU_FIXTURE_SORTED as MENU_FIXTURE } from '../../testing/menu-fixture';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  it('shows the hero, then category browsing, combos and featured dishes in that order', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(el.querySelector('.hero img')?.getAttribute('src')).toBe('assets/images/menu/hero-400.webp');
    expect(el.querySelector('.hero img')?.getAttribute('loading')).toBeNull();
    expect(Array.from(el.querySelectorAll('h2')).map((h) => h.textContent?.trim())).toEqual([
      'Browse by category',
      'Combos & deals',
      'Featured dishes',
    ]);
    expect(el.textContent).not.toContain('Explore the menu');
    expect(el.querySelectorAll('app-food-card').length).toBe(1);
  });

  it('links each category, pictured by its featured or first dish, to the filtered menu', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.home__cat-link'),
    );

    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/menu?category=cat-a', '/menu?category=cat-b']);
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Café A', 'Cat B']);
    // Cat A's featured dish is a1; Cat B has no featured dish, so its first dish b1 is used.
    expect(links.map((a) => a.querySelector('img')?.getAttribute('src'))).toEqual([
      'assets/images/menu/a1-400.webp',
      'assets/images/menu/b1-400.webp',
    ]);
    // The image is decorative: the category name is the link's accessible name.
    expect(links.every((a) => a.querySelector('img')?.getAttribute('alt') === '')).toBeTrue();
  });

  it('leaves out categories with no dishes', async () => {
    const menu = {
      ...MENU_FIXTURE,
      categories: [...MENU_FIXTURE.categories, { id: 'cat-c', restaurantId: MENU_FIXTURE.categories[0].restaurantId, name: 'Empty', description: 'None.', order: 3 }],
    };
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(menu), getAllMenus: () => of(menu) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.home__cat-link').length).toBe(2);
  });

  it('shows an honest empty state for combos, with no products, prices or cart actions', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const combos = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.home__combos')!;

    expect(combos.textContent).toContain('No combos or deals are available right now.');
    expect(combos.textContent).not.toMatch(/NPR|Rs/);
    expect(combos.querySelectorAll('button, app-food-card').length).toBe(0);
    expect(combos.querySelector('a')?.getAttribute('href')).toBe('/menu');
  });

  it('adds a featured dish to the cart from its card', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Add Alpha Dumpling to cart"]',
    )!;
    button.click();
    expect(TestBed.inject(CartService).quantityOf('a1')).toBe(1);
  });
});
