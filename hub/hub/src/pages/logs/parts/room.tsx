// Where a state stands in the list area, and the room between the page's controls and its list. A web page scrolls
// and spaces its blocks itself, so it adds no rows and centres a small state; the terminal sibling (room.term.tsx)
// draws a state at the kit's own measure.
import type { ReactNode } from 'react';
import s from './Logs.module.css';

/** One blank row between the page's controls and its list on a tall terminal. Nothing on the web. */
export function ListGap(): ReactNode {
  return null;
}

/** The size of the list area's empty state: small on the web, where it is centred in the list area. */
export const EMPTY_SIZE: 'sm' | undefined = 'sm';

/** The class of the list area when it holds a state in place of rows: centred on the web. */
export const STATE_CLASS: string | undefined = s.stateBox;
