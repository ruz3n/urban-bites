import { MenuData } from '../models/menu.models';
import { Restaurant } from '../models/restaurant.models';
import { categoryKey, categoryResults, platformCategories } from './platform-categories';

const restaurant = (id: string, order: number): Restaurant => ({ id, name: id.toUpperCase(), description: '', image: 'x', imageAlt: 'x', order });
// Directory order: first, then second; "unlisted" is not a known restaurant.
const RESTAURANTS = [restaurant('first', 1), restaurant('second', 2)];
const dish = (id: string, restaurantId: string, categoryId: string) => ({
  id, restaurantId, categoryId, name: id, description: 'd', price: 100, vegetarian: true, featured: false, image: 'x', imageAlt: 'x',
});
const MENU: MenuData = {
  categories: [
    { id: 's-sweets', restaurantId: 'second', name: 'Sweets', description: 'Second sweets.', order: 1 },
    { id: 's-burgers', restaurantId: 'second', name: 'Burgers', description: 'Buns.', order: 2 },
    { id: 's-empty', restaurantId: 'second', name: 'Empty', description: 'None.', order: 3 },
    { id: 'f-burgers-wraps', restaurantId: 'first', name: 'Burgers & Wraps', description: 'Both.', order: 2 },
    { id: 'f-sweets', restaurantId: 'first', name: 'Sweets', description: 'First sweets.', order: 1 },
    { id: 'u-sweets', restaurantId: 'unlisted', name: 'Sweets', description: 'Ghost.', order: 1 },
  ],
  items: [
    dish('f1', 'first', 'f-sweets'),
    dish('fw', 'first', 'f-burgers-wraps'),
    dish('s1', 'second', 's-sweets'),
    dish('s2', 'second', 's-sweets'),
    dish('sb', 'second', 's-burgers'),
    dish('u1', 'unlisted', 'u-sweets'),
  ],
};

describe('platform categories', () => {
  it('makes a URL key from the name', () => {
    expect(categoryKey('Burgers & Wraps')).toBe('burgers-wraps');
    expect(categoryKey('Café A')).toBe('cafe-a');
    expect(categoryKey(' Tea & Coffee ')).toBe('tea-coffee');
  });

  it('lists each category once, in directory then menu order, never merging different names', () => {
    expect(platformCategories(MENU, RESTAURANTS).map((c) => c.id)).toEqual(['sweets', 'burgers-wraps', 'burgers', 'empty']);
  });

  it('keeps a description only when every restaurant agrees on it', () => {
    const [sweets, burgersWraps] = platformCategories(MENU, RESTAURANTS);
    expect(sweets.description).toBeNull();
    expect(burgersWraps.description).toBe('Both.');
  });

  it('groups matching dishes under their own restaurant, in directory order', () => {
    const results = categoryResults(MENU, RESTAURANTS, 'sweets')!;
    expect(results.category.name).toBe('Sweets');
    expect(results.groups.map((g) => [g.restaurant.id, g.items.map((i) => i.id)])).toEqual([
      ['first', ['f1']],
      ['second', ['s1', 's2']],
    ]);
  });

  it('leaves out restaurants with no matching dishes', () => {
    expect(categoryResults(MENU, RESTAURANTS, 'burgers')!.groups.map((g) => g.restaurant.id)).toEqual(['second']);
    expect(categoryResults(MENU, RESTAURANTS, 'empty')!.groups).toEqual([]);
  });

  it('returns null for an unknown category', () => {
    expect(categoryResults(MENU, RESTAURANTS, 'nope')).toBeNull();
  });
});
