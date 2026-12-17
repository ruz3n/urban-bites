import { Offer } from '../models/offer.models';

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isPositiveWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

/** Shape check for one offer record; a record that fails it is never offered. */
export function isOffer(v: unknown): v is Offer {
  const o = v as Offer;
  if (!o || !isText(o.id) || !isText(o.restaurantId) || !isText(o.title) || !isText(o.description) ||
    !isText(o.image) || !isText(o.imageAlt) || !Number.isInteger(o.order) || typeof o.active !== 'boolean') {
    return false;
  }
  switch (o.type) {
    case 'combo':
      return isPositiveWhole(o.price) && isPositiveWhole(o.maxPerOrder) && Array.isArray(o.items) && o.items.length > 0 &&
        o.items.every((i) => !!i && isText(i.itemId) && isPositiveWhole(i.quantity)) &&
        new Set(o.items.map((i) => i.itemId)).size === o.items.length;
    case 'bogo':
      return isText(o.itemId) && isPositiveWhole(o.minSpend) && o.maxPerOrder === 1;
    case 'npr-one':
      return isText(o.itemId) && o.price === 1 && isPositiveWhole(o.minSpend) && o.maxPerOrder === 1;
    default:
      return false;
  }
}
