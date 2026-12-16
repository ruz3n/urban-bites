import { MENU_FIXTURE } from '../../testing/menu-fixture';
import { filterMenuItems, normalizeText } from './menu-search';

describe('menu search', () => {
  const { items, categories } = MENU_FIXTURE;
  const ids = (q: string, cat: string | null = null) => filterMenuItems(items, categories, q, cat).map((i) => i.id);

  it('normalizes case and accents', () => {
    expect(normalizeText('  CAFÉ ')).toBe('cafe');
  });

  it('returns everything for an empty query', () => {
    expect(ids('')).toEqual(['a1', 'a2', 'b1']);
    expect(ids('   ')).toEqual(['a1', 'a2', 'b1']);
  });

  it('matches name, description and category name, ignoring case and accents', () => {
    expect(ids('dumpling')).toEqual(['a1']);
    expect(ids('LIME')).toEqual(['b1']);
    expect(ids('cafe')).toEqual(['a1', 'a2']);
  });

  it('requires every word to match', () => {
    expect(ids('alpha spiced')).toEqual(['a2']);
    expect(ids('alpha lime')).toEqual([]);
  });

  it('combines the query with the category filter', () => {
    expect(ids('test', 'cat-b')).toEqual(['b1']);
    expect(ids('', 'cat-a')).toEqual(['a1', 'a2']);
  });
});
