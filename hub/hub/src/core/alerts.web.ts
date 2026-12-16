// The browser-only part of alerts.ts (split out so the rest is shared with the terminal build): the one-file page's
// own icon, read from its document. alerts.ts imports it.
import { hostEnv } from './host-env';

/** The one-file page's own PNG icon (its `<link rel="icon" type="image/png">`, a data: URL), or null. Read on a web
 *  page only. */
export function fileIcon(): string | null {
  if (hostEnv().browserPage !== true) return null;
  try {
    return document.querySelector('link[rel="icon"][type="image/png"]')?.getAttribute('href') ?? null;
  } catch {
    return null;
  }
}
