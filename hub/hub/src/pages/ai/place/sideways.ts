// The class of a row of words (Kinds.tsx, Inside.tsx). Where it is wider than the screen it scrolls sideways, in a browser only: the
// terminal gives a scrolling box all the height there is, and the list under it was a page further down.
import { hostEnv } from '@core';
import { joinedTabs } from '@kit';
import s from './place.module.css';

export const row = (): string => (hostEnv().browserPage === true ? `${s.inside} ${joinedTabs.row} ${s.sideways}` : s.inside!);
/** The class of one word: the open one is joined to the page under the row. */
export const word = `${s.insideItem} ${joinedTabs.tab}`;
/** What stands before the open word: a browser joins it to the page, a terminal has no ground to do that with. */
export const mark = (open: boolean): string => (open && hostEnv().browserPage !== true ? '▌' : '');
/** Between two words that a browser sets apart by their place. */
export const apart = (): string => (hostEnv().browserPage === true ? ' ' : ' · ');
