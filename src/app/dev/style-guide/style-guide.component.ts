import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { MenuCategory, NavLink } from '../../shared/models';

interface Swatch {
  token: string;
  value: string;
}

interface CardPlayground {
  name: string;
  description: string;
  price: number | null;
  category: string;
  imageUrl: string;
  vegetarian: boolean;
  featured: boolean;
}

const COLOR_TOKENS = [
  'bg', 'surface', 'surface-muted', 'text', 'text-muted', 'border', 'border-strong',
  'accent', 'accent-strong', 'accent-deep', 'accent-soft',
  'sage', 'sage-strong', 'sage-soft', 'danger',
];

/**
 * Development-only design-system preview. All content is neutral placeholder
 * text; it contains no menu items, categories or prices. Prices only appear when
 * typed into the card playground form.
 */
@Component({
  selector: 'app-style-guide',
  templateUrl: './style-guide.component.html',
  styleUrls: ['./style-guide.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StyleGuideComponent implements OnInit {
  swatches: Swatch[] = [];

  readonly demoNav: NavLink[] = [
    { label: 'Home', path: '/', exact: true },
    { label: 'Style guide', path: '/style-guide' },
  ];
  readonly demoAction: NavLink = { label: 'Order now', path: '/style-guide' };

  readonly categories: MenuCategory[] = Array.from({ length: 8 }, (_, i) => ({
    id: `category-${i + 1}`,
    label: `Category ${i + 1}`,
  }));
  activeCategory = this.categories[0].id;

  readonly cartStates = [0, 1, 12, 120];

  readonly placeholderCards = [
    { name: 'Item name', description: 'Short description of the item.', featured: true, vegetarian: true },
    { name: 'A noticeably longer item name that wraps', description: 'A longer description to confirm that text is clamped neatly to two lines so every card keeps the same height.', featured: false, vegetarian: false },
    { name: 'Item name', description: null, featured: false, vegetarian: true },
  ];

  playground: CardPlayground = {
    name: 'Item name',
    description: 'Short description of the item.',
    price: null,
    category: 'Category',
    imageUrl: '',
    vegetarian: false,
    featured: false,
  };

  ngOnInit(): void {
    const styles = getComputedStyle(document.documentElement);
    this.swatches = COLOR_TOKENS.map((token) => ({
      token,
      value: styles.getPropertyValue(`--ub-color-${token}`).trim(),
    }));
  }

  swatchColor(token: string): string {
    return `var(--ub-color-${token})`;
  }
}
