// A list that changes by itself stands still under the hand, so that a press opens what was aimed at.
// `pressed`: from the press to its click the list stays the very picture that was pressed (useAsPressed, Steady).
// `still`: a mouse is over it, a finger is down in it or the keyboard stands in it, until they leave or have not moved for CALM_MS.
// What a list does with it is its own matter; what changed meanwhile shows afterwards.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode, type SyntheticEvent } from 'react';
import s from './hold.module.css';

export const CALM_MS = 4000;
/** The click follows the release within this time, or none comes; after a finger it can take longer. */
const CLICK_MS = 120;
const TAP_MS = 400;
/** So often is looked whether the menu of a row is still open. */
const MENU_MS = 250;

/** A dialog or an opened menu belongs to a row, but does not stand in the list. */
const within = (e: SyntheticEvent) => e.currentTarget.contains(e.target as Node);

/** The link that was pressed. The page around a list can be drawn anew between press and click; another link can then stand at the same
 *  spot, and what was pressed still opens. Not kept in the list, which is a new one by then. */
let aimed: { href: string; x: number; y: number } | null = null;
const NEAR_PX = 12;
/** The link the click was meant for, when another stands under it now; null when it is gone. */
function meant(e: MouseEvent): HTMLElement | null | undefined {
  const at = aimed;
  aimed = null;
  if (!at || Math.hypot(e.clientX - at.x, e.clientY - at.y) > NEAR_PX) return undefined;
  if ((e.target as Element).closest('a[href]')?.getAttribute('href') === at.href) return undefined;
  return [...e.currentTarget.querySelectorAll<HTMLElement>('a[href]')].find((x) => x.getAttribute('href') === at.href) ?? null;
}

export function useHold() {
  const [still, setStill] = useState(false);
  const [pressed, setPressed] = useState(false);
  const calm = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const click = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const list = useRef<Element | null>(null);
  /** Stops waiting for the release of the press that is on. */
  const forget = useRef<(() => void) | undefined>(undefined);
  // A list that was out of sight (React Activity) comes back free: nothing lets go of it any more once its timers ended.
  useEffect(() => { setStill(false); setPressed(false); return () => { clearTimeout(calm.current); clearTimeout(click.current); forget.current?.(); }; }, []);
  const on = useMemo(() => {
    // The menu of a row lies over the page, so the mouse leaves the list for it; a row that moved then would take its open menu along.
    const free = () => { clearTimeout(calm.current); if (list.current?.querySelector('[aria-haspopup][aria-expanded="true"]')) calm.current = setTimeout(free, MENU_MS); else setStill(false); };
    const hold = (ms = CALM_MS) => { setStill(true); clearTimeout(calm.current); calm.current = setTimeout(free, ms); };
    const letGo = (ms: number) => { forget.current?.(); clearTimeout(click.current); click.current = setTimeout(() => setPressed(false), ms); };
    const press = (id: number, mouse: boolean, page: Document) => {
      forget.current?.();
      // Where the release lands does not matter: it can be outside, and what was pressed can be gone by then.
      const up = (e: globalThis.PointerEvent) => { if (e.pointerId !== id) return; letGo(mouse ? CLICK_MS : TAP_MS); if (!mouse) hold(TAP_MS); };
      // The finger scrolls, or the link is dragged: no click comes.
      const cancel = (e: globalThis.PointerEvent) => { if (e.pointerId !== id) return; aimed = null; letGo(0); };
      // A release that was never told: the button is up when the mouse moves again, or the window was left. A finger is always told.
      const move = (e: globalThis.PointerEvent) => { if (mouse && e.pointerId === id && e.buttons === 0) letGo(CLICK_MS); };
      const away = () => { if (mouse) letGo(0); };
      page.addEventListener('pointerup', up, true);
      page.addEventListener('pointercancel', cancel, true);
      page.addEventListener('pointermove', move, true);
      page.defaultView?.addEventListener('blur', away);
      forget.current = () => {
        forget.current = undefined;
        page.removeEventListener('pointerup', up, true);
        page.removeEventListener('pointercancel', cancel, true);
        page.removeEventListener('pointermove', move, true);
        page.defaultView?.removeEventListener('blur', away);
      };
    };
    const over = (e: PointerEvent) => { if (e.pointerType === 'mouse' && within(e)) hold(); };
    return {
      onPointerEnter: over,
      onPointerMove: over,
      // On the way down: the links in the list keep their presses to themselves. Another button opens the browser's own menu, no row.
      onPointerDownCapture: (e: PointerEvent) => {
        if (!within(e)) return;
        list.current = e.currentTarget;
        hold();
        aimed = null;
        // The middle button opens a link too, in a new tab. A text field is typed in: what it says is never kept back.
        if (e.button > 1 || (e.target as Element).closest('input, textarea, [contenteditable]')) return;
        const href = (e.target as Element).closest('a[href], button')?.getAttribute('href');
        if (href && e.button === 0) aimed = { href, x: e.clientX, y: e.clientY };
        clearTimeout(click.current);
        setPressed(true);
        press(e.pointerId, e.pointerType !== 'touch', e.currentTarget.ownerDocument);
      },
      // The click has its target: what it changes shows at once.
      onClickCapture: (e: MouseEvent) => {
        clearTimeout(click.current);
        forget.current?.();
        setPressed(false);
        // In a dialog or a menu that a row opened, a click is its own.
        const link = within(e) ? meant(e) : undefined;
        if (link === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        // With the keys that were held: they say where it opens, here or in a new tab.
        link?.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, view: window, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey }));
      },
      onPointerLeave: (e: PointerEvent) => { if (e.pointerType === 'mouse') free(); },
      // Whoever types is past the press: the list shows what the keys do at once. Ctrl and its like are held during a press.
      onKeyDownCapture: (e: KeyboardEvent) => { if (/^(Control|Meta|Shift|Alt)$/.test(e.key)) return; aimed = null; clearTimeout(click.current); setPressed(false); if (within(e)) { list.current = e.currentTarget; hold(); } },
      onFocus: (e: FocusEvent) => { if (within(e) && e.target.matches(':focus-visible')) hold(); },
    };
  }, []);
  return { still, pressed, on };
}

/** The picture as it is, or while `pressed` the one before. */
export function useAsPressed(picture: ReactElement, pressed: boolean): ReactElement {
  const last = useRef(picture);
  const shown = pressed ? last.current : picture;
  useLayoutEffect(() => { last.current = shown; });
  return shown;
}

/** Around a list that changes by itself and whose rows can be pressed: between press and click nothing in it changes. What the rows show
 *  has to come from their props. It takes no place of its own in the layout; around a `table`, which its pane sizes, it is a box that
 *  passes the size on. */
export function Steady({ table, children }: { table?: boolean; children: ReactNode }) {
  const { pressed, on } = useHold();
  return <div className={table ? s.table : s.none} {...on}>{useAsPressed(<>{children}</>, pressed)}</div>;
}
