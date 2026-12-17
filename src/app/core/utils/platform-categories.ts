import { MenuData, MenuItem } from '../models/menu.models';
import { Restaurant } from '../models/restaurant.models';
import { restaurantMenu } from '../services/menu.service';

/**
 * One category across the platform. Categories in menu.json belong to one restaurant;
 * categories with the same name (e.g. each restaurant's "Desserts") are the same
 * platform category. Different names are never merged ("Burgers" vs "Burgers & Wraps").
 */
export interface PlatformCategory {
  /** URL key from the name, e.g. "Burgers & Wraps" → "burgers-wraps". */
  id: string;
  name: string;
  /** Only when every restaurant describes the category the same way. */
  description: string | null;
}

export interface CategoryGroup {
  restaurant: Restaurant;
  items: MenuItem[];
}

export interface CategoryResults {
  category: PlatformCategory;
  /** Restaurants with matching dishes, in directory order; each with only its own dishes. */
  groups: CategoryGroup[];
}

export function categoryKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Every category once, in the order the restaurants (directory order) list them. */
export function platformCategories(menu: MenuData, restaurants: Restaurant[]): PlatformCategory[] {
  const byKey = new Map<string, { name: string; descriptions: Set<string> }>();
  for (const restaurant of restaurants) {
    for (const category of restaurantMenu(menu, restaurant.id).categories) {
      const key = categoryKey(category.name);
      const entry = byKey.get(key) ?? { name: category.name, descriptions: new Set<string>() };
      entry.descriptions.add(category.description);
      byKey.set(key, entry);
    }
  }
  return Array.from(byKey, ([id, { name, descriptions }]) => ({
    id,
    name,
    description: descriptions.size === 1 ? [...descriptions][0] : null,
  }));
}

/** The category's dishes grouped by restaurant, or null for an unknown category. */
export function categoryResults(menu: MenuData, restaurants: Restaurant[], id: string): CategoryResults | null {
  const category = platformCategories(menu, restaurants).find((c) => c.id === id);
  if (!category) {
    return null;
  }
  const groups = restaurants
    .map((restaurant) => {
      const own = restaurantMenu(menu, restaurant.id);
      const ids = new Set(own.categories.filter((c) => categoryKey(c.name) === id).map((c) => c.id));
      return { restaurant, items: own.items.filter((item) => ids.has(item.categoryId)) };
    })
    .filter((group) => group.items.length > 0);
  return { category, groups };
}
