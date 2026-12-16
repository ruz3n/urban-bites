/**
 * Shape of `src/assets/data/restaurants.json`. The restaurants are fictional
 * samples for the Urban Bites demo, not real businesses.
 */
export interface Restaurant {
  /** URL-safe slug, unique across the platform. */
  id: string;
  name: string;
  description: string;
  /** Image base name in `assets/images/menu/`, with `-400.webp` and `-800.webp` variants. */
  image: string;
  /** Description of what the photo visibly shows. */
  imageAlt: string;
  /** Directory display order, starting at 1. */
  order: number;
}

export interface RestaurantData {
  /** States that the restaurants are fictional demo data. */
  notice: string;
  restaurants: Restaurant[];
}
