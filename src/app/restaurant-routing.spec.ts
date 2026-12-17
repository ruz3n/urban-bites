import { HttpClientModule } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { RouterTestingHarness, RouterTestingModule } from '@angular/router/testing';

import { APP_ROUTES } from './app-routing.module';
import { DEFAULT_RESTAURANT_ID } from './core/config/restaurants';
import { MenuData } from './core/models/menu.models';
import { OfferData } from './core/models/offer.models';
import { RestaurantData } from './core/models/restaurant.models';
import { Location } from '@angular/common';
import { CART_STORAGE } from './core/services/cart-storage';
import { CartService } from './core/services/cart.service';
import { RestaurantSwitchService } from './core/services/restaurant-switch.service';
import { restaurantMenu } from './core/services/menu.service';
import { filterMenuItems } from './core/utils/menu-search';
import { platformCategories } from './core/utils/platform-categories';

/** Navigates the real app routes against the real menu.json and restaurants.json. */
describe('restaurant routing (real routes and data)', () => {
  let all: MenuData;
  let data: RestaurantData;
  let harness: RouterTestingHarness;
  let router: Router;

  beforeAll(async () => {
    all = await (await fetch('/assets/data/menu.json')).json();
    data = await (await fetch('/assets/data/restaurants.json')).json();
  });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule.withRoutes(APP_ROUTES), HttpClientModule],
      providers: [{ provide: CART_STORAGE, useValue: null }],
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  // The element around the routed page, so selectors can match the page component itself.
  const page = () => (harness.routeNativeElement?.parentElement ?? document.createElement('div')) as HTMLElement;
  const texts = (selector: string) =>
    Array.from(page().querySelectorAll(selector)).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
  const title = () => TestBed.inject(Title).getTitle();

  /** Waits for the page's data to load (real HTTP). */
  async function until(check: () => boolean, what: string): Promise<void> {
    for (let i = 0; i < 200; i++) {
      harness.detectChanges();
      if (check()) {
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    fail(`Timed out waiting for ${what}`);
  }

  async function open(url: string, ready: string): Promise<void> {
    await harness.navigateByUrl(url);
    await until(() => !!page().querySelector(ready), `${ready} on ${url}`);
  }

  const dishOf = (restaurantId: string) => all.items.find((item) => item.restaurantId === restaurantId)!;
  const other = () => data.restaurants.find((r) => r.id !== DEFAULT_RESTAURANT_ID)!;

  it('keeps the Urban Bites homepage on the original restaurant’s content, below the offers', async () => {
    await open('/', '.cats__name');
    expect(page().querySelector('h1')?.textContent).toBe('Urban Bites');
    expect(page().textContent).not.toContain('Nepali favourites and café classics');
    // Every offer opens the menu of a restaurant that really exists.
    const offers = Array.from(page().querySelectorAll('.promo__cta')).map((a) => a.getAttribute('href'));
    expect(offers).toEqual(['saathi-kitchen', 'ember-and-bun', 'chiya-chautari'].map((id) => `/restaurants/${id}/menu`));
    offers.forEach((href) => expect(data.restaurants.some((r) => href === `/restaurants/${r.id}/menu`)).toBeTrue());
    expect(title()).toBe('Urban Bites');
  });

  it('lists all five sample restaurants in the directory, each linking to its page', async () => {
    await open('/restaurants', 'app-food-card');
    expect(title()).toBe('Restaurants | Urban Bites');
    expect(texts('app-food-card h3')).toEqual(data.restaurants.map((r) => r.name));
    expect(data.restaurants.length).toBe(5);
    const links = Array.from(page().querySelectorAll<HTMLAnchorElement>('a.food-card__link')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(data.restaurants.map((r) => `/restaurants/${r.id}`));
    expect(page().textContent).toContain('not real businesses');
  });

  it('opens the chosen restaurant’s page from the directory', async () => {
    const target = other();
    await open('/restaurants', 'app-food-card');
    page().querySelector<HTMLAnchorElement>(`a.food-card__link[href="/restaurants/${target.id}"]`)!.click();
    await until(() => page().querySelector('h1')?.textContent?.includes(target.name) ?? false, 'restaurant page');
    expect(router.url).toBe(`/restaurants/${target.id}`);
    expect(title()).toBe(`${target.name} | Urban Bites`);
  });

  it('shows only each restaurant’s own categories, featured dishes and offers on its page', async () => {
    const offers = ((await (await fetch('/assets/data/offers.json')).json()) as OfferData).offers.filter((o) => o.active);
    for (const restaurant of data.restaurants) {
      const own = restaurantMenu(all, restaurant.id);
      await open(`/restaurants/${restaurant.id}`, '.home__cat-name');
      expect(page().querySelector('h1')?.textContent).withContext(restaurant.id).toContain(restaurant.name);
      expect(page().querySelector('.hero__image')?.getAttribute('alt')).toBe(restaurant.imageAlt);
      expect(texts('.home__cat-name')).withContext(restaurant.id).toEqual(own.categories.map((c) => c.name));
      expect(texts('.home__featured app-food-card h3'))
        .withContext(restaurant.id)
        .toEqual(own.items.filter((i) => i.featured).map((i) => i.name));
      await until(() => !page().querySelector('app-restaurant-offers [role=status]'), `offers on ${restaurant.id}`);
      const ownOffers = offers.filter((o) => o.restaurantId === restaurant.id).map((o) => o.id);
      expect(Array.from(page().querySelectorAll<HTMLElement>('app-restaurant-offers [data-offer]')).map((li) => li.dataset['offer']!).sort())
        .withContext(restaurant.id)
        .toEqual([...ownOffers].sort());
      if (!ownOffers.length) {
        expect(page().querySelector('app-restaurant-offers')?.textContent).toContain('No combos or deals are available right now.');
      }
      const links = Array.from(page().querySelectorAll('.home__cat-link, .home__featured a.food-card__link'));
      expect(links.every((a) => a.getAttribute('href')?.startsWith(`/restaurants/${restaurant.id}/menu`)))
        .withContext(restaurant.id)
        .toBeTrue();
    }
  });

  it('shows only each restaurant’s own dishes on its menu, with links that keep the restaurant', async () => {
    for (const restaurant of data.restaurants) {
      const own = restaurantMenu(all, restaurant.id);
      await open(`/restaurants/${restaurant.id}/menu`, 'app-food-card');
      expect(texts('app-food-card h3').sort()).withContext(restaurant.id).toEqual(own.items.map((i) => i.name).sort());
      const hrefs = Array.from(page().querySelectorAll('a.food-card__link')).map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(own.categories.flatMap((c) =>
        own.items.filter((i) => i.categoryId === c.id).map((i) => `/restaurants/${restaurant.id}/menu/${i.id}`)));
      expect(title()).toBe(`${restaurant.name} menu | Urban Bites`);
    }
  });

  it('opens a dish only under its own restaurant', async () => {
    const dish = dishOf(other().id);
    await open(`/restaurants/${dish.restaurantId}/menu/${dish.id}`, '.details__body');
    expect(page().querySelector('h1')?.textContent).toContain(dish.name);
    expect(title()).toBe(`${dish.name} | Urban Bites`);

    await open(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu/${dish.id}`, '.details__missing');
    expect(page().querySelector('h1')?.textContent).toContain('Dish not found');
    expect(page().textContent).not.toContain(dish.description);
    expect(title()).toBe('Dish not found | Urban Bites');
  });

  describe('the shared catalogue', () => {
    // Saathi Kitchen's Chicken Steam Momo; Chiya Chautari has a copy, Momo Mandala does not.
    const source = () => all.items.find((i) => i.id === 'chicken-steam-momo')!;

    it('shows each restaurant’s full menu on two restaurants, each with its own links', async () => {
      for (const [id, count] of [['momo-mandala', 36], ['chiya-chautari', 31]] as const) {
        await open(`/restaurants/${id}/menu`, 'app-food-card');
        expect(page().querySelectorAll('app-food-card').length).withContext(id).toBe(count);
        const hrefs = Array.from(page().querySelectorAll('a.food-card__link')).map((a) => a.getAttribute('href')!);
        expect(new Set(hrefs).size).toBe(count);
        expect(hrefs.every((h) => h.startsWith(`/restaurants/${id}/menu/`))).withContext(id).toBeTrue();
      }
    });

    it('filters by a restaurant’s own copy of a category, and searches only that restaurant', async () => {
      const own = restaurantMenu(all, 'ember-and-bun');
      await open('/restaurants/ember-and-bun/menu?category=desserts--eb', 'app-food-card');
      expect(texts('app-food-card h3')).toEqual(['Juju Dhau', 'Gulab Jamun', 'Kheer', 'Gajar Halwa']);
      expect(Array.from(page().querySelectorAll('a.food-card__link')).every((a) => a.getAttribute('href')!.endsWith('--eb'))).toBeTrue();

      await open('/restaurants/ember-and-bun/menu?q=chicken', 'app-food-card');
      const expected = filterMenuItems(own.items, own.categories, 'chicken', null);
      expect(expected.length).toBeGreaterThan(4);
      expect(page().querySelectorAll('app-food-card').length).toBe(expected.length);
      expect(Array.from(page().querySelectorAll('a.food-card__link')).every((a) => a.getAttribute('href')!.startsWith('/restaurants/ember-and-bun/')))
        .toBeTrue();
    });

    it('opens each restaurant’s own record of the same dish, and no other restaurant’s', async () => {
      await open('/restaurants/chiya-chautari/menu/chicken-steam-momo--cc', '.details__body');
      expect(page().querySelector('h1')?.textContent).toContain(source().name);
      expect(page().textContent).toContain(source().description);

      for (const url of [
        '/restaurants/saathi-kitchen/menu/chicken-steam-momo--cc',
        '/restaurants/chiya-chautari/menu/chicken-steam-momo',
        '/restaurants/momo-mandala/menu/chicken-steam-momo--mm',
        '/restaurants/momo-mandala/menu/chicken-steam-momo--cc',
      ]) {
        await open(url, '.details__missing');
        expect(page().querySelector('h1')?.textContent).withContext(url).toContain('Dish not found');
      }
    });

    it('adds a copied dish to the cart under the restaurant it was added from', async () => {
      const cart = TestBed.inject(CartService);
      await open('/restaurants/chiya-chautari/menu', 'app-food-card');
      const card = page().querySelector('a.food-card__link[href="/restaurants/chiya-chautari/menu/chicken-steam-momo--cc"]')!
        .closest('app-food-card')!;
      card.querySelector<HTMLButtonElement>('button[aria-label="Add Chicken Steam Momo to cart"]')!.click();
      let restaurantId: string | null = null;
      cart.restaurantId$.subscribe((id) => (restaurantId = id)).unsubscribe();
      expect(restaurantId as string | null).toBe('chiya-chautari');
      expect(cart.lineCount).toBe(1);
    });

    it('still sends the old /menu/:itemId links of original dishes to their own restaurant', async () => {
      await open('/menu/chicken-steam-momo', '.details__body');
      expect(router.url).toBe(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu/chicken-steam-momo`);
      await open('/menu/cc-sweet-lassi', '.details__body');
      expect(router.url).toBe('/restaurants/chiya-chautari/menu/cc-sweet-lassi');
    });
  });

  describe('platform-wide categories', () => {
    const restaurants = () => [...data.restaurants].sort((a, b) => a.order - b.order);
    /** Each restaurant's dishes in categories with this name, in directory then menu order. */
    const expected = (name: string) =>
      restaurants()
        .map((r) => {
          const own = restaurantMenu(all, r.id);
          const ids = own.categories.filter((c) => c.name === name).map((c) => c.id);
          return [r.name, own.items.filter((i) => ids.includes(i.categoryId)).map((i) => `/restaurants/${r.id}/menu/${i.id}`)] as const;
        })
        .filter(([, hrefs]) => hrefs.length > 0);
    const groups = () =>
      Array.from(page().querySelectorAll('.category__group')).map(
        (g) => [g.querySelector('h2')?.textContent?.trim(), Array.from(g.querySelectorAll('a.food-card__link')).map((a) => a.getAttribute('href'))] as const,
      );

    it('lists every category on the homepage once, from the real data, linking to its page', async () => {
      await open('/', '.cats__name');
      const names = texts('.cats__name');
      expect(names).toEqual(platformCategories(all, restaurants()).map((c) => c.name));
      expect(new Set(names).size).toBe(names.length);
      expect(new Set(all.categories.map((c) => c.name)).size).toBe(names.length);
      const hrefs = Array.from(page().querySelectorAll('.cats__link')).map((a) => a.getAttribute('href')!);
      expect(hrefs.every((h) => h.startsWith('/categories/'))).toBeTrue();
    });

    it('opens a category from the homepage, with every restaurant’s matching dishes under it', async () => {
      await open('/', '.cats__name');
      page().querySelector<HTMLAnchorElement>('.cats__link[href="/categories/momo"]')!.click();
      await until(() => !!page().querySelector('.category__group'), 'category page');
      expect(router.url).toBe('/categories/momo');
      expect(title()).toBe('Momo | Urban Bites');
      expect(page().querySelector('h1')?.textContent?.trim()).toBe('Momo');
      // Saathi Kitchen's and Momo Mandala's own "Momo" categories are one platform category.
      expect(groups()).toEqual(expected('Momo') as never);
      expect(groups().map(([name]) => name)).toEqual(['Saathi Kitchen', 'Momo Mandala', 'Chiya Chautari']);
    });

    // Each test starts a fresh app, so a first navigation is the same as typing the URL or reloading.
    it('opens directly on a fresh load (as on a reload)', async () => {
      await open('/categories/burgers-wraps', '.category__group');
      expect(title()).toBe('Burgers & Wraps | Urban Bites');
      expect(groups()).toEqual(expected('Burgers & Wraps') as never);
      expect(groups().map(([name]) => name)).toEqual(['Saathi Kitchen', 'Ember & Bun']);
    });

    it('works with back and forward', async () => {
      const location = TestBed.inject(Location);
      router.setUpLocationChangeListener();
      await open('/categories/desserts', '.category__group');
      await open('/categories/curries', '.category__group');
      location.back();
      await until(() => page().querySelector('h1')?.textContent?.trim() === 'Desserts', 'back to desserts');
      expect(router.url).toBe('/categories/desserts');
      location.forward();
      await until(() => page().querySelector('h1')?.textContent?.trim() === 'Curries', 'forward to curries');
      expect(groups()).toEqual(expected('Curries') as never);
    });

    it('opens a dish from the category page under its own restaurant', async () => {
      await open('/categories/burgers-wraps', '.category__group');
      const link = page().querySelector<HTMLAnchorElement>('a.food-card__link[href="/restaurants/ember-and-bun/menu/urban-chicken-burger--eb"]')!;
      link.click();
      await until(() => !!page().querySelector('.details__body'), 'dish page');
      expect(router.url).toBe('/restaurants/ember-and-bun/menu/urban-chicken-burger--eb');
      expect(page().querySelector('h1')?.textContent).toContain('Urban Chicken Burger');
    });

    it('shows the existing "Page not found" page for unknown categories, keeping the URL', async () => {
      for (const url of ['/categories/no-such-category', '/categories']) {
        await open(url, 'app-not-found');
        expect(page().querySelector('h1')?.textContent).withContext(url).toContain('Page not found');
        expect(router.url).toBe(url);
      }
    });
  });

  it('shows the existing "Page not found" page for unknown restaurants', async () => {
    for (const url of ['/restaurants/no-such-place', '/restaurants/no-such-place/menu', '/restaurants/no-such-place/menu/kheer']) {
      await open(url, 'app-not-found');
      expect(page().querySelector('h1')?.textContent).withContext(url).toContain('Page not found');
      expect(router.url).toBe(url);
    }
  });

  it('redirects old /menu links to the original restaurant’s menu, keeping filters', async () => {
    await open('/menu', 'app-food-card');
    expect(router.url).toBe(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu`);
    const category = restaurantMenu(all, DEFAULT_RESTAURANT_ID).categories[0].id;
    await open(`/menu?category=${category}&q=chicken`, '.menu-page__status');
    expect(router.url).toBe(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu?category=${category}&q=chicken`);
  });

  it('redirects old /menu/:itemId links to the dish under its own restaurant', async () => {
    const dish = dishOf(other().id);
    await open(`/menu/${dish.id}`, '.details__body');
    expect(router.url).toBe(`/restaurants/${dish.restaurantId}/menu/${dish.id}`);

    const original = dishOf(DEFAULT_RESTAURANT_ID);
    await open(`/menu/${original.id}`, '.details__body');
    expect(router.url).toBe(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu/${original.id}`);

    await open('/menu/no-such-dish', '.details__missing');
    expect(router.url).toBe(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu/no-such-dish`);
  });

  it('leaves the cart, checkout and order routes unchanged', async () => {
    await open('/cart', 'app-cart-page');
    expect(router.url).toBe('/cart');
    await open('/checkout', 'app-checkout-page');
    expect(router.url).toBe('/checkout');
    await open('/order/UB-NOPE', 'app-order-confirmation');
    expect(router.url).toBe('/order/UB-NOPE');
  });

  describe('switching restaurants with a cart', () => {
    let confirm: jasmine.Spy;
    let cart: CartService;
    let answer: boolean;

    beforeEach(() => {
      answer = false;
      confirm = spyOn(TestBed.inject(RestaurantSwitchService), 'confirm').and.callFake(() => Promise.resolve(answer));
      cart = TestBed.inject(CartService);
    });

    const original = () => dishOf(DEFAULT_RESTAURANT_ID);
    const momo = () => data.restaurants.find((r) => r.id === 'momo-mandala')!;
    /** Starts on the original restaurant's menu with one of its dishes in the cart. */
    async function withOriginalCart(): Promise<void> {
      await open(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu`, 'app-food-card');
      cart.add(original(), 2);
      await open('/restaurants', 'app-food-card');
    }

    it('switches straight away when the cart is empty', async () => {
      await open(`/restaurants/${momo().id}`, '.hero__title');
      expect(confirm).not.toHaveBeenCalled();
      expect(router.url).toBe(`/restaurants/${momo().id}`);
    });

    it('does not ask when entering the cart’s own restaurant', async () => {
      await withOriginalCart();
      await open(`/restaurants/${DEFAULT_RESTAURANT_ID}`, '.hero__title');
      await open(`/restaurants/${DEFAULT_RESTAURANT_ID}/menu/${original().id}`, '.details__body');
      expect(confirm).not.toHaveBeenCalled();
      expect(cart.quantityOf(original().id)).toBe(2);
    });

    it('asks before entering another restaurant; Cancel keeps the cart, restaurant and page', async () => {
      await withOriginalCart();
      page().querySelector<HTMLAnchorElement>(`a.food-card__link[href="/restaurants/${momo().id}"]`)!.click();
      await until(() => confirm.calls.count() === 1, 'the confirmation');
      await new Promise((resolve) => setTimeout(resolve, 50));
      harness.detectChanges();
      expect(confirm).toHaveBeenCalledWith(DEFAULT_RESTAURANT_ID, momo().id);
      expect(router.url).toBe('/restaurants');
      expect(page().querySelector('h1')?.textContent).toContain('Restaurants');
      expect(cart.restaurantId).toBe(DEFAULT_RESTAURANT_ID);
      expect(cart.quantityOf(original().id)).toBe(2);
    });

    it('Switch restaurant clears the old cart, selects the new restaurant and opens it', async () => {
      await withOriginalCart();
      answer = true;
      await open(`/restaurants/${momo().id}`, '.hero__title');
      expect(confirm).toHaveBeenCalledOnceWith(DEFAULT_RESTAURANT_ID, momo().id);
      expect(router.url).toBe(`/restaurants/${momo().id}`);
      expect(page().querySelector('h1')?.textContent).toContain(momo().name);
      expect(cart.hasItems).toBeFalse();
      expect(cart.restaurantId).toBe(momo().id);
      expect(cart.add(dishOf(momo().id)).added).toBe(1);
    });

    it('applies to typed URLs and menu/dish links too (no bypass)', async () => {
      await withOriginalCart();
      for (const url of [`/restaurants/${momo().id}/menu`, `/restaurants/${momo().id}/menu/${dishOf(momo().id).id}`, `/menu/${dishOf(momo().id).id}`]) {
        await harness.navigateByUrl(url).catch(() => null);
        expect(router.url).withContext(url).toBe('/restaurants');
      }
      expect(confirm).toHaveBeenCalledTimes(3);
      expect(cart.quantityOf(original().id)).toBe(2);
    });

    it('on a first page load, Cancel opens the cart’s restaurant instead of the requested one', async () => {
      cart.add(original());
      expect(router.navigated).toBeFalse();
      await harness.navigateByUrl(`/restaurants/${momo().id}`);
      await until(() => router.url === `/restaurants/${DEFAULT_RESTAURANT_ID}`, 'redirect to the cart restaurant');
      expect(cart.restaurantId).toBe(DEFAULT_RESTAURANT_ID);
    });

    it('keeps cart and page consistent through back and forward', async () => {
      const location = TestBed.inject(Location);
      router.setUpLocationChangeListener(); // done at app start outside tests
      await withOriginalCart();
      answer = true;
      await open(`/restaurants/${momo().id}`, '.hero__title');
      cart.add(dishOf(momo().id));

      location.back(); // to /restaurants
      await until(() => router.url === '/restaurants', 'back to the directory');
      answer = false;
      location.back(); // to the original restaurant's menu: asks, and Cancel stays put
      await until(() => confirm.calls.count() === 2, 'the second confirmation');
      await new Promise((resolve) => setTimeout(resolve, 50));
      harness.detectChanges();
      expect(router.url).toBe('/restaurants');
      expect(cart.restaurantId).toBe(momo().id);
      expect(cart.quantityOf(dishOf(momo().id).id)).toBe(1);
    });
  });
});
