import { Routes } from '@angular/router';

/**
 * Returns true when a top-level path can be navigated to with the given
 * router configuration. The root path ('/' or '') is always available.
 *
 * Used so navigation only renders links whose routes actually exist,
 * avoiding dead links while pages are built phase by phase.
 */
export function isRouteAvailable(config: Routes, path: string): boolean {
  const segment = path.replace(/^\/+/, '').split('/')[0];
  if (segment === '') {
    return true;
  }
  return config.some((route) => route.path === segment);
}
