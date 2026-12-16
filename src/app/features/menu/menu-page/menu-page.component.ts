import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, Subject, combineLatest, debounceTime, distinctUntilChanged, map, switchMap, takeUntil } from 'rxjs';

import { MenuCategoryData, MenuData, MenuItem } from '../../../core/models/menu.models';
import { CartService } from '../../../core/services/cart.service';
import { MenuService } from '../../../core/services/menu.service';
import { RestaurantService } from '../../../core/services/restaurant.service';
import { LoadState, toLoadState } from '../../../core/utils/load-state';
import { itemImage } from '../../../core/utils/menu-images';
import { filterMenuItems } from '../../../core/utils/menu-search';
import { dishLink, restaurantLink } from '../../../core/utils/restaurant-links';
import { Restaurant } from '../../../core/models/restaurant.models';
import { MenuCategory } from '../../../shared/models';

export const ALL_CATEGORIES = 'all';

export interface MenuView {
  navCategories: MenuCategory[];
  activeId: string;
  /** Selected category, or null for all. */
  category: MenuCategoryData | null;
  query: string;
  sections: { category: MenuCategoryData; items: MenuItem[] }[];
  resultCount: number;
  status: string;
}

@Component({
  selector: 'app-menu-page',
  templateUrl: './menu-page.component.html',
  styleUrls: ['./menu-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuPageComponent implements OnInit, OnDestroy {
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  readonly image = itemImage;
  readonly dishLink = dishLink;
  readonly restaurantLink = restaurantLink;
  readonly cardSizes = '(min-width: 1024px) 300px, (min-width: 600px) 50vw, 100vw';

  /** Text in the search box; can run ahead of the URL while typing. */
  query = '';

  private readonly retry$ = new BehaviorSubject<void>(undefined);
  private readonly typed$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  /** The restaurant in the URL (inherited from `restaurants/:restaurantId`). */
  private readonly restaurantId$ = this.route.paramMap.pipe(
    map((params) => params.get('restaurantId') ?? ''),
    distinctUntilChanged(),
  );

  readonly view$ = combineLatest([this.restaurantId$, this.retry$]).pipe(
    switchMap(([id]) =>
      combineLatest([
        toLoadState(combineLatest([this.restaurants.getRestaurant(id), this.menuService.getRestaurantMenu(id)])),
        this.route.queryParamMap,
      ]),
    ),
    map(([state, params]): LoadState<MenuView & { restaurant: Restaurant | null }> => {
      if (state.status !== 'ready') {
        return state;
      }
      const [restaurant, menu] = state.data;
      return {
        status: 'ready',
        data: { ...buildView(menu, params.get('category'), params.get('q') ?? ''), restaurant },
      };
    }),
  );

  constructor(
    private readonly menuService: MenuService,
    private readonly restaurants: RestaurantService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef,
    private readonly cart: CartService,
  ) {}

  addToCart(item: MenuItem): void {
    this.cart.add(item);
  }

  ngOnInit(): void {
    combineLatest([this.restaurantId$, this.route.queryParamMap]).pipe(takeUntil(this.destroy$)).subscribe(([id, params]) => {
      const q = params.get('q') ?? '';
      const category = params.get('category');
      this.menuService.lastMenuQuery[id] = {
        ...(category ? { category } : {}),
        ...(q ? { q } : {}),
      };
      // Sync the box from the URL (back/forward), but never while the user is typing in it.
      if (document.activeElement !== this.searchInput?.nativeElement && q !== this.query) {
        this.query = q;
        this.cdr.markForCheck();
      }
    });

    this.typed$.pipe(debounceTime(250), takeUntil(this.destroy$)).subscribe((q) => this.setQuery(q));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchInput(value: string): void {
    this.query = value;
    this.typed$.next(value);
  }

  onSearchSubmit(event: Event): void {
    event.preventDefault();
    this.setQuery(this.query);
  }

  clearSearch(): void {
    this.query = '';
    this.setQuery('');
    this.searchInput?.nativeElement.focus();
  }

  selectCategory(id: string): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { category: id === ALL_CATEGORIES ? null : id },
      queryParamsHandling: 'merge',
    });
  }

  retry(): void {
    this.retry$.next();
  }

  trackSection(_: number, section: { category: MenuCategoryData }): string {
    return section.category.id;
  }

  trackItem(_: number, item: MenuItem): string {
    return item.id;
  }

  private setQuery(value: string): void {
    const q = value.trim();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: q || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

/** Pure view builder: filters, groups by category and writes the status message. */
export function buildView(menu: MenuData, categoryParam: string | null, queryParam: string): MenuView {
  const category = menu.categories.find((c) => c.id === categoryParam) ?? null;
  const query = queryParam.trim();
  const matches = filterMenuItems(menu.items, menu.categories, query, category?.id ?? null);

  const sections = menu.categories
    .map((c) => ({ category: c, items: matches.filter((item) => item.categoryId === c.id) }))
    .filter((section) => section.items.length > 0);

  const dishes = (n: number) => `${n} ${n === 1 ? 'dish' : 'dishes'}`;
  const where = category ? ` in ${category.name}` : '';
  let status: string;
  if (query) {
    status = matches.length
      ? `${dishes(matches.length)} found for “${query}”${where}`
      : `No dishes found for “${query}”${where}`;
  } else {
    status = `Showing ${dishes(matches.length)}${where}`;
  }

  return {
    navCategories: [
      { id: ALL_CATEGORIES, label: 'All', count: menu.items.length },
      ...menu.categories.map((c) => ({
        id: c.id,
        label: c.name,
        count: menu.items.filter((item) => item.categoryId === c.id).length,
      })),
    ],
    activeId: category?.id ?? ALL_CATEGORIES,
    category,
    query,
    sections,
    resultCount: matches.length,
    status,
  };
}
