// Public hrefs of the account page: the only file other pages may import from this folder.
import { lazy } from 'react';

/** The account's two email switches (Support replies, Product updates), for Notifications. They save as Account's own do. */
export const EmailSwitches = lazy(() => import('./parts/EmailsSection').then((m) => ({ default: m.EmailSwitches })));

export const links = {
  account: '/account',
  password: '/account?sheet=password',
  twoStep: '/account?sheet=setup',
  sessions: '/account?section=sessions',
  /** Settings, Theme; only the settings while a build has no designer. */
  theme: __HUB_DESIGNER__ ? '/account?section=theme' : '/account',
  /** Settings, Theme, with "Make with AI" open; only the settings while a build has no designer. */
  makeTheme: __HUB_DESIGNER__ ? '/account?section=theme&make=1' : '/account',
} as const;
