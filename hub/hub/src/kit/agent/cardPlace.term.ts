// cardPlace in the terminal. A terminal has no keyboard that slides over the page and no two answers cut at a window's edge: one line
// of the waiting card in view is enough, and nothing listens for presses. Its logs bring a card into view themselves
// (SessionView.term.tsx, activityScroll.term.ts), so what measures a card on the page answers "nothing to move" here.
import type * as Web from './cardPlace';

export { CARD_GAP, cardPlace } from './cardPlace.pure';

export const cardSettles: typeof Web.cardSettles = () => () => false;
export const writingInCard: typeof Web.writingInCard = () => false;
export const keepCardControl: typeof Web.keepCardControl = () => null;
export const answerEdge: typeof Web.answerEdge = () => undefined;
export const answersSeen: typeof Web.answersSeen = () => true;
export const watchCardInput: typeof Web.watchCardInput = () => () => {};
export const cardPlaceIn: typeof Web.cardPlaceIn = () => null;
export const bringCard: typeof Web.bringCard = () => {};
