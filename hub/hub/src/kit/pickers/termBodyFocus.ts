// The focus of a terminal body that draws its list with the terminal's own boxes (ModelPickBody.term.tsx). Terminal only, with
// no web twin (never imported by web code, as termStop.tsx): what both sides have is in pickerFocus.web.ts and its sibling.
import { useEffect, useRef } from 'react';
import { useFocusControl, useFocusedNode, type BoxRenderable } from '@term/kit';
import { stopGone, stopIdOf } from './termStop';

/** Deferred moves of the pickers still trying (pickerFocus.web.term.ts counts them): a restore that owns the focus it moves is
 *  on its way, and no keeper moves the focus meanwhile. */
export const moves = { pending: 0 };

interface BoxRef {
  readonly current: BoxRenderable | null;
}
const inBox = (node: BoxRenderable, box: BoxRenderable | null): boolean => {
  if (box === null) return false;
  for (let n: unknown = node; n; n = (n as { parent?: unknown }).parent) if (n === box) return true;
  return false;
};

/** The keeper of such a body: it has no root element to read. When the control that had the focus leaves and nothing took the
 *  focus, an option drawn again elsewhere gets it back, else the heading: the focus scope would hand it to the nearest control,
 *  often a model, and Enter would choose that one. `rootRef`: the body's outer box. `ownRefs`: the parts that move the focus
 *  themselves when one of their controls leaves (the filters, the setup step), left alone while they are drawn. `headingId`: the
 *  id the heading passes to the focus scope. */
export const useBodyFocusKeeper = (rootRef: BoxRef, ownRefs: readonly BoxRef[], headingId: string): void => {
  const focus = useFocusControl();
  /** The control in the body that has the focus, and the part of `ownRefs` it is in. */
  const was = useRef<{ node: BoxRenderable; own: BoxRenderable | null } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useFocusedNode((node) => {
    if (node) {
      const own = ownRefs.map((r) => r.current).find((part) => part !== null && inBox(node, part)) ?? null;
      was.current = inBox(node, rootRef.current) ? { node, own } : null;
      return;
    }
    const left = was.current;
    was.current = null;
    if (left === null) return;
    // In a microtask, and not while another restore is on its way: as in useRowFocusKeeper (pickerFocus.web.term.ts). A control
    // that is still drawn only gave the focus up (it turned off, or the focus was taken away on purpose).
    queueMicrotask(() => {
      const root = rootRef.current;
      if (!alive.current || root === null || focus.current() !== null || moves.pending > 0) return;
      if (inBox(left.node, root) && !stopGone(left.node)) return;
      if (left.own !== null && inBox(left.own, root)) return;
      const id = stopIdOf(left.node);
      if (id === undefined || !focus.focusDomId(id)) focus.focusDomId(headingId);
    });
  });
};
