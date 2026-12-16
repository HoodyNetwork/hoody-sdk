// The terminal sibling of alerts.web.ts: a terminal has no document, so there is no page icon to read (and no browser
// alert to put one on: alerts.ts readEnv answers as a browser without the API there).
import type * as Web from './alerts.web';

/** Returns no browser notification icon in the terminal. */
export const fileIcon: typeof Web.fileIcon = () => null;
