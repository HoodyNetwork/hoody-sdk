// The Domains page's screens: one list, read by the manifest and the view (a view never imports page.ts). A domain's
// own page is its name (a name always has a dot, so it never collides with the fixed screens).
import type { PageScreen } from '@kit';

export const SCREENS = [
  { id: 'list', path: '' },
  // The free addresses of the account's apps, shown only while the API has them.
  { id: 'addresses', path: 'addresses' },
  { id: 'find', path: 'new' },
  { id: 'prices', path: 'tlds' },
  { id: 'contacts', path: 'contacts' },
  // One order (a registration or a renewal), by its id: what happened to it, read again while it is on its way.
  { id: 'order', path: 'orders/:id' },
  { id: 'domain', path: ':name' },
] as const satisfies readonly PageScreen[];

export type ScreenId = (typeof SCREENS)[number]['id'];
