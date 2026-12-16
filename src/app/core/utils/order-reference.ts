/** 32 unambiguous characters (no 0/O or 1/I), so each random byte maps to a symbol without bias. */
const SYMBOLS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Format: UB-YYYYMMDD-XXXX. */
export const ORDER_REFERENCE_PATTERN = /^UB-\d{8}-[A-Z0-9]{4}$/;

export type RandomFill = (bytes: Uint8Array) => Uint8Array;

const cryptoFill: RandomFill = (bytes) => crypto.getRandomValues(bytes);

/** Builds a reference from the local date and the browser's cryptographic random generator. */
export function generateOrderReference(date: Date = new Date(), fill: RandomFill = cryptoFill): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const bytes = fill(new Uint8Array(4));
  const suffix = Array.from(bytes, (b) => SYMBOLS[b % SYMBOLS.length]).join('');
  return `UB-${day}-${suffix}`;
}
