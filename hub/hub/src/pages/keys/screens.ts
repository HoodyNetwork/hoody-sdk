// The Keys page's screens: one list, read by the manifest and the view (a view never imports page.ts). Each tab is a
// route, so Back walks between them and each is a deep link.
import type { PageScreen } from '@kit';

export const SCREENS = [
  { id: 'keys', path: '' },
  { id: 'ssh', path: 'ssh' },
  { id: 'shared', path: 'shared' },
] as const satisfies readonly PageScreen[];

export type TabId = (typeof SCREENS)[number]['id'];
