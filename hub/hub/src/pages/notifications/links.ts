// Public hrefs of the notifications page: the only file other pages may import from this folder.
export const links = {
  inbox: '/notifications',
  archive: '/notifications?box=archive',
  /** The unread notices that wait for the person (the Needs you filter). */
  needs: '/notifications?look=1',
  item: (id: string) => `/notifications?sel=${encodeURIComponent(id)}`,
  /** A read notice, opened in the archive. */
  archived: (id: string) => `/notifications?box=archive&sel=${encodeURIComponent(id)}`,
  notices: '/notifications/notices',
  notice: (id: string) => `/notifications/notices?sel=${encodeURIComponent(id)}`,
  learn: '/notifications/learn',
  learnSection: (id: 'kinds' | 'where' | 'browser' | 'phone') => `/notifications/learn#${id}`,
} as const;
