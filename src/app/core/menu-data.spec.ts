import { DEFAULT_RESTAURANT_ID } from './config/restaurants';
import { MenuData } from './models/menu.models';
import { RestaurantData } from './models/restaurant.models';
import { restaurantMenu } from './services/menu.service';

/** The original dishes, in file order; they belong to the default restaurant and must not change. */
const ORIGINAL_ITEM_IDS = [
  'chicken-steam-momo', 'veg-steam-momo', 'buff-jhol-momo', 'paneer-kothey-momo',
  'chicken-choila', 'aloo-sadeko', 'crispy-chilli-mushroom', 'pork-sekuwa',
  'chicken-thakali-set', 'veg-thakali-set', 'mutton-curry-rice', 'paneer-butter-masala',
  'urban-chicken-burger', 'spiced-paneer-burger', 'chicken-tikka-wrap', 'falafel-wrap',
  'juju-dhau', 'gulab-jamun', 'kheer', 'gajar-halwa',
  'masala-chiya', 'mango-lassi', 'fresh-lime-soda', 'iced-americano',
];

async function imageExists(name: string): Promise<boolean> {
  for (const width of [400, 800]) {
    const response = await fetch(`/assets/images/menu/${name}-${width}.webp`, { method: 'HEAD' });
    if (!response.ok) {
      return false;
    }
  }
  return true;
}

/** Checks the real assets/data/menu.json and restaurants.json served to the app. */
describe('menu.json and restaurants.json content', () => {
  let all: MenuData;
  let menu: MenuData;
  let data: RestaurantData;

  beforeAll(async () => {
    const menuResponse = await fetch('/assets/data/menu.json');
    expect(menuResponse.ok).withContext('menu.json should be served').toBeTrue();
    all = await menuResponse.json();
    menu = restaurantMenu(all, DEFAULT_RESTAURANT_ID);
    const restaurantResponse = await fetch('/assets/data/restaurants.json');
    expect(restaurantResponse.ok).withContext('restaurants.json should be served').toBeTrue();
    data = await restaurantResponse.json();
  });

  describe('the original menu (default restaurant)', () => {
    it('has 6 categories in order 1-6 and 24 items, 4 per category', () => {
      expect(menu.categories.length).toBe(6);
      expect(menu.categories.map((c) => c.order).sort()).toEqual([1, 2, 3, 4, 5, 6]);
      expect(menu.items.length).toBe(24);
      for (const category of menu.categories) {
        expect(menu.items.filter((i) => i.categoryId === category.id).length).withContext(category.id).toBe(4);
      }
    });

    it('keeps the original 24 dishes, in order, with unchanged prices', () => {
      expect(menu.items.map((i) => i.id)).toEqual(ORIGINAL_ITEM_IDS);
      expect(menu.items.reduce((sum, i) => sum + i.price, 0)).toBe(8690);
    });

    it('has exactly the four approved featured dishes', () => {
      expect(menu.items.filter((i) => i.featured).map((i) => i.id)).toEqual([
        'chicken-steam-momo',
        'chicken-thakali-set',
        'urban-chicken-burger',
        'juju-dhau',
      ]);
    });

    it('belongs to a restaurant described with the original hero line', () => {
      const restaurant = data.restaurants.find((r) => r.id === DEFAULT_RESTAURANT_ID);
      expect(restaurant?.description).toBe('Nepali favourites and café classics');
      expect(restaurant?.image).toBe('hero');
    });
  });

  describe('every restaurant', () => {
    it('is labelled as fictional sample data', () => {
      expect(data.notice).toContain('Fictional sample restaurants');
      expect(data.notice).toContain('not real businesses');
    });

    it('has a unique URL-safe id, a unique order and complete text', () => {
      const ids = data.restaurants.map((r) => r.id);
      expect(data.restaurants.length).toBeGreaterThanOrEqual(5);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(data.restaurants.map((r) => r.order)).size).toBe(ids.length);
      for (const r of data.restaurants) {
        expect(r.id).withContext(r.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(r.name.trim() && r.description.trim() && r.imageAlt.trim()).withContext(r.id).toBeTruthy();
      }
    });

    it('has its own categories in order 1..n, with dishes, and at least one featured dish', () => {
      for (const r of data.restaurants) {
        const own = restaurantMenu(all, r.id);
        expect(own.categories.length).withContext(r.id).toBeGreaterThanOrEqual(3);
        expect(own.categories.map((c) => c.order)).withContext(r.id).toEqual(own.categories.map((_, i) => i + 1));
        for (const category of own.categories) {
          expect(own.items.some((i) => i.categoryId === category.id)).withContext(category.id).toBeTrue();
        }
        expect(own.items.some((i) => i.featured)).withContext(r.id).toBeTrue();
      }
    });

    it('has the cover image in both widths', async () => {
      for (const r of data.restaurants) {
        expect(await imageExists(r.image)).withContext(r.image).toBeTrue();
      }
    });
  });

  describe('all dishes and categories', () => {
    it('have unique ids across all restaurants', () => {
      const itemIds = all.items.map((i) => i.id);
      const categoryIds = all.categories.map((c) => c.id);
      expect(new Set(itemIds).size).toBe(itemIds.length);
      expect(new Set(categoryIds).size).toBe(categoryIds.length);
    });

    it('each belong to exactly one known restaurant, and every dish’s category is from the same restaurant', () => {
      const restaurantIds = new Set(data.restaurants.map((r) => r.id));
      const categoryRestaurant = new Map(all.categories.map((c) => [c.id, c.restaurantId]));
      for (const category of all.categories) {
        expect(restaurantIds.has(category.restaurantId)).withContext(category.id).toBeTrue();
      }
      for (const item of all.items) {
        expect(restaurantIds.has(item.restaurantId)).withContext(item.id).toBeTrue();
        expect(categoryRestaurant.get(item.categoryId)).withContext(item.id).toBe(item.restaurantId);
      }
    });

    it('have whole-rupee prices and complete text', () => {
      for (const item of all.items) {
        expect(Number.isInteger(item.price) && item.price > 0).withContext(item.id).toBeTrue();
        expect(item.name.trim().length && item.description.trim().length).withContext(item.id).toBeTruthy();
        expect(typeof item.vegetarian).toBe('boolean');
        expect(typeof item.featured).toBe('boolean');
        expect(item.imageAlt?.trim().length).withContext(`${item.id} imageAlt`).toBeGreaterThan(0);
      }
    });

    it('have both image widths for every dish and the hero', async () => {
      const names = [...new Set([...all.items.map((i) => i.image), 'hero'])];
      for (const name of names) {
        expect(await imageExists(name)).withContext(name).toBeTrue();
      }
    });
  });
});
