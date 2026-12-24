// The rail's More tools panel: a button that opens its rows in a panel drawn as the button's next sibling, fixed
// beside the rail at the button's height. Not a dialog: no focus trap, no inert, no containment; Tab goes from the
// button into the panel and on out of it. It closes on Escape (preventDefault, focus back on the button), on a pointer
// press outside the button and the panel (capture phase), when focus leaves both, when the nav's groups scroll, on
// navigation, and when the rail opens into the sidebar. The button toggles it (it is not "outside"). While open it is an
// open overlay (data-hub-overlay on the panel).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** The room kept above and below the panel: half of what .morePanel's max-block-size leaves (--sp-4). */
const EDGE = 8;

export interface RailPanel {
  open: boolean;
  /** The panel's top edge (px from the viewport's top): the button's, or higher so the panel ends inside the window. */
  top: number;
  toggle: () => void;
  button: RefObject<HTMLButtonElement | null>;
  panel: RefObject<HTMLDivElement | null>;
}

export function useRailPanel(on: boolean, path: string, scroller: RefObject<HTMLElement | null>): RailPanel {
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const shown = open && on;
  const toggle = useCallback(() => setOpen((v) => !v), []);
  // Navigation, or the rail going, closes it.
  const [at, setAt] = useState(path);
  if (at !== path) {
    setAt(path);
    if (open) setOpen(false);
  }
  if (!on && open) setOpen(false);
  // Drawn at the button's height, moved up when it would run past the window's end, so its last row is always in reach
  // (taller than the window: it scrolls, Sidebar.module.css .morePanel).
  useLayoutEffect(() => {
    if (!shown) return;
    const place = () => {
      const at = button.current?.getBoundingClientRect().top ?? 0;
      const height = panel.current?.getBoundingClientRect().height ?? 0;
      setTop(Math.min(at, Math.max(EDGE, window.innerHeight - height - EDGE)));
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [shown]);
  useEffect(() => {
    if (!shown) return;
    const inside = (t: EventTarget | null) => t instanceof Node && (!!panel.current?.contains(t) || !!button.current?.contains(t));
    const onDown = (e: PointerEvent) => {
      if (!inside(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    };
    const onFocus = (e: FocusEvent) => {
      if (!inside(e.target)) setOpen(false);
    };
    const onScroll = () => setOpen(false);
    const groups = scroller.current;
    document.addEventListener('pointerdown', onDown, true);
    // Capture: the panel's Escape comes before the shell's and the page's own.
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    groups?.addEventListener('scroll', onScroll);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus);
      groups?.removeEventListener('scroll', onScroll);
    };
  }, [shown, scroller]);
  return { open: shown, top, toggle, button, panel };
}
