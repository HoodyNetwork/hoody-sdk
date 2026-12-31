// The shell finds a switcher by a mark on its button (Alt+R, Alt+C, "choose a computer" on a page). The shared dropdown draws
// its button itself, so the mark is put on it from the element around it.
import { useCallback } from 'react';

export function useSwitchMark(kind: 'realm' | 'computer', keys: string) {
  return useCallback((el: HTMLElement | null) => {
    const button = el?.querySelector('button');
    button?.setAttribute('data-hub-switch', kind);
    button?.setAttribute('aria-keyshortcuts', keys);
  }, [kind, keys]);
}
