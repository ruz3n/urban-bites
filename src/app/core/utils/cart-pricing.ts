import { CART_RULES } from '../config/cart-rules';
import { CartLine, FulfilmentMethod } from '../models/cart.models';
import { MenuItem } from '../models/menu.models';
import { Offer } from '../models/offer.models';
import { isOffer } from './offer-validation';

/**
 * Promotional pricing for one restaurant's cart. Pure: everything it needs is passed in.
 *
 * Rules (approved):
 * - Normal dishes cost menu price × quantity and are the only purchases that count toward
 *   an offer's minimum spend ("qualifying subtotal"). Offers and delivery never count.
 * - Combo: offer price per combo, up to `maxPerOrder`; always applied.
 * - Buy 1 Get 1 Free: two of the dish for the price of one, once per order, once the minimum is met.
 * - NPR 1 deal: the dish for NPR 1, once per order, once the minimum is met.
 * - An offer whose minimum is not met is `held`: it is shown, never charged and never priced as a
 *   normal dish. It stays in the result until the caller removes it.
 * - Entries that cannot be priced safely are left out of every total and listed in `rejected`.
 */

/** One offer in the cart, as the cart will store it. */
export interface OfferLine {
  offerId: string;
  quantity: number;
}

export interface CartPricingInput {
  /** The cart's restaurant; every dish and offer must belong to it. */
  restaurantId: string | null;
  lines: CartLine[];
  offerLines: OfferLine[];
  /** The menu to price from (one restaurant's or all; other restaurants' dishes are refused). */
  menuItems: MenuItem[];
  offers: Offer[];
  fulfilment: FulfilmentMethod;
}

/** A normal dish, charged in full. */
export interface PricedLine {
  item: MenuItem;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/** A dish the customer receives through an offer. */
export interface PricedOfferItem {
  item: MenuItem;
  /** Units received in total, free ones included. */
  quantity: number;
  /** Units received free (Buy 1 Get 1 Free only). */
  free: number;
}

/** Why an offer is held: the minimum spend on normal dishes is not met yet. */
export interface OfferHold {
  reason: 'min-spend';
  minSpend: number;
  qualifyingSubtotal: number;
  shortfall: number;
}

export interface PricedOffer {
  offer: Offer;
  quantity: number;
  items: PricedOfferItem[];
  /** What the received dishes cost at menu prices. */
  regularValue: number;
  /** What the offer costs once applied. Informational while held. */
  offerPrice: number;
  status: 'applied' | 'held';
  /** What is actually charged: `offerPrice` when applied, 0 when held. */
  charged: number;
  /** `regularValue - offerPrice` when applied, 0 when held. */
  discount: number;
  /** Set only when held. */
  hold: OfferHold | null;
}

export type RejectionReason =
  | 'unknown-item'
  | 'unknown-offer'
  | 'invalid-offer'
  | 'inactive-offer'
  | 'wrong-restaurant'
  | 'invalid-price'
  | 'invalid-quantity'
  | 'over-limit'
  | 'duplicate';

export interface RejectedEntry {
  kind: 'line' | 'offer';
  /** The dish or offer id as given. */
  id: string;
  reason: RejectionReason;
}

export interface CartPricing {
  restaurantId: string | null;
  lines: PricedLine[];
  offers: PricedOffer[];
  /** Normal dishes only. */
  itemSubtotal: number;
  /** What counts toward minimum spends: normal dishes only, before delivery. */
  qualifyingSubtotal: number;
  /** Sum charged for applied offers. */
  offerSubtotal: number;
  /** itemSubtotal + offerSubtotal. */
  subtotal: number;
  /** Savings on applied offers. */
  discount: number;
  fulfilment: FulfilmentMethod;
  /** The fee for the method, or 0 when nothing is charged. */
  deliveryFee: number;
  /** subtotal + deliveryFee. */
  total: number;
  hasHeldOffers: boolean;
  /** Entries left out of every total. A result with any must not be checked out. */
  rejected: RejectedEntry[];
}

const isQuantity = (q: unknown): q is number => Number.isInteger(q) && (q as number) > 0;
const isPrice = (p: unknown): p is number => Number.isInteger(p) && (p as number) > 0;

export function priceCart(input: CartPricingInput): CartPricing {
  const { restaurantId, menuItems, fulfilment } = input;
  const rejected: RejectedEntry[] = [];
  const findItem = (id: string) => menuItems.find((item) => item.id === id);

  /** The dish if it can be priced for this restaurant, otherwise the reason it cannot. */
  const checkItem = (id: string): MenuItem | RejectionReason => {
    const item = findItem(id);
    if (!item) {
      return 'unknown-item';
    }
    if (item.restaurantId !== restaurantId) {
      return 'wrong-restaurant';
    }
    return isPrice(item.price) ? item : 'invalid-price';
  };

  const lines: PricedLine[] = [];
  const seenItems = new Set<string>();
  for (const { itemId, quantity } of input.lines) {
    const reject = (reason: RejectionReason) => rejected.push({ kind: 'line', id: itemId, reason });
    if (seenItems.has(itemId)) {
      reject('duplicate');
      continue;
    }
    seenItems.add(itemId);
    if (!isQuantity(quantity)) {
      reject('invalid-quantity');
      continue;
    }
    if (quantity > CART_RULES.maxQuantityPerItem) {
      reject('over-limit');
      continue;
    }
    const item = checkItem(itemId);
    if (typeof item === 'string') {
      reject(item);
      continue;
    }
    lines.push({ item, quantity, unitPrice: item.price, lineTotal: item.price * quantity });
  }

  const itemSubtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const qualifyingSubtotal = itemSubtotal;

  const offers: PricedOffer[] = [];
  const seenOffers = new Set<string>();
  for (const { offerId, quantity } of input.offerLines) {
    const reject = (reason: RejectionReason) => rejected.push({ kind: 'offer', id: offerId, reason });
    if (seenOffers.has(offerId)) {
      reject('duplicate');
      continue;
    }
    seenOffers.add(offerId);
    const matches = input.offers.filter((o) => o.id === offerId);
    if (!matches.length) {
      reject('unknown-offer');
      continue;
    }
    const offer = matches[0];
    if (matches.length > 1 || !isOffer(offer)) {
      reject('invalid-offer');
      continue;
    }
    if (!offer.active) {
      reject('inactive-offer');
      continue;
    }
    if (offer.restaurantId !== restaurantId) {
      reject('wrong-restaurant');
      continue;
    }
    if (!isQuantity(quantity)) {
      reject('invalid-quantity');
      continue;
    }
    if (quantity > offer.maxPerOrder) {
      reject('over-limit');
      continue;
    }

    const refs = offer.type === 'combo' ? offer.items : [{ itemId: offer.itemId, quantity: 1 }];
    const checked = refs.map((ref) => ({ ref, item: checkItem(ref.itemId) }));
    const bad = checked.find((c) => typeof c.item === 'string');
    if (bad) {
      reject(bad.item as RejectionReason);
      continue;
    }
    const resolved = checked.map((c) => ({ item: c.item as MenuItem, perOffer: c.ref.quantity }));

    let items: PricedOfferItem[];
    let regularValue: number;
    let offerPrice: number;
    if (offer.type === 'bogo') {
      const { item } = resolved[0];
      items = [{ item, quantity: 2 * quantity, free: quantity }];
      regularValue = 2 * item.price * quantity;
      offerPrice = item.price * quantity;
    } else {
      items = resolved.map(({ item, perOffer }) => ({ item, quantity: perOffer * quantity, free: 0 }));
      regularValue = resolved.reduce((sum, { item, perOffer }) => sum + item.price * perOffer, 0) * quantity;
      offerPrice = offer.price * quantity;
    }
    if (offerPrice > regularValue) {
      // An "offer" dearer than the dishes themselves is a data error, not a saving.
      reject('invalid-offer');
      continue;
    }

    const minSpend = offer.type === 'combo' ? 0 : offer.minSpend;
    const hold: OfferHold | null =
      qualifyingSubtotal >= minSpend
        ? null
        : { reason: 'min-spend', minSpend, qualifyingSubtotal, shortfall: minSpend - qualifyingSubtotal };
    offers.push({
      offer,
      quantity,
      items,
      regularValue,
      offerPrice,
      status: hold ? 'held' : 'applied',
      charged: hold ? 0 : offerPrice,
      discount: hold ? 0 : regularValue - offerPrice,
      hold,
    });
  }

  const offerSubtotal = offers.reduce((sum, o) => sum + o.charged, 0);
  const subtotal = itemSubtotal + offerSubtotal;
  const charging = lines.length > 0 || offers.some((o) => o.status === 'applied');
  const deliveryFee = charging ? (fulfilment === 'delivery' ? CART_RULES.deliveryFee : CART_RULES.pickupFee) : 0;
  return {
    restaurantId,
    lines,
    offers,
    itemSubtotal,
    qualifyingSubtotal,
    offerSubtotal,
    subtotal,
    discount: offers.reduce((sum, o) => sum + o.discount, 0),
    fulfilment,
    deliveryFee,
    total: subtotal + deliveryFee,
    hasHeldOffers: offers.some((o) => o.status === 'held'),
    rejected,
  };
}
