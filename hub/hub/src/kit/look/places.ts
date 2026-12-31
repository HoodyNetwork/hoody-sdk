// The places of the page's area (Inbox, Addresses, Domains ...), from the shell to the page head. On a phone the head opens
// them from its title, and says so with `take`: then the shell draws no strip of its own above the page.
import { createContext, type ReactNode } from 'react';

export interface PagePlaces {
  readonly label: string;
  readonly list?: ReactNode;
  /** Opens the whole menu at the page's area: then the title does that, in place of a window with `list`. */
  readonly open?: () => void;
  readonly take: () => () => void;
}

export const PagePlacesContext = createContext<PagePlaces | null>(null);

/** True while the menu stands open beside the page. A page whose folders the menu lists (Email) draws them itself while
 *  this is false: on a phone and with the menu folded. */
export const MenuBesideContext = createContext(false);

/** Where one came from, from the shell to the head of a phone (a wide window says it in the bar). null: nowhere to go back to. */
export interface WayBack {
  /** Finished text, the name of the place: "Chief". */
  readonly name: string;
  readonly back: () => void;
  /** The last places; `close` closes the window they stand in. */
  readonly list?: (close: () => void) => ReactNode;
}

export const WayBackContext = createContext<WayBack | null>(null);
