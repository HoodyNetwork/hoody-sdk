// Public hrefs of the Domains page: the only file other pages' code may import from this folder.
export const links = {
  list: '/domains',
  find: '/domains/new',
  prices: '/domains/tlds',
  contacts: '/domains/contacts',
  domain: (name: string) => `/domains/${encodeURIComponent(name)}`,
  order: (id: string) => `/domains/orders/${encodeURIComponent(id)}`,
} as const;
