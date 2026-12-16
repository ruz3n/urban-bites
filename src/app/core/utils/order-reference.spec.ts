import { ORDER_REFERENCE_PATTERN, generateOrderReference } from './order-reference';

describe('generateOrderReference', () => {
  it('uses UB-YYYYMMDD-XXXX with the local date', () => {
    const fixed = (bytes: Uint8Array) => bytes.fill(0);
    expect(generateOrderReference(new Date(2026, 11, 4, 23, 59), fixed)).toBe('UB-20261204-2222');
  });

  it('maps random bytes onto unambiguous characters only', () => {
    const ref = generateOrderReference(new Date(2026, 0, 1), (b) => {
      b.set([31, 32, 255, 9]);
      return b;
    });
    expect(ref).toBe('UB-20260101-Z2ZB');
    expect(ref).toMatch(ORDER_REFERENCE_PATTERN);
    expect(ref.slice(-4)).not.toMatch(/[01IO]/);
  });

  it('uses the browser crypto generator by default', () => {
    const spy = spyOn(crypto, 'getRandomValues').and.callThrough();
    const ref = generateOrderReference();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(ref).toMatch(ORDER_REFERENCE_PATTERN);
  });
});
