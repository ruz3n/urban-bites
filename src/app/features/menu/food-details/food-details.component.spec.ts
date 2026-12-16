import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { CART_STORAGE } from '../../../core/services/cart-storage';
import { CartService } from '../../../core/services/cart.service';
import { MenuService, restaurantMenu } from '../../../core/services/menu.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { DEFAULT_RESTAURANT_ID as R } from '../../../core/config/restaurants';
import { SharedModule } from '../../../shared/shared.module';
import { MENU_FIXTURE, MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID, RESTAURANT_FIXTURE } from '../../../testing/menu-fixture';
import { FoodDetailsComponent } from './food-details.component';

describe('FoodDetailsComponent', () => {
  let fixture: ComponentFixture<FoodDetailsComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let fail = false;

  const service = {
    lastMenuQuery: { [R]: { category: 'cat-a', q: 'alpha' } },
    getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MULTI_MENU_FIXTURE),
    getRestaurantItem: (restaurantId: string, id: string) => {
      if (fail) {
        return throwError(() => new Error('offline'));
      }
      const menu = restaurantMenu(MULTI_MENU_FIXTURE, restaurantId);
      const item = menu.items.find((i) => i.id === id);
      return of(item ? { item, category: menu.categories.find((c) => c.id === item.categoryId) ?? null } : null);
    },
  };

  beforeEach(async () => {
    fail = false;
    params$ = new BehaviorSubject(convertToParamMap({ restaurantId: R, itemId: 'a1' }));
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [FoodDetailsComponent],
      providers: [
        { provide: MenuService, useValue: service },
        {
          provide: RestaurantService,
          useValue: { getRestaurant: (id: string) => of(RESTAURANT_FIXTURE.restaurants.find((r) => r.id === id) ?? null) },
        },
        { provide: ActivatedRoute, useValue: { paramMap: params$ } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(FoodDetailsComponent);
  });

  const el = () => fixture.nativeElement as HTMLElement;

  it('shows the dish with its approved details only', () => {
    fixture.detectChanges();
    expect(el().querySelector('h1')?.textContent).toContain('Alpha Dumpling');
    expect(el().textContent).toContain('Steamed test item.');
    expect(el().querySelector('.details__price')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('NPR 100');
    expect(el().textContent).toContain('Vegetarian');
    expect(el().textContent).toContain('Featured');
    expect(el().querySelector('img')?.getAttribute('srcset')).toContain('a1-800.webp 800w');
  });

  it('has a back link to the same restaurant’s menu that restores its last filters', () => {
    fixture.detectChanges();
    const back = el().querySelector<HTMLAnchorElement>('.details__back');
    expect(back?.getAttribute('href')).toBe(`/restaurants/${R}/menu?category=cat-a&q=alpha`);
    expect(back?.textContent).toContain('Back to Default Test Restaurant menu');
    const category = el().querySelector<HTMLAnchorElement>('.details__category');
    expect(category?.getAttribute('href')).toBe(`/restaurants/${R}/menu?category=cat-a`);
  });

  it('shows a not-found message for an unknown dish, linking to the restaurant’s menu', () => {
    params$.next(convertToParamMap({ restaurantId: R, itemId: 'missing' }));
    fixture.detectChanges();
    expect(el().querySelector('h1')?.textContent).toContain('Dish not found');
    expect(el().querySelector('.details__missing a')?.getAttribute('href')).toBe(`/restaurants/${R}/menu`);
  });

  it('never shows another restaurant’s dish', () => {
    params$.next(convertToParamMap({ restaurantId: R, itemId: 'o1' }));
    fixture.detectChanges();
    expect(el().querySelector('h1')?.textContent).toContain('Dish not found');
    expect(el().textContent).not.toContain('Omega Dumpling');

    params$.next(convertToParamMap({ restaurantId: OTHER_RESTAURANT_ID, itemId: 'o1' }));
    fixture.detectChanges();
    expect(el().querySelector('h1')?.textContent).toContain('Omega Dumpling');
    expect(el().querySelector('.details__back')?.getAttribute('href')).toBe(`/restaurants/${OTHER_RESTAURANT_ID}/menu`);
  });

  it('shows an error with a retry button when loading fails', () => {
    fail = true;
    fixture.detectChanges();
    expect(el().querySelector('[role=alert]')?.textContent).toContain("couldn't be loaded");
    fail = false;
    (el().querySelector('[role=alert] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el().querySelector('h1')?.textContent).toContain('Alpha Dumpling');
  });

  describe('adding to the cart', () => {
    const addButton = () =>
      Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === 'Add to cart')!;
    const increase = () => el().querySelector<HTMLButtonElement>('button[aria-label="Increase quantity of Alpha Dumpling"]')!;

    it('adds the chosen quantity and shows how many are in the cart', () => {
      fixture.detectChanges();
      increase().click();
      fixture.detectChanges();
      increase().click();
      fixture.detectChanges();
      addButton().click();
      fixture.detectChanges();
      expect(TestBed.inject(CartService).quantityOf('a1')).toBe(3);
      expect(el().querySelector('.details__in-cart')?.textContent).toContain('In your cart: 3');
      expect(el().querySelector('.qty__value')?.textContent).toContain('1');
    });

    it('never goes past 20 and explains the limit', () => {
      const cart = TestBed.inject(CartService);
      cart.add(MENU_FIXTURE.items[0], 19);
      fixture.detectChanges();
      expect(increase().getAttribute('aria-disabled')).toBe('true');
      addButton().click();
      fixture.detectChanges();
      expect(cart.quantityOf('a1')).toBe(20);
      expect(addButton().getAttribute('aria-disabled')).toBe('true');
      expect(el().querySelector('.details__limit')?.textContent).toContain('maximum of 20');
      addButton().click();
      expect(cart.quantityOf('a1')).toBe(20);
    });
  });
});
