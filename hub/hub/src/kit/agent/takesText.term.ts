// takesText in the terminal: there are no DOM elements, and the window never loses focus to another app the Hub can see.
// useEditing keeps the shared rule's purpose (an arriving gate never takes focus from where the person is working) in its
// safe direction: while the focus is anywhere inside the host it counts as editing, so a gate there never pulls focus; the
// card's own guards (letters count on its buttons only, arming window) still apply when the person moves to it.
import { useCallback, useState } from 'react';
import type * as Web from './takesText';

/** Terminal takesText — check whether the current input target accepts text. */
export const takesText: typeof Web.takesText = () => false;
/** Terminal keyboardInUse — the terminal card asks its focus scope instead (GateCard.term.tsx). */
export const keyboardInUse: typeof Web.keyboardInUse = () => false;
export const windowLeft: typeof Web.windowLeft = () => false;
/** Terminal useEditing — track whether focus should stay with the current editor. */
export const useEditing: typeof Web.useEditing = () => {
  const [editing, setEditing] = useState(false);
  const onFocus = useCallback(() => setEditing(true), []);
  const onBlur = useCallback(() => setEditing(false), []);
  return { editing, onFocus, onBlur };
};
