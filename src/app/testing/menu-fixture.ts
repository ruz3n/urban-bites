import { MenuData } from '../core/models/menu.models';

/** Small test-only fixture (not app content). */
export const MENU_FIXTURE: MenuData = {
  categories: [
    { id: 'cat-b', name: 'Cat B', description: 'Second.', order: 2 },
    { id: 'cat-a', name: 'Café A', description: 'First.', order: 1 },
  ],
  items: [
    { id: 'a1', categoryId: 'cat-a', name: 'Alpha Dumpling', description: 'Steamed test item.', price: 100, vegetarian: true, featured: true, image: 'a1', imageAlt: 'Alt a1' },
    { id: 'a2', categoryId: 'cat-a', name: 'Alpha Curry', description: 'Spiced test item.', price: 250, vegetarian: false, featured: false, image: 'a2', imageAlt: 'Alt a2' },
    { id: 'b1', categoryId: 'cat-b', name: 'Beta Soda', description: 'Lime test drink.', price: 90, vegetarian: true, featured: false, image: 'b1', imageAlt: 'Alt b1' },
  ],
};

/** The fixture as MenuService emits it: categories sorted by `order`. */
export const MENU_FIXTURE_SORTED: MenuData = {
  ...MENU_FIXTURE,
  categories: [...MENU_FIXTURE.categories].sort((a, b) => a.order - b.order),
};
