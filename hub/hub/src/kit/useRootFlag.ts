import { useLayoutEffect } from 'react';

const owners = new Map<string, number>();

/** Portals share the document's insets until the last owner leaves. */
export function useRootFlag(name: `data-${string}`, active = true) {
  useLayoutEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const root = document.documentElement;
    const count = owners.get(name) ?? 0;
    if (!count) root.setAttribute(name, '');
    owners.set(name, count + 1);
    return () => {
      const remaining = owners.get(name)! - 1;
      if (remaining) owners.set(name, remaining);
      else {
        owners.delete(name);
        root.removeAttribute(name);
      }
    };
  }, [name, active]);
}
