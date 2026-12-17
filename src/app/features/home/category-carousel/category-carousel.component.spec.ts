import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';

import { MENU_FIXTURE } from '../../../testing/menu-fixture';
import { CategoryCarouselComponent, CategoryEntry } from './category-carousel.component';

const ENTRIES: CategoryEntry[] = Array.from({ length: 13 }, (_, i) => ({
  category: { id: `cat-${i}`, name: `Category ${i}`, description: null },
  item: MENU_FIXTURE.items[0],
}));

describe('CategoryCarouselComponent', () => {
  let fixture: ComponentFixture<CategoryCarouselComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [CategoryCarouselComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CategoryCarouselComponent);
    fixture.componentInstance.entries = ENTRIES;
    fixture.componentInstance.smooth = false;
    (fixture.nativeElement as HTMLElement).style.display = 'block';
    (fixture.nativeElement as HTMLElement).style.width = '600px';
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const list = () => el().querySelector<HTMLElement>('.cats__list')!;
  const [prev, next] = [0, 1].map((i) => () => el().querySelectorAll<HTMLButtonElement>('.cats__arrow')[i]);
  /** Indexes of the categories fully in view. */
  const visible = () => {
    const box = list().getBoundingClientRect();
    return Array.from(list().querySelectorAll('.cats__item'))
      .map((item, i) => [i, item.getBoundingClientRect()] as const)
      .filter(([, r]) => r.left >= box.left - 1 && r.right <= box.right + 1)
      .map(([i]) => i);
  };
  async function press(button: HTMLButtonElement): Promise<void> {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 50)); // the scroll event updates the arrows
    fixture.detectChanges();
  }

  it('lists each category once, linking to its platform-wide page, with no visible scrollbar', () => {
    const links = Array.from(el().querySelectorAll('.cats__link'));
    expect(links.map((a) => a.getAttribute('href'))).toEqual(ENTRIES.map((e) => `/categories/${e.category.id}`));
    expect(links.map((a) => a.textContent?.trim())).toEqual(ENTRIES.map((e) => e.category.name));
    expect(links.every((a) => a.querySelector('img')?.getAttribute('alt') === '')).toBeTrue();
    expect(getComputedStyle(list()).getPropertyValue('scrollbar-width')).toBe('none');
  });

  it('names its arrows, and starts with Previous disabled', () => {
    expect(prev().getAttribute('aria-label')).toBe('Previous categories');
    expect(next().getAttribute('aria-label')).toBe('Next categories');
    expect(prev().getAttribute('aria-disabled')).toBe('true');
    expect(next().getAttribute('aria-disabled')).toBe('false');
  });

  it('pages forward through every category in order, without skipping, then back to the start', async () => {
    const pages = [visible()];
    expect(pages[0][0]).toBe(0);
    while (next().getAttribute('aria-disabled') === 'false') {
      await press(next());
      pages.push(visible());
      expect(pages.length).toBeLessThan(20);
    }
    // Each page starts right after the previous one; only the last may overlap so it ends on the last category.
    for (let i = 1; i < pages.length - 1; i++) {
      expect(pages[i][0]).withContext(`page ${i}`).toBe(pages[i - 1][pages[i - 1].length - 1] + 1);
    }
    expect([...new Set(pages.flat())].sort((a, b) => a - b)).toEqual(ENTRIES.map((_, i) => i));
    expect(pages[pages.length - 1].pop()).toBe(ENTRIES.length - 1);
    expect(prev().getAttribute('aria-disabled')).toBe('false');

    // Next at the end does nothing.
    const end = list().scrollLeft;
    await press(next());
    expect(list().scrollLeft).toBe(end);

    while (prev().getAttribute('aria-disabled') === 'false') {
      await press(prev());
    }
    expect(visible()[0]).toBe(0);
    expect(list().scrollLeft).toBe(0);
  });

  it('disables both arrows when every category fits', async () => {
    fixture = TestBed.createComponent(CategoryCarouselComponent);
    fixture.componentInstance.entries = ENTRIES.slice(0, 2);
    fixture.detectChanges();
    expect(el().querySelectorAll('.cats__item').length).toBe(2);
    expect(prev().getAttribute('aria-disabled')).toBe('true');
    expect(next().getAttribute('aria-disabled')).toBe('true');
  });
});
