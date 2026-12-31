// Focus mode of a page that draws its own way out (kit FocusLine): the chrome is hidden (chrome.tsx), and Esc from anywhere on
// the page ends one thing at a time before it leaves. The page keeps its own state in place: this only hides.
import { useEffect, useRef } from 'react';
import { useInPageBox } from '@kit/pageBox';
import { useChromeHidden } from './chrome';
import { overlayOpen } from './keygate';

/** What Esc ends in Focus mode before Focus mode itself (a voice conversation), the newest first. */
const before: { current: () => void }[] = [];

/** While `on`, Esc in Focus mode runs this once instead of leaving. Outside Focus mode it changes nothing. A page in a tile
 *  has no say in the Focus mode of the page around it. */
export function useEscBeforeFocusEnds(asked: boolean, run: () => void): void {
  const boxed = useInPageBox();
  const on = asked && !boxed;
  const now = useRef(run);
  now.current = run;
  useEffect(() => {
    if (!on) return;
    before.push(now);
    return () => {
      const i = before.indexOf(now);
      if (i >= 0) before.splice(i, 1);
    };
  }, [on]);
}

/**
 * The shell hidden while `on`, and Esc from anywhere on the page, the message box included: first an open menu or dialog
 * (theirs), then what a part of the page said it ends first (useEscBeforeFocusEnds), then a selection of text, then Focus
 * mode. It never stops the one who answers, and the text in the box stays. In a tile it hides nothing and takes no Esc: the
 * page's own button ends it.
 */
export function useFocusMode(asked: boolean, leave: () => void): void {
  const boxed = useInPageBox();
  const on = asked && !boxed;
  useChromeHidden(on, leave, { ownWayOut: true });
  const out = useRef(leave);
  out.current = leave;
  useEffect(() => {
    if (!on) return;
    const onFirst = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || overlayOpen()) return;
      const first = before.at(-1);
      const marked = window.getSelection();
      if (first) first.current();
      else if (marked && !marked.isCollapsed && marked.toString() !== '') marked.removeAllRanges();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onLeave = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.shiftKey || e.isComposing || e.defaultPrevented || overlayOpen()) return;
      e.preventDefault();
      out.current();
    };
    window.addEventListener('keydown', onFirst, true);
    window.addEventListener('keydown', onLeave);
    return () => {
      window.removeEventListener('keydown', onFirst, true);
      window.removeEventListener('keydown', onLeave);
    };
  }, [on]);
}
