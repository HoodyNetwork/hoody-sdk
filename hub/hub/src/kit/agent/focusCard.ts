// Where the keyboard goes when a gate's card is brought to the person (it arrives, Show, a Bot that waits is opened, a
// sheet that closes because a gate arrived). Typed text must never decide, so it never goes to a button:
//   'field': the card's answer field, when that is the first thing to fill in (typing there writes the answer); else as 'card'.
//   'card': the card itself, which takes focus by script only. No key decides anything from here and plain letters do
//     nothing at all (swallowTyping), so "yes, but ..." neither allows the step nor runs a page's single keys.
// Y and N count once the person has moved to a button of the card (Tab, a click). A page's printed keys do nothing there either
// (shell/pageShortcuts.ts); its Esc, Page Up and Page Down and the shell's own (`?`, `g` and a letter) work.
import type { KeyboardEvent } from 'react';

const CONTROLS = 'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href]';
const WRITES = 'textarea, input:not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"])';

/** `scroll`: bring what takes the keyboard into view (else the caller scrolls). */
export function focusCard(wrap: HTMLElement, how: 'field' | 'card' = 'field', scroll = false): void {
  // Words kept from an answer that was not used (NotUsedCard) ask for nothing: that card itself, never the box they stand in.
  const waits = wrap.querySelector<HTMLElement>('[data-ask-gate]');
  const kept = waits ? null : wrap.querySelector<HTMLElement>('[data-not-used]');
  const card = waits ?? kept ?? wrap;
  if (how === 'field' && !kept) {
    // Links and a code block's Copy are not what the card asks for.
    const target = Array.from(card.querySelectorAll<HTMLElement>(CONTROLS)).find((el) => !el.closest('figure') && !el.matches('a[href]'));
    if (target?.matches(WRITES)) { target.focus({ preventScroll: !scroll }); return; }
  }
  if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '-1');
  card.focus({ preventScroll: !scroll });
}

/** The card's own keydown: a character typed while the card itself has the keyboard does nothing, here or on the page
 *  (the shell's and the pages' single keys leave a prevented key alone). Space still scrolls; Tab, Esc, Enter, arrows and
 *  keys with Ctrl, Alt or Cmd are as everywhere. */
export function swallowTyping(e: KeyboardEvent<HTMLElement>): void {
  if (e.target !== e.currentTarget || e.ctrlKey || e.altKey || e.metaKey) return;
  if ([...e.key].length === 1 && e.key !== ' ') e.preventDefault();
}
