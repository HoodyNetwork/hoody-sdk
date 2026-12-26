// Where focus goes when the control holding it disappears: a Home header control the person can see now. The wide
// header buttons hide on phones, where the header's More menu holds the same actions.
import { hostEnv } from '@core';

export function visibleHeaderControl(prefer?: string): HTMLElement | null {
  // Without layout (no box anywhere, as in a test DOM) every control counts as shown.
  const laidOut = document.documentElement.getClientRects().length > 0;
  const shown = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel)).find((b) => !laidOut || b.getClientRects().length > 0) ?? null;
  return (prefer ? shown(prefer) : null) ?? shown('[data-home-header] button');
}

/** Whether the keyboard's place is in something `selector` names. Never in a terminal. */
export function focusIn(selector: string): boolean {
  return hostEnv().browserPage === true && !!document.activeElement?.closest(selector);
}

/** The shown page's title (it takes the focus from code): the place beside a header control that went after its press.
 *  Never the title of a page the shell keeps loaded but hidden. None in a terminal. */
export function pageTitle(): HTMLElement | undefined {
  const titles = hostEnv().browserPage === true ? document.querySelectorAll<HTMLElement>('h1[data-hub-title]') : [];
  return Array.from(titles).find((h1) => !h1.closest('[data-hub-page-hidden]'));
}
