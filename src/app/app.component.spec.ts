import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { APP_ROUTES } from './app-routing.module';
import { AppComponent } from './app.component';
import { of } from 'rxjs';

import { CART_STORAGE } from './core/services/cart-storage';
import { MenuService } from './core/services/menu.service';
import { SharedModule } from './shared/shared.module';
import { MENU_FIXTURE, MULTI_MENU_FIXTURE, OTHER_RESTAURANT_ID } from './testing/menu-fixture';
import { CartService } from './core/services/cart.service';
import { RestaurantSwitchService } from './core/services/restaurant-switch.service';
import { DEFAULT_RESTAURANT_ID as R } from './core/config/restaurants';
import { OfferService } from './core/services/offer.service';
import { OFFER_SERVICE_STUB, offerById } from './testing/offer-fixture';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RouterTestingModule,
        HttpClientTestingModule,
        SharedModule
      ],
      declarations: [
        AppComponent
      ],
      providers: [
        { provide: MenuService, useValue: { getMenu: () => of(MENU_FIXTURE), getAllMenus: () => of(MENU_FIXTURE) } },
        { provide: CART_STORAGE, useValue: null },
        { provide: OfferService, useValue: OFFER_SERVICE_STUB },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have as title 'urban-bites'`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('urban-bites');
  });

  it('should render the header, main region and footer', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-header .site-header__brand')?.textContent).toContain('Urban');
    expect(compiled.querySelector('main#main-content')).toBeTruthy();
    expect(compiled.querySelector('app-footer')).toBeTruthy();
  });

  it('should only link to routes that exist', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.navLinks.map((link) => link.path)).toEqual(['/']);
    expect(app.orderAction).toBeNull();
    expect(app.cartRoute).toBeNull();
  });

  it('links Home to / and Restaurants to /restaurants, with "Order now" opening the directory', () => {
    TestBed.inject(Router).resetConfig(APP_ROUTES);
    const app = TestBed.createComponent(AppComponent).componentInstance;
    expect(app.navLinks.map((link) => [link.label, link.path])).toEqual([
      ['Home', '/'],
      ['Restaurants', '/restaurants'],
    ]);
    expect(app.orderAction).toEqual({ label: 'Order now', path: '/restaurants' });
    expect(app.cartRoute).toBe('/cart');
  });

  describe('adding a dish from another restaurant (e.g. on the Urban Bites homepage)', () => {
    const own = MENU_FIXTURE.items[0];
    const foreign = MULTI_MENU_FIXTURE.items.find((i) => i.restaurantId === OTHER_RESTAURANT_ID)!;
    const flush = () => new Promise((resolve) => setTimeout(resolve));

    it('asks first and keeps the cart when the customer cancels', async () => {
      TestBed.createComponent(AppComponent);
      const confirm = spyOn(TestBed.inject(RestaurantSwitchService), 'confirm').and.resolveTo(false);
      const cart = TestBed.inject(CartService);
      cart.add(own, 2);
      cart.add(foreign);
      await flush();
      expect(confirm).toHaveBeenCalledOnceWith(R, OTHER_RESTAURANT_ID);
      expect(cart.restaurantId).toBe(R);
      expect(cart.quantityOf(own.id)).toBe(2);
      expect(cart.quantityOf(foreign.id)).toBe(0);
    });

    it('clears the cart, switches and adds the dish when the customer confirms', async () => {
      TestBed.createComponent(AppComponent);
      spyOn(TestBed.inject(RestaurantSwitchService), 'confirm').and.resolveTo(true);
      const cart = TestBed.inject(CartService);
      cart.add(own, 2);
      cart.add(foreign, 3);
      await flush();
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(cart.quantityOf(own.id)).toBe(0);
      expect(cart.quantityOf(foreign.id)).toBe(3);
    });
  });
  describe("adding another restaurant's offer", () => {
    const own = MENU_FIXTURE.items[0];
    const flush = () => new Promise((resolve) => setTimeout(resolve));

    it('asks before switching for a combo, and keeps the cart when the customer cancels', async () => {
      const app = TestBed.createComponent(AppComponent);
      const confirm = spyOn(TestBed.inject(RestaurantSwitchService), 'confirm').and.resolveTo(false);
      const cart = TestBed.inject(CartService);
      cart.add(own, 2);
      cart.addOffer(offerById('r-combo'));
      cart.addOffer(offerById('o-combo'), 2);
      await flush();
      expect(confirm).toHaveBeenCalledOnceWith(R, OTHER_RESTAURANT_ID);
      expect(cart.restaurantId).toBe(R);
      expect(cart.quantityOf(own.id)).toBe(2);
      expect(cart.offerQuantityOf('r-combo')).toBe(1);
      expect(cart.offerQuantityOf('o-combo')).toBe(0);
      expect(app.componentInstance.toastMessage).toBe('Added Test Combo to your cart.');
    });

    it('clears the cart, switches and adds the combo when the customer confirms', async () => {
      TestBed.createComponent(AppComponent);
      spyOn(TestBed.inject(RestaurantSwitchService), 'confirm').and.resolveTo(true);
      const cart = TestBed.inject(CartService);
      cart.add(own, 2);
      cart.addOffer(offerById('r-combo'));
      cart.addOffer(offerById('o-combo'), 2);
      await flush();
      expect(cart.restaurantId).toBe(OTHER_RESTAURANT_ID);
      expect(cart.quantityOf(own.id)).toBe(0);
      expect(cart.offerQuantityOf('r-combo')).toBe(0);
      expect(cart.offerQuantityOf('o-combo')).toBe(2);
    });

    it('refuses a single-use offer from another restaurant without asking or switching', async () => {
      const app = TestBed.createComponent(AppComponent);
      const confirm = spyOn(TestBed.inject(RestaurantSwitchService), 'confirm');
      const cart = TestBed.inject(CartService);
      cart.add(own);
      cart.addOffer(offerById('o-npr-one'));
      await flush();
      expect(confirm).not.toHaveBeenCalled();
      expect(cart.restaurantId).toBe(R);
      expect(cart.offerQuantityOf('o-npr-one')).toBe(0);
      expect(app.componentInstance.toastMessage).toBe(
        "Other NPR 1 wasn't added: your cart has another restaurant's items, and this offer only works with its own restaurant's orders.",
      );
    });
  });
});
