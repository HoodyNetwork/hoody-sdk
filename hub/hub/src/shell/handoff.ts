// The focus handoff on a resize or zoom: when the element that had focus in the shell goes (a tab the bar cut, the
// sidebar turning into the closed phone drawer, the drawer going away on a wide screen), focus moves to the first
// candidate that is drawn inside the viewport and is what a pointer at its centre would hit, never offscreen:
//   1. the same destination (a link to the same address) elsewhere in the nav (the sidebar or drawer, the tab bar;
//      never a link in the page);
//   2. the open drawer's Close button;
//   3. the tab bar's first tab;
//   4. the page (#hub-main, tabIndex -1).
// Focus that is still on a reachable element, that the person moved on, or that is on the page, is left alone.
import { useEffect, type RefObject } from 'react';

/** Whether the document has layout (a test DOM without one measures every box as 0 x 0). */
const laidOut = (): boolean => document.documentElement.getBoundingClientRect().width > 0;

/** Drawn, inside the viewport, not inert, and hit at its centre. Without layout: connected and not inert. */
export function reachable(el: Element | null): boolean {
  if (!(el instanceof HTMLElement) || !el.isConnected || el.closest('[inert]')) return false;
  if (!laidOut()) return true;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return false;
  // Where the document cannot hit-test (no layout), being drawn in the viewport is enough.
  if (typeof document.elementFromPoint !== 'function') return true;
  const hit = document.elementFromPoint(x, y);
  return hit === null ? false : el === hit || el.contains(hit);
}

/** The element focus goes to when `lost` (which had focus, with the address `href`) is gone; null: none needed. The
 *  drawer's Close counts only while the drawer is open (the shell's data-hub-overlay): a drawer sliding away on a
 *  resize still draws its Close for its exit, and focus put there falls to <body> when it unmounts. */
export function handoffTarget(shell: HTMLElement, href: string | null): HTMLElement | null {
  // The same destination in the nav only (the sidebar or drawer, the tab bar): a page's own link to the address is
  // the page's, never where a nav element's focus lands.
  if (href) {
    for (const a of shell.querySelectorAll('[data-hub-sidebar] a[href], [data-hub-tabbar] a[href]')) if (a.getAttribute('href') === href && reachable(a)) return a as HTMLElement;
  }
  const close = shell.hasAttribute('data-hub-overlay') ? shell.querySelector<HTMLElement>('[data-hub-drawer-close]') : null;
  if (reachable(close)) return close;
  const tab = shell.querySelector<HTMLElement>('[data-hub-tabbar] a[href]');
  if (reachable(tab)) return tab;
  return document.getElementById('hub-main');
}

/** How long after a resize the handoff keeps looking while the shell settles (a drawer sliding away, the tab bar
 *  coming in: motion on, and a slow machine, stretch it), frame by frame. */
export const HANDOFF_SETTLE_MS = 3000;

/** Watches the shell's focus and hands it off after a resize: from two frames on (the new tier and cut have drawn),
 *  each frame until the lost element is gone and a candidate other than the page is reachable, or HANDOFF_SETTLE_MS
 *  ran out (then the page, if the lost element is unreachable). A candidate covered by a part still moving (the
 *  sidebar's exit over the tab bar) is waited for, not passed over. `on` false: nothing is watched and a resize never
 *  moves focus (the default Hub: controller.ts). */
export function useFocusHandoff(shellRef: RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || !on) return;
    // Only the nav's own elements (the sidebar or drawer, the tab bar) are handed off: the page's focus is the page's.
    let had: HTMLElement | null = null;
    const onIn = (e: FocusEvent) => {
      const t = e.target;
      had = t instanceof HTMLElement && t.closest('[data-hub-sidebar], [data-hub-tabbar]') ? t : null;
    };
    let raf = 0;
    let until = 0;
    const check = () => {
      raf = 0;
      const lost = had;
      if (!lost) return;
      const now = document.activeElement;
      // Focus moved on by the person (elsewhere than the lost element or <body>): theirs.
      if (now && now !== document.body && now !== lost) return;
      const settling = performance.now() < until;
      if (reachable(lost)) {
        // Still drawn where it can be used: nothing to hand off yet (a part still moving may take it away).
        if (settling) raf = requestAnimationFrame(check);
        return;
      }
      const to = handoffTarget(shell, lost.getAttribute('href'));
      if (to && to.id === 'hub-main' && settling) {
        raf = requestAnimationFrame(check);
        return;
      }
      if (to && to !== lost) to.focus({ preventScroll: true });
    };
    const onResize = () => {
      cancelAnimationFrame(raf);
      until = performance.now() + HANDOFF_SETTLE_MS;
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(check);
      });
    };
    shell.addEventListener('focusin', onIn);
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      shell.removeEventListener('focusin', onIn);
      window.removeEventListener('resize', onResize);
    };
  }, [shellRef, on]);
}
