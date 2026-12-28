// lazyPanel.waits in the terminal: its code is all there from the start, so nothing is ever waited for.
import type * as Web from './lazyPanel.waits';

export const SAID_AFTER_MS: typeof Web.SAID_AFTER_MS = 150;
export const STAYS_MS: typeof Web.STAYS_MS = 300;

export const PanelWaits: typeof Web.PanelWaits = () => null;
