/** Shape of `src/assets/data/menu.json`. Prices are displayed menu prices in NPR. */
export interface MenuCategoryData {
  id: string;
  name: string;
  description: string;
  /** Display order, starting at 1. */
  order: number;
}

export interface MenuItem {
  id: string;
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

export interface MenuData {
  categories: MenuCategoryData[];
  items: MenuItem[];
}
