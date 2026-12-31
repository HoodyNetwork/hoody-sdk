// The page's screens, read by the manifest and the view (a view never imports page.ts): the first visit inside the Hub, and
// the drawing board of the pages before it (door/Door.tsx), which only a build with sample data serves: its buttons do nothing.
import type { PageScreen } from '@kit';

export const SCREENS: readonly PageScreen[] = [
  { id: 'tour', path: '' },
  ...(__HUB_FIXTURES__ ? [
    { id: 'signin', path: 'signin' },
    { id: 'signup', path: 'signup' },
    { id: 'check-email', path: 'check-email' },
    { id: 'signed-out', path: 'signed-out' },
  ] : []),
];
