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
    // Its original 6 categories and 24 dishes come first and are unchanged; the copied catalogue follows them.
    const originals = () => menu.items.filter((i) => !i.id.includes('--'));

    it('keeps its 6 original categories first, in order 1-6, with 4 original dishes each', () => {
      expect(menu.categories.slice(0, 6).map((c) => c.id)).toEqual(['momo', 'small-plates', 'mains', 'burgers-wraps', 'desserts', 'drinks']);
      expect(menu.categories.slice(0, 6).map((c) => c.order)).toEqual([1, 2, 3, 4, 5, 6]);
      for (const category of menu.categories.slice(0, 6)) {
        expect(menu.items.filter((i) => i.categoryId === category.id).length).withContext(category.id).toBe(4);
      }
    });

    it('keeps the original 24 dishes, in order, with unchanged prices', () => {
      expect(originals().map((i) => i.id)).toEqual(ORIGINAL_ITEM_IDS);
      expect(menu.items.slice(0, 24).map((i) => i.id)).toEqual(ORIGINAL_ITEM_IDS);
      expect(originals().reduce((sum, i) => sum + i.price, 0)).toBe(8690);
    });

    it('has exactly the four approved featured dishes among its original 24', () => {
      expect(originals().filter((i) => i.featured).map((i) => i.id)).toEqual([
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

  describe('the shared demo catalogue', () => {
    const SUFFIX: Record<string, string> = {
      'saathi-kitchen': 'sk',
      'momo-mandala': 'mm',
      'ember-and-bun': 'eb',
      'copper-pot-curry-house': 'cp',
      'chiya-chautari': 'cc',
    };
    const originals = () => all.items.filter((i) => !i.id.includes('--'));
    const originalCategories = () => all.categories.filter((c) => !c.id.includes('--'));
    /** A dish's content, including its category's text, without ids or restaurant. */
    const content = (item: MenuData['items'][number]) => {
      const { id, restaurantId, categoryId, ...rest } = item;
      const { name, description } = all.categories.find((c) => c.id === categoryId)!;
      return JSON.stringify({ ...rest, category: { name, description } });
    };

    // Each restaurant has its own dishes plus copies of whole categories from the others that suit it.
    const DISHES: Record<string, number> = {
      'saathi-kitchen': 38,
      'momo-mandala': 36,
      'ember-and-bun': 36,
      'copper-pot-curry-house': 36,
      'chiya-chautari': 31,
    };

    it('has 177 dish records, split across the five restaurants as planned', () => {
      expect(all.items.length).toBe(177);
      expect(originals().length).toBe(56);
      expect(data.restaurants.map((r) => r.id).sort()).toEqual(Object.keys(SUFFIX).sort());
      for (const r of data.restaurants) {
        expect(all.items.filter((i) => i.restaurantId === r.id).length).withContext(r.id).toBe(DISHES[r.id]);
      }
    });

    it('keeps every restaurant’s own original categories first, unchanged, with all their dishes', () => {
      for (const r of data.restaurants) {
        const own = restaurantMenu(all, r.id);
        const originalOwn = originalCategories().filter((c) => c.restaurantId === r.id).sort((a, b) => a.order - b.order);
        expect(own.categories.slice(0, originalOwn.length)).withContext(r.id).toEqual(originalOwn);
        const ownDishes = originals().filter((i) => i.restaurantId === r.id);
        expect(ownDishes.every((d) => own.items.some((i) => i.id === d.id))).withContext(r.id).toBeTrue();
      }
    });

    it('copies whole categories only, never two categories with the same name in one restaurant', () => {
      for (const r of data.restaurants) {
        const own = restaurantMenu(all, r.id);
        const names = own.categories.map((c) => c.name);
        expect(new Set(names).size).withContext(`${r.id}: ${names}`).toBe(names.length);
        for (const category of own.categories.filter((c) => c.id.includes('--'))) {
          const sourceId = category.id.split('--')[0];
          const source = originalCategories().find((c) => c.id === sourceId)!;
          expect(`${category.name}|${category.description}`).withContext(category.id).toBe(`${source.name}|${source.description}`);
          const copied = own.items.filter((i) => i.categoryId === category.id).map(content).sort();
          expect(copied).withContext(category.id).toEqual(originals().filter((i) => i.categoryId === sourceId).map(content).sort());
        }
      }
    });

    it('copies are separate records: the original id plus the restaurant’s suffix, and the originals are unchanged', () => {
      const byId = new Map(originals().map((i) => [i.id, i]));
      for (const copy of all.items.filter((i) => i.id.includes('--'))) {
        const [sourceId, suffix] = copy.id.split('--');
        const source = byId.get(sourceId);
        expect(source).withContext(copy.id).toBeDefined();
        expect(suffix).withContext(copy.id).toBe(SUFFIX[copy.restaurantId]);
        expect(source!.restaurantId).withContext(copy.id).not.toBe(copy.restaurantId);
        expect(copy.categoryId).withContext(copy.id).toBe(`${source!.categoryId}--${suffix}`);
        expect(content(copy)).withContext(copy.id).toBe(content(source!));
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
