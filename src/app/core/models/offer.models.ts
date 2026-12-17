/**
 * Shape of `src/assets/data/offers.json`. Offers are sample promotions for the
 * Urban Bites demo. Every offer belongs to one restaurant and refers to that
 * restaurant's dishes by id only; names and normal prices come from the menu.
 * Amounts are whole Nepalese rupees.
 */
interface OfferBase {
  /** Unique across all offers. */
  id: string;
  restaurantId: string;
  title: string;
  description: string;
  /** Image base name in `assets/images/menu/`, with `-400.webp` and `-800.webp` variants. */
  image: string;
  /** Description of what the photo visibly shows. */
  imageAlt: string;
  /** Display order, starting at 1. */
  order: number;
  /** Inactive offers are kept in the file but never offered. */
  active: boolean;
}

/** One dish inside a combo. */
export interface ComboItem {
  itemId: string;
  quantity: number;
}

/** A fixed set of dishes sold together for one price. Does not count toward any minimum spend. */
export interface ComboOffer extends OfferBase {
  type: 'combo';
  /** Price of the whole combo. */
  price: number;
  /** Each dish appears once; `quantity` says how many. */
  items: ComboItem[];
  /** Most combos of this kind in one order. */
  maxPerOrder: number;
}

/** Buy one dish, get a second identical one free, once the minimum spend on normal dishes is met. */
export interface BogoOffer extends OfferBase {
  type: 'bogo';
  itemId: string;
  /** Normal (non-offer) food from this restaurant needed first, before delivery. */
  minSpend: number;
  maxPerOrder: 1;
}

/** One dish for NPR 1, once the minimum spend on normal dishes is met. */
export interface NprOneOffer extends OfferBase {
  type: 'npr-one';
  itemId: string;
  price: 1;
  /** Normal (non-offer) food from this restaurant needed first, before delivery. */
  minSpend: number;
  maxPerOrder: 1;
}

export type Offer = ComboOffer | BogoOffer | NprOneOffer;

/** Offer types in display order, with their section headings (homepage and restaurant pages). */
export const OFFER_TYPES: readonly { type: Offer['type']; heading: string }[] = [
  { type: 'combo', heading: 'Combo Deals' },
  { type: 'bogo', heading: 'Buy 1 Get 1 Free' },
  { type: 'npr-one', heading: 'NPR 1 Deals' },
];

export interface OfferData {
  /** States that the offers are demo data. */
  notice: string;
  offers: Offer[];
}
