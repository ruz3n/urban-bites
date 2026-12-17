import { Inject, Injectable, Injector, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, Subject, catchError, combineLatest, distinctUntilChanged, map, of, switchMap, take } from 'rxjs';

import { CART_RULES } from '../config/cart-rules';
import { DEFAULT_RESTAURANT_ID } from '../config/restaurants';
import {
  AddOfferResult,
  AddToCartResult,
  CartLine,
  CartOfferLine,
  CartState,
  CartView,
  CheckoutBlock,
} from '../models/cart.models';
import { MenuData, MenuItem } from '../models/menu.models';
import { Offer } from '../models/offer.models';
import { CartPricing, RejectedEntry, priceCart } from '../utils/cart-pricing';
import { dishCount } from '../utils/dish-count';
import { isOffer } from '../utils/offer-validation';
import { CART_STORAGE } from './cart-storage';
import { MenuService } from './menu.service';
import { OfferService } from './offer.service';

/** Version 3: `{ version: 3, restaurantId, lines, offers }`. */
export const CART_STORAGE_KEY = 'urban-bites.cart.v3';
/** Version 2: `{ version: 2, restaurantId, lines }` (no offers). Migrated once, then removed. */
export const V2_CART_STORAGE_KEY = 'urban-bites.cart.v2';
/** Version 1 (single-restaurant app): a bare array of lines. Migrated once, then removed. */
export const LEGACY_CART_STORAGE_KEY = 'urban-bites.cart.v1';

const MAX = CART_RULES.maxQuantityPerItem;
const EMPTY: CartState = { restaurantId: null, lines: [], offers: [] };

function clamp(quantity: number, max: number = MAX): number {
  return Math.min(max, Math.max(1, Math.floor(quantity)));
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

/**
 * Reads stored offer lines defensively: drops malformed entries and keeps only the first
 * entry per offer (repeats are never merged, so a single-use offer can't be doubled).
 * Per-offer limits are checked once the offers have loaded.
 */
function parseOfferLines(data: unknown): CartOfferLine[] {
  if (!Array.isArray(data)) {
    return [];
  }
  const kept = new Map<string, number>();
  for (const entry of data) {
    const offerId = (entry as Partial<CartOfferLine>)?.offerId;
    const quantity = Number((entry as Partial<CartOfferLine>)?.quantity);
    if (typeof offerId !== 'string' || !offerId || !Number.isFinite(quantity) || quantity < 1 || kept.has(offerId)) {
      continue;
    }
    kept.set(offerId, clamp(quantity));
  }
  return [...kept].map(([offerId, quantity]) => ({ offerId, quantity }));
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

/** Version 2 cart, as a version 3 state with no offers. Anything malformed restores as an empty cart. */
export function parseStoredCartV2(raw: string | null): CartState {
  const data = parseJson(raw) as Partial<{ version: number; restaurantId: unknown; lines: unknown }> | null;
  if (!data || data.version !== 2 || typeof data.restaurantId !== 'string' || !data.restaurantId) {
    return EMPTY;
  }
  const lines = parseLines(data.lines);
  return lines.length ? { restaurantId: data.restaurantId, lines, offers: [] } : EMPTY;
}

/** Version 3 cart. Anything malformed, or entries without a restaurant, restores as an empty cart. */
export function parseStoredCartState(raw: string | null): CartState {
  const data = parseJson(raw) as Partial<{ version: number; restaurantId: unknown; lines: unknown; offers: unknown }> | null;
  if (!data || data.version !== 3 || typeof data.restaurantId !== 'string' || !data.restaurantId) {
    return EMPTY;
  }
  const lines = parseLines(data.lines);
  const offers = parseOfferLines(data.offers);
  return lines.length || offers.length ? { restaurantId: data.restaurantId, lines, offers } : EMPTY;
}

/**
 * Restores the saved cart from the newest version present. A version 2 cart keeps its
 * restaurant and dishes, with no offers. A version 1 cart came from the single-restaurant
 * app, whose only menu is now the original restaurant's, so its lines are kept as that
 * restaurant's cart. Entries that turn out not to be valid for the cart's restaurant
 * are removed (with a notice) once the menu (and offers) load.
 */
export function restoreCart(current: string | null, v2: string | null, v1: string | null): CartState {
  if (current !== null) {
    return parseStoredCartState(current);
  }
  if (v2 !== null) {
    return parseStoredCartV2(v2);
  }
  const lines = parseStoredCart(v1);
  return lines.length ? { restaurantId: DEFAULT_RESTAURANT_ID, lines, offers: [] } : EMPTY;
}

/** Why the cart can't go to checkout yet, or null (see `CheckoutBlock`). */
/** Saved quantity of one cart entry, or of the whole cart when none is given. */
function savedQuantity(state: CartState, entry?: RejectedEntry): number {
  const pick = (e: CartLine | CartOfferLine) => !entry || ('itemId' in e ? e.itemId : e.offerId) === entry.id;
  const pool = !entry ? [...state.lines, ...state.offers] : entry.kind === 'line' ? state.lines : state.offers;
  return pool.filter(pick).reduce((sum, e) => sum + e.quantity, 0);
}

function checkoutBlock(pricing: CartPricing): CheckoutBlock | null {
  if (pricing.rejected.length) {
    return 'rejected';
  }
  if (pricing.hasHeldOffers) {
    return 'held';
  }
  return (pricing.lines.length || pricing.offers.length) && pricing.total > 0 ? null : 'empty';
}

/**
 * Cart state: one restaurant's dishes and offers (ids and quantities only), saved to
 * LocalStorage when available and kept in step across tabs. Names, prices, discounts
 * and offer status are always worked out by `priceCart` from the current menu and offers.
 * The cart never holds two restaurants' items: adding another restaurant's dish or combo
 * is refused (with `conflict` set) until `switchRestaurant` is called; another
 * restaurant's single-use offer is refused outright.
 */
@Injectable({ providedIn: 'root' })
export class CartService implements OnDestroy {
  private readonly state$ = new BehaviorSubject<CartState>(EMPTY);
  private readonly removed$ = new BehaviorSubject<number>(0);
  private readonly added$ = new Subject<AddToCartResult>();
  private readonly offerAdded$ = new Subject<AddOfferResult>();
  /** Every restaurant's menu, once loaded; used to check which restaurant a dish belongs to. */
  private menu: MenuData | null = null;
  /** Active offers, once loaded. They are only requested once the cart has (or gets) an offer. */
  private offers: Offer[] | null = null;
  private offersRequested = false;
  private readonly onStorage = (event: StorageEvent) => {
    if (event.key === CART_STORAGE_KEY) {
      this.zone.run(() => {
        const state = parseStoredCartState(event.newValue);
        this.state$.next(this.validate(state).state);
        this.loadOffersFor(state);
      });
    }
  };

  /** False when the cart cannot be saved on this device; it then lasts for this visit only. */
  persistent: boolean;

  /**
   * Physical dishes in the cart (see `dishCount`): a combo counts its contents, Buy 1 Get 1 Free counts both units.
   * Entries that can't be priced count their saved quantity; if the menu can't load, the saved quantities are used.
   */
  readonly count$: Observable<number> = this.state$.pipe(
    switchMap((state) =>
      this.viewOf(state).pipe(
        map(({ pricing }) => dishCount(pricing) + pricing.rejected.reduce((sum, r) => sum + savedQuantity(state, r), 0)),
        catchError(() => of(savedQuantity(state))),
      ),
    ),
    distinctUntilChanged(),
  );

  /** The restaurant the cart belongs to (null when empty). */
  readonly restaurantId$: Observable<string | null> = this.state$.pipe(
    map((state) => state.restaurantId),
    distinctUntilChanged(),
  );

  /** The cart priced by `priceCart`, recalculated on every change. Offers are fetched only when the cart has some. */
  readonly view$: Observable<CartView> = this.state$.pipe(switchMap((state) => this.viewOf(state)));

  private viewOf(state: CartState): Observable<CartView> {
    return combineLatest([this.menuService.getAllMenus(), state.offers.length ? this.offerList$() : of([])]).pipe(
        map(([menu, offers]): CartView => {
          const pricing = priceCart({
            restaurantId: state.restaurantId,
            lines: state.lines,
            offerLines: state.offers,
            menuItems: menu.items,
            offers,
            fulfilment: 'delivery',
          });
          const entries = pricing.lines.map(({ item, quantity, lineTotal }) => ({ item, quantity, lineTotal }));
          const hasContent = entries.length > 0 || pricing.offers.length > 0;
          return {
            restaurantId: hasContent ? state.restaurantId : null,
            entries,
            offers: pricing.offers,
            summary: hasContent
              ? {
                  itemCount: dishCount(pricing),
                  subtotal: pricing.subtotal,
                  fulfilment: pricing.fulfilment,
                  deliveryFee: pricing.deliveryFee,
                  total: pricing.total,
                }
              : null,
            pricing,
            checkoutBlock: hasContent || pricing.rejected.length ? checkoutBlock(pricing) : null,
          };
        }),
      );
  }

  /** Number of saved items dropped because they are no longer available from the cart's restaurant. */
  readonly removedUnavailable$ = this.removed$.asObservable();

  /** Emits after every add request, for confirmation messages (or a restaurant-switch prompt). */
  readonly added = this.added$.asObservable();

  /** Emits after every add-offer request, for confirmation messages (or a restaurant-switch prompt). */
  readonly offerAdded = this.offerAdded$.asObservable();

  constructor(
    private readonly menuService: MenuService,
    @Inject(CART_STORAGE) private readonly storage: Storage | null,
    private readonly zone: NgZone,
    // Offers are looked up lazily, so carts without offers never load (or need) the offer data.
    private readonly injector: Injector,
  ) {
    this.persistent = storage !== null;
    const v2 = this.read(V2_CART_STORAGE_KEY);
    const v1 = this.read(LEGACY_CART_STORAGE_KEY);
    const restored = restoreCart(this.read(CART_STORAGE_KEY), v2, v1);
    if (v2 !== null || v1 !== null) {
      // One-time migration: save as version 3, and only once that is saved, drop the older copies.
      this.commit(restored);
      if (this.persistent) {
        if (v2 !== null) {
          this.removeKey(V2_CART_STORAGE_KEY);
        }
        if (v1 !== null) {
          this.removeKey(LEGACY_CART_STORAGE_KEY);
        }
      }
    } else {
      this.state$.next(restored);
    }
    window.addEventListener('storage', this.onStorage);

    // Once the menu loads, drop saved entries that can't be priced for the cart's restaurant.
    this.menuService
      .getAllMenus()
      .pipe(take(1))
      .subscribe({
        next: (menu) => {
          this.menu = menu;
          this.revalidate();
        },
        error: () => undefined,
      });
    this.loadOffersFor(restored);
  }

  ngOnDestroy(): void {
    window.removeEventListener('storage', this.onStorage);
  }

  /** Saved entries (dishes and offers), including any the view could not price. */
  get lineCount(): number {
    const { lines, offers } = this.state$.value;
    return lines.length + offers.length;
  }

  get restaurantId(): string | null {
    return this.state$.value.restaurantId;
  }

  get hasItems(): boolean {
    const { lines, offers } = this.state$.value;
    return lines.length > 0 || offers.length > 0;
  }

  quantityOf(itemId: string): number {
    return this.state$.value.lines.find((line) => line.itemId === itemId)?.quantity ?? 0;
  }

  offerQuantityOf(offerId: string): number {
    return this.state$.value.offers.find((line) => line.offerId === offerId)?.quantity ?? 0;
  }

  /**
   * Adds up to `quantity` of a dish, never exceeding the per-dish limit. A dish from a
   * different restaurant than a non-empty cart is refused and the cart is left as is.
   */
  add(item: MenuItem, quantity = 1): AddToCartResult {
    const requested = Math.max(1, Math.floor(quantity));
    const itemRestaurantId = this.restaurantOf(item);
    const { restaurantId, lines, offers } = this.state$.value;
    if (this.hasItems && restaurantId !== itemRestaurantId) {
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
        offers,
      });
    }
    this.added$.next(result);
    return result;
  }

  /** Sets a dish already in the cart to a quantity between 1 and the limit. Use `remove` to take it out. */
  setQuantity(itemId: string, quantity: number): void {
    const { restaurantId, lines, offers } = this.state$.value;
    if (!lines.some((line) => line.itemId === itemId)) {
      return;
    }
    const value = clamp(quantity);
    this.commit({ restaurantId, lines: lines.map((line) => (line.itemId === itemId ? { ...line, quantity: value } : line)), offers });
  }

  remove(itemId: string): void {
    const { restaurantId, lines, offers } = this.state$.value;
    this.commitOrEmpty(restaurantId, lines.filter((line) => line.itemId !== itemId), offers);
  }

  /**
   * Adds up to `quantity` of an offer, never past its per-order limit. The offer is checked
   * against the loaded offers (when loaded) rather than trusted as given. With a non-empty
   * cart from another restaurant, a combo is refused with `conflict` (the UI asks before
   * switching) and a single-use offer is refused outright. The minimum spend is not checked
   * here: an offer whose minimum isn't met is kept, and shown as held, by the pricing.
   */
  addOffer(offer: Offer, quantity = 1): AddOfferResult {
    const requested = Math.max(1, Math.floor(quantity));
    const known = this.offers ? this.offers.find((o) => o.id === offer.id) : offer;
    if (!known || !isOffer(known) || !known.active) {
      return this.emitOffer({ offer, added: 0, quantity: this.offerQuantityOf(offer.id), limited: false, refused: 'unavailable' });
    }
    const { restaurantId, lines, offers } = this.state$.value;
    if (this.hasItems && restaurantId !== known.restaurantId) {
      return this.emitOffer(
        known.type === 'combo'
          ? {
              offer: known,
              added: 0,
              quantity: 0,
              limited: false,
              conflict: { cartRestaurantId: restaurantId as string, offerRestaurantId: known.restaurantId, requested },
            }
          : { offer: known, added: 0, quantity: 0, limited: false, refused: 'other-restaurant' },
      );
    }

    const current = this.offerQuantityOf(known.id);
    const next = Math.min(known.maxPerOrder, current + requested);
    const result: AddOfferResult = {
      offer: known,
      added: next - current,
      quantity: next,
      limited: current + requested > known.maxPerOrder,
    };
    if (result.added > 0) {
      this.commit({
        restaurantId: known.restaurantId,
        lines,
        offers: current
          ? offers.map((line) => (line.offerId === known.id ? { ...line, quantity: next } : line))
          : [...offers, { offerId: known.id, quantity: next }],
      });
      this.loadOffersFor(this.state$.value);
    }
    return this.emitOffer(result);
  }

  /** Sets an offer already in the cart to a quantity between 1 and its per-order limit (once the offers have loaded). */
  setOfferQuantity(offerId: string, quantity: number): void {
    const { restaurantId, lines, offers } = this.state$.value;
    const offer = this.offers?.find((o) => o.id === offerId);
    if (!offer || !offers.some((line) => line.offerId === offerId)) {
      return;
    }
    const value = clamp(quantity, offer.maxPerOrder);
    this.commit({ restaurantId, lines, offers: offers.map((line) => (line.offerId === offerId ? { ...line, quantity: value } : line)) });
  }

  removeOffer(offerId: string): void {
    const { restaurantId, lines, offers } = this.state$.value;
    this.commitOrEmpty(restaurantId, lines, offers.filter((line) => line.offerId !== offerId));
  }

  clear(): void {
    this.commit(EMPTY);
  }

  /**
   * The deliberate clear-and-switch step, called only after the customer confirms:
   * empties the cart (dishes and offers) and makes `restaurantId` the cart's restaurant.
   */
  switchRestaurant(restaurantId: string): void {
    this.commit({ restaurantId, lines: [], offers: [] });
  }

  dismissRemovedNotice(): void {
    this.removed$.next(0);
  }

  /** The restaurant a dish belongs to, taken from the loaded menu rather than the caller when possible. */
  private restaurantOf(item: MenuItem): string {
    return this.menu?.items.find((candidate) => candidate.id === item.id)?.restaurantId ?? item.restaurantId;
  }

  private emitOffer(result: AddOfferResult): AddOfferResult {
    this.offerAdded$.next(result);
    return result;
  }

  /** Active offers for pricing. A failed load prices offers as unknown (shown, never charged) but never deletes them. */
  private offerList$(): Observable<Offer[]> {
    return this.injector.get(OfferService).getOffers().pipe(catchError(() => of([])));
  }

  /** Loads the offers once the cart has one, then checks the cart against them. */
  private loadOffersFor(state: CartState): void {
    if (this.offersRequested || !state.offers.length) {
      return;
    }
    this.offersRequested = true;
    this.injector
      .get(OfferService)
      .getOffers()
      .pipe(take(1))
      .subscribe({
        next: (offers) => {
          this.offers = offers;
          this.revalidate();
        },
        // Tried again the next time an offer is added or restored.
        error: () => (this.offersRequested = false),
      });
  }

  private revalidate(): void {
    const { state, dropped } = this.validate(this.state$.value);
    if (dropped > 0) {
      this.removed$.next(dropped);
      this.commit(state);
    }
  }

  /**
   * Keeps only entries `priceCart` can price for the cart's restaurant (no-op until the menu
   * has loaded). Offers are judged only once the offer data has loaded, so a failed offer
   * load never deletes them.
   */
  private validate(state: CartState): { state: CartState; dropped: number } {
    if (!this.menu || (!state.lines.length && !state.offers.length)) {
      return { state, dropped: 0 };
    }
    const pricing = priceCart({
      restaurantId: state.restaurantId,
      lines: state.lines,
      offerLines: state.offers,
      menuItems: this.menu.items,
      offers: this.offers ?? [],
      fulfilment: 'delivery',
    });
    const rejectedIds = (kind: 'line' | 'offer') => new Set(pricing.rejected.filter((r) => r.kind === kind).map((r) => r.id));
    const badLines = rejectedIds('line');
    const badOffers = this.offers ? rejectedIds('offer') : new Set<string>();
    const lines = state.lines.filter((line) => !badLines.has(line.itemId));
    const offers = state.offers.filter((line) => !badOffers.has(line.offerId));
    return {
      state: lines.length || offers.length ? { restaurantId: state.restaurantId, lines, offers } : EMPTY,
      dropped: state.lines.length - lines.length + state.offers.length - offers.length,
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
      // Nothing to do: older copies are simply ignored once a version 3 cart exists.
    }
  }

  private commitOrEmpty(restaurantId: string | null, lines: CartLine[], offers: CartOfferLine[]): void {
    this.commit(lines.length || offers.length ? { restaurantId, lines, offers } : EMPTY);
  }

  private commit(state: CartState): void {
    this.state$.next(state);
    if (!this.storage) {
      return;
    }
    try {
      if (state.lines.length || state.offers.length) {
        this.storage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 3, ...state }));
      } else {
        this.storage.removeItem(CART_STORAGE_KEY);
      }
    } catch {
      this.persistent = false;
    }
  }
}
