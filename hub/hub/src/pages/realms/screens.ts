// The realms page's screens: all of them, a new one (a window over the list), and one of them by its id.
export const SCREENS = [
  { id: 'list', path: '' },
  { id: 'new', path: 'new' },
  { id: 'one', path: ':id' },
] as const;
