// Where the route is right now, and in which visit (app/pageRouter.tsx gives it in the click's own render). The page host draws a
// step behind it. A page left before that step was drawn would fall back to the address it was last drawn with, not the last one it
// had: a window closed with Back stood there again for a moment as the next Back left the page. So each page's slot
// (shell/pageHost.tsx) follows this address while it is in the page's own visit.
import { createContext } from 'react';
import type { PageNavHold } from '@kit/nav';

export interface RoutePlaceNow {
  readonly visit: number;
  readonly location: NonNullable<PageNavHold['location']>;
}

/** Outside the router (page unit tests): none, and a page keeps the address it was drawn with. */
export const RoutePlace = createContext<RoutePlaceNow | null>(null);
