// Persist only the question and its subject. The component that owns the
// question resolves the row again and retains its original send and guards.
import { useSearchParam } from '@kit';
import { useEffect, useRef } from 'react';

export function useQuestionAddress(prefix: string, active: string | null, restore: (key: string) => boolean, close: () => void) {
  const [win, setWin] = useSearchParam('win');
  const target = win?.startsWith(prefix) ? win.slice(prefix.length) : null;
  const previous = useRef<string | null>(null);
  const restored = useRef<string | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = active;
    if (before !== active) {
      if (active && target !== active) setWin(prefix + active, { keepScroll: true });
      if (!active && target === before) setWin(undefined, { replace: true, keepScroll: true });
      restored.current = target;
      return;
    }
    if (target === restored.current) return;
    if (active) {
      restored.current = target;
      if (target !== active) close();
    } else if (!target || restore(target)) {
      restored.current = target;
    }
  });
}

/** Back closes a question on a live hold. A link by itself cannot stand in
 * for that sender's captured version of the hold. */
export function useHeldQuestion(name: string, shown: boolean, close: () => void) {
  useQuestionAddress('files-stop-', shown ? name : null, () => false, close);
}
