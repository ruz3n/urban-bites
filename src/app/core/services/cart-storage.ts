import { InjectionToken } from '@angular/core';

/** LocalStorage when it can actually be written, otherwise null (e.g. some private modes). */
export const CART_STORAGE = new InjectionToken<Storage | null>('CART_STORAGE', {
  providedIn: 'root',
  factory: () => {
    try {
      const storage = window.localStorage;
      const probe = '__urban-bites-probe__';
      storage.setItem(probe, probe);
      storage.removeItem(probe);
      return storage;
    } catch {
      return null;
    }
  },
});
