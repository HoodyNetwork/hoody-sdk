// Where a Drawer stands. The one rule, for every page: a window that makes or changes something floats in the middle.
// Only what a person READS beside the page (a log, a file, a chat, the details of a row) stands at the right edge.
// A new panel is a window by itself; it joins READING here, never by a style of its own.

/** Panels that are read beside the page, by their `resizeKey`. */
const READING: ReadonlySet<string> = new Set([
  'agent-hint', 'kit-ask-agent', 'kit-questions',
  'ai-hub', 'ai-skill-look', 'ai-skill-read',
  'billing-docs-document', 'billing-server-hardware',
  'bots-details', 'bots-ready-program', 'bots-task',
  'computers-held-files', 'computers-server-detail',
  'feed-earlier', 'feed-learned', 'feed-look', 'feed-made', 'feed-made-open', 'feed-map',
  'files-find', 'files-preview',
  'keys-share-details',
  'logs-explain-drawer',
  'notifications-notice',
  'scripts-deleted-drawer',
  'shell-shortcuts',
]);

/** Windows that hold code, a table or a list of sections: 880 px. Every other window is 704, whatever its `size`. */
const WIDE: ReadonlySet<string> = new Set([
  'bots-chat-apps', 'bots-settings',
  'programs-sandbox-editor',
  'scripts-ai-drawer',
]);

/** Windows with a menu of sections that each hold a page of settings: larger still while the menu shows (Drawer.module.css .roomy),
 *  and on a phone the whole screen, whichever page shows. */
const ROOMY: ReadonlySet<string> = new Set(['bots-chat-apps', 'bots-settings']);

export const windowRoomy = (resizeKey: string): boolean => ROOMY.has(resizeKey);

/** Windows with a menu of sections that are mostly short: as wide as ever, but only as high as the menu and a usual section need
 *  (Drawer.module.css .low). */
const LOW: ReadonlySet<string> = new Set(['bots-settings', 'computers-create']);

export const windowLow = (resizeKey: string): boolean => LOW.has(resizeKey);

export type WindowPlace = 'middle' | 'side';

export const windowPlace = (resizeKey: string): WindowPlace => (READING.has(resizeKey) ? 'side' : 'middle');

export const windowWidth = (resizeKey: string): 'form' | 'wide' => (WIDE.has(resizeKey) ? 'wide' : 'form');
