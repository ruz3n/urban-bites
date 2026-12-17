import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';

import { MenuData } from '../../../core/models/menu.models';
import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { SharedModule } from '../../../shared/shared.module';
import { MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { CategoryPageComponent } from './category-page.component';

// The other test restaurant also has a "Café A" category, with its own dish; "Lonely" has no dishes.
const MENU: MenuData = {
  categories: [
    ...MULTI_MENU_FIXTURE.categories,
    { id: 'oth-a', restaurantId: OTHER_RESTAURANT_ID, name: 'Café A', description: 'Other wording.', order: 3 },
    { id: 'oth-l', restaurantId: OTHER_RESTAURANT_ID, name: 'Lonely', description: 'Nothing here.', order: 4 },
  ],
  items: [
    ...MULTI_MENU_FIXTURE.items,
    { ...MULTI_MENU_FIXTURE.items[0], id: 'a1--oth', restaurantId: OTHER_RESTAURANT_ID, categoryId: 'oth-a' },
  ],
};
const RESTAURANTS = [...RESTAURANT_FIXTURE.restaurants].sort((a, b) => a.order - b.order);

describe('CategoryPageComponent', () => {
  async function render(categoryId: string, menu: Observable<MenuData> = of(MENU)): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [CategoryPageComponent],
      providers: [
        { provide: MenuService, useValue: { getAllMenus: () => menu } },
        { provide: RestaurantService, useValue: { getRestaurants: () => of(RESTAURANTS) } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ categoryId })) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(CategoryPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim();

  it('shows the category once, with each restaurant’s own matching dishes under its heading', async () => {
    const el = await render('cafe-a');
    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(text(el.querySelector('h1'))).toBe('Café A');
    // The two restaurants describe it differently, so no description is shown.
    expect(el.querySelector('.category__lead')).toBeNull();
    expect(text(el.querySelector('.category__summary'))).toBe('3 dishes from 2 restaurants');

    const groups = Array.from(el.querySelectorAll('.category__group'));
    expect(groups.map((g) => text(g.querySelector('h2')))).toEqual(['Default Test Restaurant', 'Other Test Restaurant']);
    expect(groups.map((g) => Array.from(g.querySelectorAll('a.food-card__link')).map((a) => a.getAttribute('href')))).toEqual([
      [`/restaurants/${RESTAURANTS[0].id}/menu/a1`, `/restaurants/${RESTAURANTS[0].id}/menu/a2`],
      [`/restaurants/${OTHER_RESTAURANT_ID}/menu/a1--oth`],
    ]);
    expect(groups.map((g) => g.querySelector('h2 a')?.getAttribute('href'))).toEqual(RESTAURANTS.map((r) => `/restaurants/${r.id}`));
  });

  it('shows the description when every restaurant agrees, and leaves out restaurants without matching dishes', async () => {
    const el = await render('other-x');
    expect(text(el.querySelector('h1'))).toBe('Other X');
    expect(text(el.querySelector('.category__lead'))).toBe('First.');
    expect(Array.from(el.querySelectorAll('.category__group h2')).map(text)).toEqual(['Other Test Restaurant']);
  });

  it('adds the dish from the restaurant it is listed under', async () => {
    const el = await render('cafe-a');
    el.querySelector<HTMLButtonElement>('button[aria-label="Add Alpha Dumpling from Other Test Restaurant to cart"]')!.click();
    const cart = TestBed.inject(CartService);
    expect(cart.quantityOf('a1--oth')).toBe(1);
    expect(cart.quantityOf('a1')).toBe(0);
    expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
  });

  it('shows an empty state for a category no restaurant has dishes in', async () => {
    const el = await render('lonely');
    expect(text(el.querySelector('h1'))).toBe('Lonely');
    expect(text(el.querySelector('.category__summary'))).toContain('No restaurant has dishes in this category right now.');
    expect(el.querySelectorAll('app-food-card').length).toBe(0);
  });

  it('shows "Category not found" for an unknown category', async () => {
    const el = await render('nope');
    expect(text(el.querySelector('h1'))).toBe('Category not found');
    expect(el.querySelectorAll('app-food-card').length).toBe(0);
  });

  it('shows an error with a retry when the menus cannot load', async () => {
    const el = await render('cafe-a', throwError(() => new Error('offline')));
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("couldn't be loaded");
    expect(el.querySelector('[role="alert"] button')?.textContent?.trim()).toBe('Try again');
  });
});
