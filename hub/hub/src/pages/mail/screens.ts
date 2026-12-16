// The Email page's screens: one list, read by the manifest and the view (a view never imports page.ts).
import type { PageScreen } from '@kit';

export const SCREENS = [
  { id: 'mail', path: '' },
  { id: 'addresses', path: 'addresses' },
  { id: 'mailbox', path: 'addresses/:id' },
  { id: 'domains', path: 'domains' },
  { id: 'domain', path: 'domains/:id' },
  { id: 'forwarding', path: 'forwarding' },
  { id: 'hooks', path: 'hooks' },
  { id: 'hook', path: 'hooks/:id' },
  { id: 'senders', path: 'senders' },
  { id: 'usage', path: 'usage' },
] as const satisfies readonly PageScreen[];

export type ScreenId = (typeof SCREENS)[number]['id'];
