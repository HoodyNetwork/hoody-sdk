// Focus back to the page (its title, else the content area), on its own so the notice row and the soft-launch band can
// use it without the Ask dock and the top bar it imports (web-only) entering the terminal build (core-boot imports
// notices.tsx). AskDock.tsx re-exports it for its existing importers.
import { shownPageRoot } from './pageHost';

/** Move focus back to the page: its title, else the content area. */
export function focusPage(): void {
  const main = document.getElementById('hub-main');
  const h1 = shownPageRoot()?.querySelector<HTMLElement>('h1[data-hub-title]');
  (h1 ?? main)?.focus({ preventScroll: true });
}
