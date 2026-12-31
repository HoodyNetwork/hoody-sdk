// Beside the panel a card has a place of its own height (parts/Desk.module.css), so that a short question is never hollow. A question
// with long words needs more: the place grows with the card that is on the screen, as far as the window goes. Where that is not enough
// the card is set tighter (`data-tight`), and only what is still higher scrolls, through the card and then on to the next (useStops.ts).
//
// The place changes only while the cards rest. Every card before the one on the screen is at least as high as the place, so a change on
// the way would move the top the scroll is heading for, by as much for each of them. Until then a long card is simply higher than its
// place, which moves nothing.
import { useLayoutEffect, type RefObject } from 'react';

const NEED = '--card-need';
const TIGHT = 'data-tight';
/** The card has a picture and takes more than a plain one. */
const PICTURE = 'data-picture';

const clear = (place: HTMLElement): void => {
  place.style.removeProperty(NEED);
  place.removeAttribute(TIGHT);
  place.removeAttribute(PICTURE);
};

/** `box`: the scroll area of the cards; its parent has the row they stand in. `at`: the place of the card that came to rest last, `id`:
 *  which card that is. `isResting`: it is still the one on the screen. */
export function useCardRoom(box: RefObject<HTMLElement | null>, isOn: boolean, at: number, id: string, isResting: boolean): void {
  useLayoutEffect(() => {
    const place = box.current?.parentElement;
    return isOn && place ? () => clear(place) : undefined;
  }, [box, isOn]);

  useLayoutEffect(() => {
    const el = box.current;
    const place = el?.parentElement;
    const slot = el?.children[at];
    if (!isOn || !isResting || !el || !place || !(slot instanceof HTMLElement)) return undefined;
    /** Gives the card the height it needs, and says whether it has it then. A slot is at least as high as its place, so what the card
     *  needs shows only in the ordinary one. */
    const fits = (): boolean => {
      place.style.removeProperty(NEED);
      const need = Math.ceil(slot.getBoundingClientRect().height);
      if (need <= el.clientHeight + 1) return true;
      place.style.setProperty(NEED, `${need}px`);
      return need <= el.clientHeight + 1;
    };
    const measure = (): void => {
      // One of ours has begun: the next rest measures again.
      if (el.hasAttribute('data-moving')) return;
      const { scrollTop } = el;
      const read = scrollTop - slot.offsetTop;
      clear(place);
      place.toggleAttribute(PICTURE, slot.querySelector(':scope > [data-feed-card]:not([data-plain])') !== null);
      if (!fits()) {
        place.setAttribute(TIGHT, '');
        fits();
      }
      // The cards before it have changed their height with the place: this one stays where it stood on the screen.
      const top = slot.offsetTop + read;
      if (el.scrollTop !== top) el.scrollTo({ top, behavior: 'instant' });
    };
    measure();
    if (!slot.firstElementChild || typeof ResizeObserver === 'undefined') return undefined;
    const sizes = new ResizeObserver(measure);
    sizes.observe(slot.firstElementChild);
    // Also the window: the card keeps its height when only the room for it changes.
    sizes.observe(place);
    // A movement that ends on the card it began on: what changed meanwhile is measured now.
    const moves = new MutationObserver(measure);
    moves.observe(el, { attributes: true, attributeFilter: ['data-moving'] });
    return () => { sizes.disconnect(); moves.disconnect(); };
  }, [box, isOn, at, id, isResting]);
}
