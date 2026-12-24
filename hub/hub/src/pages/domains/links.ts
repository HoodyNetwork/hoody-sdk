// Public hrefs of the Domains page, and one computer's free addresses for its Ports & aliases tab: the only file other
// pages' code may import from this folder.
export { ComputerAddresses, useComputerAddresses, type ComputerAddressesEntry } from './addresses/entry';

export const links = {
  list: '/domains',
  addresses: '/domains/addresses',
  /** Free addresses with Get a free address open. */
  newAddress: '/domains/addresses?new=1',
  find: '/domains/new',
  prices: '/domains/tlds',
  contacts: '/domains/contacts',
  domain: (name: string) => `/domains/${encodeURIComponent(name)}`,
  order: (id: string) => `/domains/orders/${encodeURIComponent(id)}`,
} as const;
