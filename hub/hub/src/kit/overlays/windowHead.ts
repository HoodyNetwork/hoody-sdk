// A step inside a window that is about one thing of its own (setting up one provider) gives the window its head for as long as it
// stands there: the title, one line, its controls and the way back. The window then has one title, never two.
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type Dispatch, type ReactNode, type SetStateAction } from 'react';

export interface WindowHead {
  title: string;
  why?: string;
  /** On the scene's ground line (WindowHeading `figure`); without one the scene keeps its own drawing. */
  figure?: ReactNode;
  /** Before the title (Drawer `titleMark`). */
  mark?: ReactNode;
  /** Small controls beside the close button. */
  actions?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  /** Back waits (a send is under way). */
  locked?: boolean;
}

/** Set by the window around; null where there is none that takes a head (a page, an inline card, the terminal edition). */
export const WindowHeadSlot = createContext<Dispatch<SetStateAction<WindowHead | null>> | null>(null);

/** Gives `head` to the window around. False: no window took it, so the step draws its own. `id`: all that the figure, the mark and
 *  the controls are drawn from; a change of it, of the words or of `locked` gives the head anew. */
export function useWindowHead(id: string, head: WindowHead): boolean {
  const give = useContext(WindowHeadSlot);
  const now = useRef(head);
  // Before anybody can press: the same step can be about something else from one render to the next.
  useLayoutEffect(() => { now.current = head; });
  const { title, why, backLabel, locked } = head;
  const backs = head.onBack !== undefined;
  const { figure, mark, actions } = head;
  // The figure, the mark and the controls belong to `id`: they are drawn again with it, not with every render of the step.
  const drawn = useMemo(() => ({ figure, mark, actions }), [id]); // eslint-disable-line react-hooks/exhaustive-deps -- see above
  useLayoutEffect(() => {
    if (!give) return;
    const mine: WindowHead = { title, ...drawn, ...(why !== undefined ? { why } : {}), ...(backs ? { onBack: () => now.current.onBack?.() } : {}), ...(backLabel !== undefined ? { backLabel } : {}), ...(locked ? { locked } : {}) };
    give(mine);
    // Only its own: the step after it may have given the next one already.
    return () => give((cur) => (cur === mine ? null : cur));
  }, [give, title, why, backLabel, locked, backs, drawn]);
  return give !== null;
}
