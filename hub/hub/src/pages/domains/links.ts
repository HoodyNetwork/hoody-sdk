// Public hrefs of the Domains page, and one computer's free addresses for its Ports & aliases tab and its Overview: the
// only file other pages' code may import from this folder.
export { useAliasRoomWords } from './aliasRoom';
export { ComputerAddresses, NamedAddress, useComputerAddresses, useNamedAddresses, type ComputerAddressesEntry } from './addresses/entry';

export const links = {
  list: '/domains',
  addresses: '/domains/addresses',
  /** Free addresses with Get a free address open. */
  newAddress: '/domains/addresses?new=1',
  /** New address open at a domain registered elsewhere, with its three steps. */
  own: '/domains?add=own',
  find: '/domains/new',
  prices: '/domains/tlds',
  contacts: '/domains/contacts',
  domain: (name: string) => `/domains/${encodeURIComponent(name)}`,
  order: (id: string) => `/domains/orders/${encodeURIComponent(id)}`,
} as const;
