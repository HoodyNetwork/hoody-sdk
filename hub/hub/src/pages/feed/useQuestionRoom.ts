// On a phone the answers of a card stay in sight without a swipe. Where the question and its answers together need more height than
// there is, the question gets what the answers leave and scrolls in itself (parts/Run.module.css `data-scrolls`). It always keeps
// LEAST: with so many answers that even this does not fit, the card is higher than its room and one scrolls through it, as before.
import { useLayoutEffect, type RefObject } from 'react';

const MOST = '--question-most';
const SCROLLS = 'data-scrolls';
/** Two lines of a question. */
const LEAST = 72;

const free = (words: HTMLElement): void => {
  words.style.removeProperty(MOST);
  words.removeAttribute(SCROLLS);
};

/** How high the question may be; null: as high as it is. */
export const questionRoom = ({ area, card, words }: { area: number; card: number; words: number }): number | null =>
  (area <= 0 || card <= area ? null : Math.max(LEAST, Math.floor(area - (card - words))));

/** `box`: the scroll area of the cards. `at`: the place of the card on the screen, `id`: which card that is. */
export function useQuestionRoom(box: RefObject<HTMLElement | null>, isOn: boolean, at: number, id: string): void {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || isOn) return;
    el.querySelectorAll<HTMLElement>(`[${SCROLLS}]`).forEach(free);
  }, [box, isOn]);

  useLayoutEffect(() => {
    const el = box.current;
    const slot = el?.children[at];
    const card = slot?.querySelector<HTMLElement>(':scope > [data-feed-card]');
    const words = card?.querySelector('[data-feed-question]')?.parentElement?.parentElement;
    if (!isOn || !el || !card || !words || words.parentElement !== card) return undefined;
    const measure = (): void => {
      // A card on its way keeps its height: the next look comes when it rests.
      if (el.hasAttribute('data-moving')) return;
      const read = words.scrollTop;
      free(words);
      // Two versions share the height themselves, and while somebody writes the field has it.
      if (card.hasAttribute('data-writing') || !card.querySelector('[data-feed-answers]:not([data-versions])')) return;
      const most = questionRoom({ area: el.clientHeight - (card.offsetTop - (slot as HTMLElement).offsetTop), card: card.offsetHeight, words: words.offsetHeight });
      if (most === null || most >= words.offsetHeight) return;
      words.style.setProperty(MOST, `${most}px`);
      words.setAttribute(SCROLLS, '');
      words.scrollTop = read;
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    sizes.observe(card);
    // After an answer the next card is the current one while it still comes in: it is measured when it rests.
    const moves = new MutationObserver(measure);
    moves.observe(el, { attributes: true, attributeFilter: ['data-moving'] });
    return () => { sizes.disconnect(); moves.disconnect(); };
  }, [box, isOn, at, id]);
}
