// The Hub's light or dark look as the shell sets it on <html data-hx-theme>, for the note's frame.
import { useSyncExternalStore } from 'react';

const root = () => (typeof document === 'undefined' ? null : document.documentElement);
export const readHubScheme = (): 'light' | 'dark' => (root()?.getAttribute('data-hx-theme') === 'dark' ? 'dark' : 'light');

function subscribe(changed: () => void): () => void {
  const el = root();
  if (!el || typeof MutationObserver === 'undefined') return () => undefined;
  const eye = new MutationObserver(changed);
  eye.observe(el, { attributes: true, attributeFilter: ['data-hx-theme'] });
  return () => eye.disconnect();
}

export const useHubScheme = (): 'light' | 'dark' => useSyncExternalStore(subscribe, readHubScheme,() => 'light');
