// Screens of the notifications page: one list read by both page.ts and view.tsx.
import type { PageScreen } from '@kit';

export const SCREENS = [
  { id: 'inbox', path: '' },
  { id: 'notices', path: 'notices' },
  { id: 'learn', path: 'learn' },
] as const satisfies readonly PageScreen[];

/** Route screen identifier for the notifications page. */
export type TabId = (typeof SCREENS)[number]['id'];
