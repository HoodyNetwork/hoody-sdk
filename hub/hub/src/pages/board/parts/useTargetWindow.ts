import { useSearchParam } from '@kit';
import { useState } from 'react';

/** Keep the object captured at the press. A pasted link has only local Board and tile
 * keys, so it waits for the same target to be available. No form data goes into a link. */
export function useTargetWindow<T>(
  name: string,
  read: (keys: readonly string[]) => T | null,
): [T | null, (target: T | null, ...keys: string[]) => void] {
  const [win, setWin] = useSearchParam('win');
  const [snapshot, setSnapshot] = useState<{ address: string; value: T } | null>(null);
  const matches = win === name || win?.startsWith(name + '.');
  const value = win && matches
    ? snapshot?.address === win ? snapshot.value : read(win.split('.').slice(1))
    : null;
  if (win && value !== null && snapshot?.address !== win) setSnapshot({ address: win, value });
  const [previous, remember] = useState(win);
  if (previous !== win) {
    remember(win);
    if (!matches && snapshot) setSnapshot(null);
  }

  return [value, (target, ...keys) => {
    if (target === null) {
      if (matches) setWin(undefined, { replace: true, keepScroll: true, gone: true });
      return;
    }
    // Editing a draft on a short link must not navigate on each keystroke.
    const address = matches && win ? win : [name, ...keys].join('.');
    setSnapshot({ address, value: target });
    if (address !== win) setWin(address, { keepScroll: true });
  }];
}
