// The Bots page's screens: one list, read by the manifest and the view (a view never imports page.ts). The Bots
// themselves stay on the page's own path, addressed by its query (?sel=, ?drawer=); the ready-made Bots are routes.
import type { PageScreen } from '@kit';

export const SCREENS = [
  { id: 'bots', path: '' },
  { id: 'ready', path: 'ready' },
  { id: 'ready-bot', path: 'ready/:publisher/:slug' },
] as const satisfies readonly PageScreen[];
