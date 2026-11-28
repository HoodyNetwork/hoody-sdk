// Test helpers for the sign-in screens (Card.tsx): the card itself, apart from what stands around it on the page (the
// light / dark switch, the Hoody bar), and its two tabs.
import { act, fireEvent } from '@testing-library/react';

/** The card (Card.tsx marks its frame). */
export function signInCard(): HTMLElement {
  const el = document.querySelector<HTMLElement>('[data-signin-card]');
  if (!el) throw new Error('no sign-in card');
  return el;
}

/** The names of the buttons that can be reached in the card (a closed fold keeps its panel in the DOM, hidden). */
export const cardButtons = (): string[] =>
  Array.from(signInCard().querySelectorAll('button'))
    .filter((b) => !b.closest('[hidden]'))
    .map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim());

/** A tab of the card: the other state's is a button, the shown state's is text. */
export const cardTab = (id: 'sign-in' | 'sign-up'): HTMLElement | null => signInCard().querySelector<HTMLElement>(`[data-tab="${id}"]`);

/** Presses the card's other tab. */
export async function pressTab(id: 'sign-in' | 'sign-up'): Promise<void> {
  const tab = cardTab(id);
  if (!(tab instanceof HTMLButtonElement)) throw new Error(`the ${id} tab is not a button`);
  await act(async () => { fireEvent.click(tab); });
}

/** The Hoody bar's links on the public platform (SiteBar.tsx), written out here on purpose: a test compares the page
 *  with this list, never with the component's own table. */
export const PUBLIC_BAR: readonly (readonly [string, string])[] = [
  ['Hub', 'https://hub.hoody.com/'],
  ['SDK', 'https://sdk.hoody.com/'],
  ['CLI', 'https://cli.hoody.com/'],
  ['Native binary', 'https://install.hoody.com/'],
  ['Skills', 'https://hoody.com/SKILLS/'],
  ['Docs', 'https://docs.hoody.com/'],
  ['hoody.com', 'https://hoody.com/'],
];

/** Everything a person can use on the WHOLE page, not only in the card: every reachable button by name, every link
 *  by name and address, and the number of fields. A state that must offer no way to sign in lists exactly what it
 *  allows, so a control added anywhere on the page (beside the theme switch, in the bar) fails its test. */
export function pageControls(root: ParentNode = document): { buttons: string[]; links: (readonly [string, string])[]; fields: number } {
  const reachable = (el: Element) => !el.closest('[hidden], [inert]');
  const name = (el: Element) => (el.getAttribute('aria-label') || el.textContent || '').trim();
  return {
    buttons: Array.from(root.querySelectorAll('button, [role="button"]')).filter(reachable).map(name),
    links: Array.from(root.querySelectorAll('a[href], [role="link"]')).filter(reachable).map((a) => [name(a), a.getAttribute('href') ?? ''] as const),
    fields: Array.from(root.querySelectorAll('input, textarea, select, [contenteditable="true"]')).filter(reachable).length,
  };
}
