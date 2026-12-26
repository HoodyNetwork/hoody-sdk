// Public hrefs of the Dashboards page, and the tiles of a dashboard that is Home: the only file other pages may import from
// this folder.
import { lazy } from 'react';
import type { OnHome } from './HomeTiles';

export const links = {
  list: '/dashboards',
  item: (id: string) => `/dashboards/${encodeURIComponent(id)}`,
} as const;

/** What the one host of Home's tiles hands to the place of each of them. Home makes it and gives it to both. */
export interface HomeTilesHands {
  read: () => OnHome | null;
  put: (next: OnHome | null) => void;
  subscribe: (told: () => void) => () => void;
}
export function homeTilesHands(): HomeTilesHands {
  let now: OnHome | null = null;
  const listeners = new Set<() => void>();
  return {
    read: () => now,
    put: (next) => { now = next; for (const l of [...listeners]) l(); },
    subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

/** Beside Home's screen, once, when its theme places tiles on it; and one tile in its place among the cards. Loaded on demand. */
export const HomeTiles = lazy(() => import('./HomeTiles').then((m) => ({ default: m.HomeTiles })));
export const HomeTile = lazy(() => import('./HomeTiles').then((m) => ({ default: m.HomeTile })));
