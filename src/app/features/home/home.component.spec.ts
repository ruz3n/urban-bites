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
  it('shows the hero, featured dishes and category tiles linking to the filtered menu', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(el.querySelector('.hero img')?.getAttribute('src')).toBe('assets/images/menu/hero-400.webp');
    expect(el.querySelector('.hero img')?.getAttribute('loading')).toBeNull();
    expect(el.querySelectorAll('app-food-card').length).toBe(1);
    const tiles = Array.from(el.querySelectorAll<HTMLAnchorElement>('.home__tile'));
    expect(tiles.map((t) => t.getAttribute('href'))).toEqual(['/menu?category=cat-a', '/menu?category=cat-b']);
    expect(tiles[0].textContent).toContain('2 dishes');
  });

  it('adds a featured dish to the cart from its card', async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, SharedModule],
      declarations: [HomeComponent],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE) } },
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
