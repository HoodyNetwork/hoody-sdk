// The Dashboards page's screens: the list, and one dashboard by its id.
export const SCREENS = [
  { id: 'list', path: '' },
  { id: 'one', path: ':id' },
] as const;
