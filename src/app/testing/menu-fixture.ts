import { DEFAULT_RESTAURANT_ID } from '../core/config/restaurants';
import { MenuData } from '../core/models/menu.models';
import { RestaurantData } from '../core/models/restaurant.models';

const R = DEFAULT_RESTAURANT_ID;

/** Small test-only fixture (not app content): one restaurant's menu. */
export const MENU_FIXTURE: MenuData = {
  categories: [
    { id: 'cat-b', restaurantId: R, name: 'Cat B', description: 'Second.', order: 2 },
    { id: 'cat-a', restaurantId: R, name: 'Café A', description: 'First.', order: 1 },
  ],
  items: [
    { id: 'a1', restaurantId: R, categoryId: 'cat-a', name: 'Alpha Dumpling', description: 'Steamed test item.', price: 100, vegetarian: true, featured: true, image: 'a1', imageAlt: 'Alt a1' },
    { id: 'a2', restaurantId: R, categoryId: 'cat-a', name: 'Alpha Curry', description: 'Spiced test item.', price: 250, vegetarian: false, featured: false, image: 'a2', imageAlt: 'Alt a2' },
    { id: 'b1', restaurantId: R, categoryId: 'cat-b', name: 'Beta Soda', description: 'Lime test drink.', price: 90, vegetarian: true, featured: false, image: 'b1', imageAlt: 'Alt b1' },
  ],
};

/** The fixture as MenuService emits it: categories sorted by `order`. */
export const MENU_FIXTURE_SORTED: MenuData = {
  ...MENU_FIXTURE,
  categories: [...MENU_FIXTURE.categories].sort((a, b) => a.order - b.order),
};

/** A second test restaurant, so tests can check that menus never mix. */
export const OTHER_RESTAURANT_ID = 'test-other';

/** Both test restaurants' menus in one file, as menu.json stores them. */
export const MULTI_MENU_FIXTURE: MenuData = {
  categories: [
    ...MENU_FIXTURE.categories,
    { id: 'oth-y', restaurantId: OTHER_RESTAURANT_ID, name: 'Other Y', description: 'Second.', order: 2 },
    { id: 'oth-x', restaurantId: OTHER_RESTAURANT_ID, name: 'Other X', description: 'First.', order: 1 },
  ],
  items: [
    ...MENU_FIXTURE.items,
    { id: 'o1', restaurantId: OTHER_RESTAURANT_ID, categoryId: 'oth-x', name: 'Omega Dumpling', description: 'Other test item.', price: 120, vegetarian: true, featured: true, image: 'o1', imageAlt: 'Alt o1' },
    { id: 'o2', restaurantId: OTHER_RESTAURANT_ID, categoryId: 'oth-y', name: 'Omega Tea', description: 'Other test drink.', price: 80, vegetarian: true, featured: false, image: 'o2', imageAlt: 'Alt o2' },
  ],
};

/** Test-only restaurants matching MULTI_MENU_FIXTURE. */
export const RESTAURANT_FIXTURE: RestaurantData = {
  notice: 'Test restaurants.',
  restaurants: [
    { id: OTHER_RESTAURANT_ID, name: 'Other Test Restaurant', description: 'Second.', image: 'o1', imageAlt: 'Alt o1', order: 2 },
    { id: R, name: 'Default Test Restaurant', description: 'First.', image: 'a1', imageAlt: 'Alt a1', order: 1 },
  ],
};
