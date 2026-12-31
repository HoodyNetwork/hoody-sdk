// Public hrefs of the notifications page: the only file other pages may import from this folder.
export const links = {
  inbox: '/notifications',
  /** The unread notices that wait for the person (the Needs you filter). */
  needs: '/notifications?look=1',
  /** One notice, read or unread, open beside the list. */
  item: (id: string) => `/notifications?sel=${encodeURIComponent(id)}`,
  notices: '/notifications/notices',
  notice: (id: string) => `/notifications/notices?sel=${encodeURIComponent(id)}`,
  learn: '/notifications/learn',
  /** The two emails one can switch off (Account, Emails). */
  emailSwitches: '/account?section=emails',
  learnSection: (id: 'kinds' | 'where' | 'browser' | 'phone') => `/notifications/learn#${id}`,
} as const;
