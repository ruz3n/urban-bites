import { Inject, Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, Subject, combineLatest, map, take } from 'rxjs';

import { CART_RULES } from '../config/cart-rules';
import { AddToCartResult, CartLine, CartView } from '../models/cart.models';
import { MenuItem } from '../models/menu.models';
import { calculateOrderSummary } from '../utils/order-summary';
import { CART_STORAGE } from './cart-storage';
import { MenuService } from './menu.service';

export const CART_STORAGE_KEY = 'urban-bites.cart.v1';

const MAX = CART_RULES.maxQuantityPerItem;

function clamp(quantity: number): number {
  return Math.min(MAX, Math.max(1, Math.floor(quantity)));
}

/** Reads stored JSON defensively: drops malformed entries, merges duplicates, clamps quantities. */
export function parseStoredCart(raw: string | null): CartLine[] {
  if (!raw) {
    return [];
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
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

/**
 * Cart state: dish ids and quantities, saved to LocalStorage when available and
 * kept in step across tabs. Names and prices are always resolved from the menu.
 */
@Injectable({ providedIn: 'root' })
export class CartService implements OnDestroy {
  private readonly lines$ = new BehaviorSubject<CartLine[]>([]);
  private readonly removed$ = new BehaviorSubject<number>(0);
  private readonly added$ = new Subject<AddToCartResult>();
  private readonly onStorage = (event: StorageEvent) => {
    if (event.key === CART_STORAGE_KEY) {
      this.zone.run(() => this.lines$.next(parseStoredCart(event.newValue)));
    }
  };

  /** False when the cart cannot be saved on this device; it then lasts for this visit only. */
  persistent: boolean;

  /** Total number of dishes (sum of quantities). */
  readonly count$: Observable<number> = this.lines$.pipe(
    map((lines) => lines.reduce((sum, line) => sum + line.quantity, 0)),
  );

  readonly view$: Observable<CartView> = combineLatest([this.lines$, this.menuService.getMenu()]).pipe(
    map(([lines, menu]) => {
      const entries = lines.flatMap((line) => {
        const item = menu.items.find((candidate) => candidate.id === line.itemId);
        return item ? [{ item, quantity: line.quantity, lineTotal: item.price * line.quantity }] : [];
      });
      return { entries, summary: calculateOrderSummary(entries) };
    }),
  );

  /** Number of saved dishes dropped because they are no longer on the menu. */
  readonly removedUnavailable$ = this.removed$.asObservable();

  /** Emits after every add request, for confirmation messages. */
  readonly added = this.added$.asObservable();

  constructor(
    private readonly menuService: MenuService,
    @Inject(CART_STORAGE) private readonly storage: Storage | null,
    private readonly zone: NgZone,
  ) {
    this.persistent = storage !== null;
    this.lines$.next(parseStoredCart(this.read()));
    window.addEventListener('storage', this.onStorage);

    // Drop saved dishes that are no longer on the menu (once the menu loads).
    this.menuService
      .getMenu()
      .pipe(take(1))
      .subscribe({
        next: (menu) => {
          const ids = new Set(menu.items.map((item) => item.id));
          const kept = this.lines$.value.filter((line) => ids.has(line.itemId));
          const dropped = this.lines$.value.length - kept.length;
          if (dropped > 0) {
            this.removed$.next(dropped);
            this.commit(kept);
          }
        },
        error: () => undefined,
      });
  }

  ngOnDestroy(): void {
    window.removeEventListener('storage', this.onStorage);
  }

  quantityOf(itemId: string): number {
    return this.lines$.value.find((line) => line.itemId === itemId)?.quantity ?? 0;
  }

  /** Adds up to `quantity` of a dish, never exceeding the per-dish limit. */
  add(item: MenuItem, quantity = 1): AddToCartResult {
    const current = this.quantityOf(item.id);
    const requested = Math.max(1, Math.floor(quantity));
    const next = Math.min(MAX, current + requested);
    const result: AddToCartResult = {
      item,
      added: next - current,
      quantity: next,
      limited: current + requested > MAX,
    };
    if (result.added > 0) {
      this.setQuantity(item.id, next);
    }
    this.added$.next(result);
    return result;
  }

  /** Sets a quantity between 1 and the limit. Use `remove` to take a dish out. */
  setQuantity(itemId: string, quantity: number): void {
    const value = clamp(quantity);
    const lines = this.lines$.value;
    const exists = lines.some((line) => line.itemId === itemId);
    this.commit(
      exists
        ? lines.map((line) => (line.itemId === itemId ? { ...line, quantity: value } : line))
        : [...lines, { itemId, quantity: value }],
    );
  }

  remove(itemId: string): void {
    this.commit(this.lines$.value.filter((line) => line.itemId !== itemId));
  }

  clear(): void {
    this.commit([]);
  }

  dismissRemovedNotice(): void {
    this.removed$.next(0);
  }

  private read(): string | null {
    try {
      return this.storage?.getItem(CART_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  private commit(lines: CartLine[]): void {
    this.lines$.next(lines);
    if (!this.storage) {
      return;
    }
    try {
      if (lines.length) {
        this.storage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
      } else {
        this.storage.removeItem(CART_STORAGE_KEY);
      }
    } catch {
      this.persistent = false;
    }
  }
}
