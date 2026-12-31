// `data-key-within` on a box: something inside it has the keyboard's focus ring (React Aria's data-focus-visible). For CSS that shows
// more of a row or a card then. Never `:has([data-focus-visible])` for it: with one such rule anywhere, every focus made the browser
// work out the style of the whole page anew (0.3 s on a phone).
//   <li {...keyWithin}>            or, on a box with an onFocus of its own, followKeys(e) in it
// The mark is written straight on the element: no draw. A box is watched only while the focus is in it, so a long list costs nothing.
// Not for a list whose field keeps the focus outside the box (aria-activedescendant): the ring in it is not seen.
import type { FocusEvent } from 'react';

const RING = '[data-focus-visible]';
const watched = new WeakSet<Element>();

/** From a focus that came into `box` until it leaves: the mark says what `:has([data-focus-visible])` would. */
export function followKeys({ currentTarget: box, target }: Pick<FocusEvent<HTMLElement>, 'currentTarget' | 'target'>): void {
  // React also tells of a focus in the box's own menu, which is drawn elsewhere: its leaving would never be heard here.
  if (watched.has(box) || !box.contains(target)) return;
  watched.add(box);
  const say = () => { box.toggleAttribute('data-key-within', box.querySelector(RING) !== null); };
  const stop = () => {
    watched.delete(box);
    watch.disconnect();
    box.removeEventListener('focusout', left);
    box.removeAttribute('data-key-within');
  };
  const left = (e: globalThis.FocusEvent) => { if (!(e.relatedTarget instanceof Node && box.contains(e.relatedTarget))) stop(); };
  // The ring comes and goes without a focus too (a key after a press), and a part that is taken out says nothing as it loses the focus.
  const watch = new MutationObserver(() => { if (box.contains(document.activeElement)) say(); else stop(); });
  watch.observe(box, { subtree: true, childList: true, attributeFilter: ['data-focus-visible'] });
  box.addEventListener('focusout', left);
  say();
}

export const keyWithin = { onFocus: followKeys };
