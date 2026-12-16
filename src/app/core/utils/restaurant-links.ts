/** Router links for restaurant pages, so every link keeps its restaurant context. */

export const RESTAURANTS_PATH = '/restaurants';

export function restaurantLink(restaurantId: string): string[] {
  return [RESTAURANTS_PATH, restaurantId];
}

export function restaurantMenuLink(restaurantId: string): string[] {
  return [RESTAURANTS_PATH, restaurantId, 'menu'];
}

export function dishLink(restaurantId: string, itemId: string): string[] {
  return [RESTAURANTS_PATH, restaurantId, 'menu', itemId];
}
