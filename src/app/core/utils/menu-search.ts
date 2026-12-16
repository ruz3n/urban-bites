import { MenuCategoryData, MenuItem } from '../models/menu.models';

/** Lower-cases and strips accents so "cafe" finds "Café". */
export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Filters items by category and free-text query. Every word in the query must
 * appear in the item's name, description or category name.
 */
export function filterMenuItems(
  items: MenuItem[],
  categories: MenuCategoryData[],
  query: string,
  categoryId: string | null,
): MenuItem[] {
  const terms = normalizeText(query).split(/\s+/).filter(Boolean);
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));

  return items.filter((item) => {
    if (categoryId && item.categoryId !== categoryId) {
      return false;
    }
    if (!terms.length) {
      return true;
    }
    const haystack = normalizeText(
      `${item.name} ${item.description} ${categoryNames.get(item.categoryId) ?? ''}`,
    );
    return terms.every((term) => haystack.includes(term));
  });
}
