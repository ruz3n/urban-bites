import { MenuData } from './models/menu.models';

/** Checks the real, approved assets/data/menu.json served to the app. */
describe('menu.json content', () => {
  let menu: MenuData;

  beforeAll(async () => {
    const response = await fetch('/assets/data/menu.json');
    expect(response.ok).withContext('menu.json should be served').toBeTrue();
    menu = await response.json();
  });

  it('has 6 categories in order 1-6 and 24 items, 4 per category', () => {
    expect(menu.categories.length).toBe(6);
    expect(menu.categories.map((c) => c.order).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(menu.items.length).toBe(24);
    for (const category of menu.categories) {
      expect(menu.items.filter((i) => i.categoryId === category.id).length).withContext(category.id).toBe(4);
    }
  });

  it('has unique ids and valid category links', () => {
    const ids = menu.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    const categoryIds = new Set(menu.categories.map((c) => c.id));
    expect(menu.items.every((i) => categoryIds.has(i.categoryId))).toBeTrue();
  });

  it('has exactly the four approved featured dishes', () => {
    expect(menu.items.filter((i) => i.featured).map((i) => i.id)).toEqual([
      'chicken-steam-momo',
      'chicken-thakali-set',
      'urban-chicken-burger',
      'juju-dhau',
    ]);
  });

  it('has whole-rupee prices and complete text on every item', () => {
    for (const item of menu.items) {
      expect(Number.isInteger(item.price) && item.price > 0).withContext(item.id).toBeTrue();
      expect(item.name.trim().length && item.description.trim().length).withContext(item.id).toBeTruthy();
      expect(typeof item.vegetarian).toBe('boolean');
      expect(item.imageAlt?.trim().length).withContext(`${item.id} imageAlt`).toBeGreaterThan(0);
    }
  });

  it('has both image widths for every item and the hero', async () => {
    const names = [...menu.items.map((i) => i.image), 'hero'];
    for (const name of names) {
      for (const width of [400, 800]) {
        const response = await fetch(`/assets/images/menu/${name}-${width}.webp`, { method: 'HEAD' });
        expect(response.ok).withContext(`${name}-${width}.webp`).toBeTrue();
      }
    }
  });
});
