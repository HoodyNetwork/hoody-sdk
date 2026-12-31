// The skin the page has now (shell/looks.ts SKINS). Every look draws the same signs (HandSign); a skin changes frames and heads.
import { hostEnv } from '@core';
import { useSyncExternalStore } from 'react';

const NAMES = ['ink', 'precise', 'objects', 'tonal'] as const;
export type Skin = (typeof NAMES)[number];

// One observer for every reader on the page: the shell sets the mark on <html> (shell/prefs.ts).
const readers = new Set<() => void>();

function read(): Skin | undefined {
  // The terminal has a document too, and reading it there fails: a skin is of the web.
  if (hostEnv().browserPage !== true || typeof document === 'undefined') return undefined;
  const name = document.documentElement.getAttribute('data-hx-skin');
  return NAMES.find((n) => n === name);
}

let watch: MutationObserver | null = null;
function subscribe(reader: () => void): () => void {
  readers.add(reader);
  if (!watch && hostEnv().browserPage === true && typeof document !== 'undefined' && typeof MutationObserver === 'function') {
    watch = new MutationObserver(() => { for (const r of [...readers]) r(); });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-hx-skin'] });
  }
  return () => {
    readers.delete(reader);
    if (readers.size > 0) return;
    watch?.disconnect();
    watch = null;
  };
}
const none = () => undefined;

/** The skin drawn now, followed; undefined without one. */
export function useSkin(): Skin | undefined {
  return useSyncExternalStore(subscribe, read, none);
}
