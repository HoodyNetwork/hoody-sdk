// The line under the inspector title (placeLine): the place once and the delivery. The web wraps it when it is long;
// the terminal sibling fits it to one line.
import type { ReactNode } from 'react';
import type { Listing } from '../logic';
import { placeLine } from './Detail.pure';
import type { T } from './words';

export function placeMeta(t: T, l: Listing): ReactNode {
  return placeLine(t, l);
}
