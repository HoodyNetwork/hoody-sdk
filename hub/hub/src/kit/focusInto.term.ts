// The terminal sibling of focusInto.ts: the first control drawn inside the box takes the focus, through the focus
// scope (which also brings it into view). A control registers with the scope after its commit, so the move is asked
// after this tick and once or twice more while the box has no control yet. The hook is called inside the layer that
// holds the box (a drawer has its own focus scope).
import { useCallback, useEffect, useRef } from 'react';
import type * as Web from './focusInto';
import { useFocusControl, type FocusControl } from '@term/kit';

type Node = NonNullable<Parameters<FocusControl['focusFirst']>[0]>;
const TRIES = [0, 30, 120, 300];

export const useFocusInto: typeof Web.useFocusInto = () => {
  const focus = useFocusControl();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return useCallback((box) => {
    const el = box as unknown as { __node?: () => Node | null } | null;
    if (!el || typeof el.__node !== 'function') return;
    const go = (n: number): void => {
      setTimeout(() => {
        if (!alive.current) return;
        const node = el.__node!();
        if (node && focus.focusFirst(node, 'asked')) return;
        if (n + 1 < TRIES.length) go(n + 1);
      }, TRIES[n]);
    };
    go(0);
  }, [focus]);
};
