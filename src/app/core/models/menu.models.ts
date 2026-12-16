/**
 * Shape of `src/assets/data/menu.json`, which holds every restaurant's menu.
 * Prices are displayed menu prices in NPR. Category and item ids are unique
 * across all restaurants.
 */
export interface MenuCategoryData {
  id: string;
  /** The restaurant this category belongs to. */
  restaurantId: string;
  name: string;
  description: string;
  /** Display order, starting at 1. */
  order: number;
}

export interface MenuItem {
  id: string;
  /** The restaurant this dish belongs to; always the same as its category's restaurant. */
  restaurantId: string;
  /** A category of the same restaurant. */
  categoryId: string;
  name: string;
  description: string;
  /** Displayed menu price in whole Nepalese rupees. No VAT treatment is implied. */
  price: number;
  /** No meat, fish or egg; dairy allowed. */
  vegetarian: boolean;
  featured: boolean;
  /** Image base name in `assets/images/menu/`, with `-400.webp` and `-800.webp` variants. */
  image: string;
  /** Description of what the photo visibly shows (approved text). */
  imageAlt: string;
}

/** All menus (as stored), or one restaurant's menu (from MenuService.getRestaurantMenu). */
export interface MenuData {
  categories: MenuCategoryData[];
  items: MenuItem[];
}
