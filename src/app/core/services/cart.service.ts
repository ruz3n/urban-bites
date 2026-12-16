import { Inject, Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, Subject, combineLatest, distinctUntilChanged, map, take } from 'rxjs';

import { CART_RULES } from '../config/cart-rules';
import { DEFAULT_RESTAURANT_ID } from '../config/restaurants';
import { AddToCartResult, CartLine, CartState, CartView } from '../models/cart.models';
import { MenuData, MenuItem } from '../models/menu.models';
import { calculateOrderSummary } from '../utils/order-summary';
import { CART_STORAGE } from './cart-storage';
import { MenuService } from './menu.service';

/** Version 2: `{ version: 2, restaurantId, lines }`. */
export const CART_STORAGE_KEY = 'urban-bites.cart.v2';
/** Version 1 (single-restaurant app): a bare array of lines. Migrated once, then removed. */
export const LEGACY_CART_STORAGE_KEY = 'urban-bites.cart.v1';

const MAX = CART_RULES.maxQuantityPerItem;
const EMPTY: CartState = { restaurantId: null, lines: [] };

function clamp(quantity: number): number {
  return Math.min(MAX, Math.max(1, Math.floor(quantity)));
}

/** Reads stored lines defensively: drops malformed entries, merges duplicates, clamps quantities. */
function parseLines(data: unknown): CartLine[] {
  if (!Array.isArray(data)) {
    return [];
  }
  const merged = new Map<string, number>();
  for (const entry of data) {
    const itemId = (entry as Partial<CartLine>)?.itemId;
    const quantity = Number((entry as Partial<CartLine>)?.quantity);
    if (typeof itemId !== 'string' || !itemId || !Number.isFinite(quantity) || quantity < 1) {
      continue;
    }
    merged.set(itemId, clamp((merged.get(itemId) ?? 0) + quantity));
  }
  return [...merged].map(([itemId, quantity]) => ({ itemId, quantity }));
}

function parseJson(raw: string | null): unknown {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Version 1 cart (a bare array of lines). */
export function parseStoredCart(raw: string | null): CartLine[] {
  return parseLines(parseJson(raw));
}

/** Version 2 cart. Anything malformed, or lines without a restaurant, restores as an empty cart. */
export function parseStoredCartState(raw: string | null): CartState {
  const data = parseJson(raw) as Partial<{ version: number; restaurantId: unknown; lines: unknown }> | null;
  if (!data || data.version !== 2 || typeof data.restaurantId !== 'string' || !data.restaurantId) {
    return EMPTY;
  }
  const lines = parseLines(data.lines);
  return lines.length ? { restaurantId: data.restaurantId, lines } : EMPTY;
}

/**
 * Restores the saved cart. A version 1 cart is only used when there is no version 2
 * cart; it came from the single-restaurant app, whose only menu is now the original
 * restaurant's, so its lines are kept as that restaurant's cart. Lines that turn out
 * not to be on that menu are removed (with a notice) once the menu loads.
 */
export function restoreCart(current: string | null, legacy: string | null): CartState {
  if (current !== null) {
    return parseStoredCartState(current);
  }
  const lines = parseStoredCart(legacy);
  return lines.length ? { restaurantId: DEFAULT_RESTAURANT_ID, lines } : EMPTY;
}

/**
 * Cart state: one restaurant's dish ids and quantities, saved to LocalStorage when
 * available and kept in step across tabs. Names and prices are always resolved from
 * the menu. The cart never holds dishes from two restaurants: adding another
 * restaurant's dish is refused (with `conflict` set) until `switchRestaurant` is called.
 */
@Injectable({ providedIn: 'root' })
export class CartService implements OnDestroy {
  private readonly state$ = new BehaviorSubject<CartState>(EMPTY);
  private readonly removed$ = new BehaviorSubject<number>(0);
  private readonly added$ = new Subject<AddToCartResult>();
  /** Every restaurant's menu, once loaded; used to check which restaurant a dish belongs to. */
  private menu: MenuData | null = null;
  private readonly onStorage = (event: StorageEvent) => {
    if (event.key === CART_STORAGE_KEY) {
      this.zone.run(() => this.state$.next(this.validate(parseStoredCartState(event.newValue)).state));
    }
  };

  /** False when the cart cannot be saved on this device; it then lasts for this visit only. */
  persistent: boolean;

  /** Total number of dishes (sum of quantities). */
  readonly count$: Observable<number> = this.state$.pipe(
    map((state) => state.lines.reduce((sum, line) => sum + line.quantity, 0)),
  );

  /** The restaurant the cart belongs to (null when empty). */
  readonly restaurantId$: Observable<string | null> = this.state$.pipe(
    map((state) => state.restaurantId),
    distinctUntilChanged(),
  );

  readonly view$: Observable<CartView> = combineLatest([this.state$, this.menuService.getAllMenus()]).pipe(
    map(([state, menu]) => {
      const entries = state.lines.flatMap((line) => {
        const item = menu.items.find((candidate) => candidate.id === line.itemId);
        return item && item.restaurantId === state.restaurantId
          ? [{ item, quantity: line.quantity, lineTotal: item.price * line.quantity }]
          : [];
      });
      return {
        restaurantId: entries.length ? state.restaurantId : null,
        entries,
        summary: calculateOrderSummary(entries),
      };
    }),
  );

  /** Number of saved dishes dropped because they are no longer available from the cart's restaurant. */
  readonly removedUnavailable$ = this.removed$.asObservable();

  /** Emits after every add request, for confirmation messages (or a restaurant-switch prompt). */
  readonly added = this.added$.asObservable();

  constructor(
    private readonly menuService: MenuService,
    @Inject(CART_STORAGE) private readonly storage: Storage | null,
    private readonly zone: NgZone,
  ) {
    this.persistent = storage !== null;
    const legacy = this.read(LEGACY_CART_STORAGE_KEY);
    const restored = restoreCart(this.read(CART_STORAGE_KEY), legacy);
    if (legacy !== null) {
      // One-time migration: save as version 2, and only once that is saved, drop version 1.
      this.commit(restored);
      if (this.persistent) {
        this.removeKey(LEGACY_CART_STORAGE_KEY);
      }
    } else {
      this.state$.next(restored);
    }
    window.addEventListener('storage', this.onStorage);

    // Once the menu loads, drop saved dishes that are not on the cart restaurant's menu.
    this.menuService
      .getAllMenus()
      .pipe(take(1))
      .subscribe({
        next: (menu) => {
          this.menu = menu;
          const { state, dropped } = this.validate(this.state$.value);
          if (dropped > 0) {
            this.removed$.next(dropped);
            this.commit(state);
          }
        },
        error: () => undefined,
      });
  }

  ngOnDestroy(): void {
    window.removeEventListener('storage', this.onStorage);
  }

  /** Saved lines, including any the view could not match to the cart's restaurant. */
  get lineCount(): number {
    return this.state$.value.lines.length;
  }

  get restaurantId(): string | null {
    return this.state$.value.restaurantId;
  }

  get hasItems(): boolean {
    return this.state$.value.lines.length > 0;
  }

  quantityOf(itemId: string): number {
    return this.state$.value.lines.find((line) => line.itemId === itemId)?.quantity ?? 0;
  }

  /**
   * Adds up to `quantity` of a dish, never exceeding the per-dish limit. A dish from a
   * different restaurant than a non-empty cart is refused and the cart is left as is.
   */
  add(item: MenuItem, quantity = 1): AddToCartResult {
    const requested = Math.max(1, Math.floor(quantity));
    const itemRestaurantId = this.restaurantOf(item);
    const { restaurantId, lines } = this.state$.value;
    if (lines.length && restaurantId !== itemRestaurantId) {
      const refused: AddToCartResult = {
        item,
        added: 0,
        quantity: 0,
        limited: false,
        conflict: { cartRestaurantId: restaurantId as string, itemRestaurantId, requested },
      };
      this.added$.next(refused);
      return refused;
    }

    const current = this.quantityOf(item.id);
    const next = Math.min(MAX, current + requested);
    const result: AddToCartResult = {
      item,
      added: next - current,
      quantity: next,
      limited: current + requested > MAX,
    };
    if (result.added > 0) {
      this.commit({
        restaurantId: itemRestaurantId,
        lines: current
          ? lines.map((line) => (line.itemId === item.id ? { ...line, quantity: next } : line))
          : [...lines, { itemId: item.id, quantity: next }],
      });
    }
    this.added$.next(result);
    return result;
  }

  /** Sets a dish already in the cart to a quantity between 1 and the limit. Use `remove` to take it out. */
  setQuantity(itemId: string, quantity: number): void {
    const { restaurantId, lines } = this.state$.value;
    if (!lines.some((line) => line.itemId === itemId)) {
      return;
    }
    const value = clamp(quantity);
    this.commit({ restaurantId, lines: lines.map((line) => (line.itemId === itemId ? { ...line, quantity: value } : line)) });
  }

  remove(itemId: string): void {
    const { restaurantId, lines } = this.state$.value;
    const kept = lines.filter((line) => line.itemId !== itemId);
    this.commit(kept.length ? { restaurantId, lines: kept } : EMPTY);
  }

  clear(): void {
    this.commit(EMPTY);
  }

  /**
   * The deliberate clear-and-switch step, called only after the customer confirms:
   * empties the cart and makes `restaurantId` the cart's restaurant.
   */
  switchRestaurant(restaurantId: string): void {
    this.commit({ restaurantId, lines: [] });
  }

  dismissRemovedNotice(): void {
    this.removed$.next(0);
  }

  /** The restaurant a dish belongs to, taken from the loaded menu rather than the caller when possible. */
  private restaurantOf(item: MenuItem): string {
    return this.menu?.items.find((candidate) => candidate.id === item.id)?.restaurantId ?? item.restaurantId;
  }

  /** Keeps only lines on the cart restaurant's menu (no-op until the menu has loaded). */
  private validate(state: CartState): { state: CartState; dropped: number } {
    if (!this.menu || !state.lines.length) {
      return { state, dropped: 0 };
    }
    const own = new Set(this.menu.items.filter((item) => item.restaurantId === state.restaurantId).map((item) => item.id));
    const lines = state.lines.filter((line) => own.has(line.itemId));
    return {
      state: lines.length ? { restaurantId: state.restaurantId, lines } : EMPTY,
      dropped: state.lines.length - lines.length,
    };
  }

  private read(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  private removeKey(key: string): void {
    try {
      this.storage?.removeItem(key);
    } catch {
      // Nothing to do: the old copy is simply ignored once a version 2 cart exists.
    }
  }

  private commit(state: CartState): void {
    this.state$.next(state);
    if (!this.storage) {
      return;
    }
    try {
      if (state.lines.length) {
        this.storage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 2, ...state }));
      } else {
        this.storage.removeItem(CART_STORAGE_KEY);
      }
    } catch {
      this.persistent = false;
    }
  }
}
