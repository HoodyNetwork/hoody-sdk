// Public hrefs of the account page: the only file other pages may import from this folder.
export const links = {
  account: '/account',
  password: '/account?sheet=password',
  twoStep: '/account?sheet=setup',
  sessions: '/account?section=sessions',
  /** Settings, Theme, with "Make with AI" open; only the settings while a build has no designer. */
  makeTheme: __HUB_DESIGNER__ ? '/account?section=theme&make=1' : '/account',
} as const;
