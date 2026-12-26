// The terminal side of the pickers, shared by PickerPanel.term and ModelListbox.term (never imported by web code).
import { useLayoutEffect, useMemo, type ReactNode } from 'react';
import { Box, isPressKey, useFocusChange, useFocusable, type Focusable, type Key } from '../../term/prim';
import { mergeRefs, useSem, type Sem } from '../../term/prim/semantics';
import type { BoxRenderable } from '../../term/prim/otui';

/** The web ids of the stops drawn now, by their nodes: what the document knows on the web. */
const drawn = new Map<BoxRenderable, string>();
/** The web id of the stop drawn as `node`, kept for a node that was just removed (pickerFocus.web.term.ts asks then). */
const ids = new WeakMap<BoxRenderable, string>();
export const stopIdOf = (node: BoxRenderable): string | undefined => ids.get(node);
export const stopDrawn = (domId: string): boolean => [...drawn.values()].includes(domId);
/** The stop drawn as `node` was removed (its node may not be destroyed yet). */
export const stopGone = (node: BoxRenderable): boolean => ids.has(node) && !drawn.has(node);

/** One keyboard stop (a row or a fold toggle): focusable, roving (`tabStop` only on the active stop), its keys in the
 *  web's order: `onKey` first (Enter in multi mode confirms rather than ticks), then Enter / Space press. A click
 *  presses. A disabled stop takes no focus and no press. `domId`: the id the web's row has (focusDomId finds it). */
export function StopBox({ domId, handle, disabled, tabStop, onPress, onKey, onFocusChange, sem, children }: {
  domId?: string; handle: { current: Focusable | null }; disabled?: boolean; tabStop: boolean; onPress: () => void; onKey: (k: Key) => boolean;
  onFocusChange: (f: boolean) => void; sem: Sem; children: (focused: boolean) => ReactNode;
}) {
  const f = useFocusable({
    disabled,
    tabStop,
    domId,
    onKey: (k) => {
      if (onKey(k)) { k.preventDefault?.(); return true; }
      if (isPressKey(k)) { k.preventDefault?.(); onPress(); return true; }
      return false;
    },
  });
  handle.current = f;
  const nodeRef = f.ref;
  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (!node || domId === undefined) return;
    drawn.set(node, domId);
    ids.set(node, domId);
    return () => { drawn.delete(node); };
  }, [nodeRef, domId]);
  useFocusChange(f.focused, onFocusChange);
  const semRef = useSem(sem, { role: sem.role ?? 'button', disabled, focus: f });
  const ref = useMemo(() => mergeRefs<BoxRenderable>(f.ref, semRef), [f.ref, semRef]);
  return (
    <Box boxRef={ref} dir="column" shrink={0} onPress={() => { if (disabled) return; f.focus(); onPress(); }}>
      {children(f.focused)}
    </Box>
  );
}
