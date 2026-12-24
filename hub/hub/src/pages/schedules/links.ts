// Public hrefs of the schedules page: the only file other pages may import from this folder.
export const links = {
  list: '/schedules',
  /** The schedules of one computer (core computerSel): the page shows that computer first, whatever the top bar shows. */
  computer: (sel: string) => `/schedules?computer=${encodeURIComponent(sel)}`,
  /** One schedule selected (the row key, e.g. "cron:user/<id>"). */
  item: (key: string) => `/schedules?sel=${encodeURIComponent(key)}`,
  /** The New schedule drawer. */
  create: '/schedules?edit=new',
} as const;
