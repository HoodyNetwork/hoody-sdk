// Public hrefs of the home page: the only file other pages may import from this folder.
export const links = {
  home: '/home',
  customize: '/home?customize=1',
  /** The Welcome (what Hoody is, first steps), opened for this visit. */
  intro: '/home?intro=1',
  /** Home with the account's free-server panel (on hold, under review, to claim), whatever realm is shown. */
  setup: '/home?setup=1',
} as const;
