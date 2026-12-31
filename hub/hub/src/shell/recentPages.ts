// The pages last visited that stay loaded: what the page host (pageHost.tsx) and the router (app/pageRouter.tsx) share. A file of its
// own: the terminal has its own page host, which keeps no recent pages, and draws the same router.
import { createContext } from 'react';

/** How many stay behind the shown one at most (0 switches it all off: every page left unloads), for how long, and how large they may be together (elements). */
export const RECENT_MAX: number = 3;
export const RECENT_MS = 10 * 60_000;
export const RECENT_NODES = 30_000;

/** The pages that stand loaded, shown or hidden, as of the last draw, each with the address its content was drawn for as it was left:
 *  the router gives the box, the host fills it. At that very address one of them shows in the press's own draw, since nothing of it
 *  has to be built; at another one (another Bot's chat) it is built like any page. In a terminal the box stays empty: every page
 *  waits for its draw as before. */
export const LoadedPages = createContext<{ current: ReadonlyMap<string, string | undefined> } | null>(null);
