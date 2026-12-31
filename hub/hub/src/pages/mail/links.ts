// Public hrefs of the Email page: the only file other pages' code may import from this folder.
/** How many emails are unread, the number the left menu shows (Home's quiet row says the same). */
export { default as useMailNavCount } from './navCount';
export const links = {
  inbox: '/mail',
  /** The Held folder: email the person's checks held for them to look at. */
  held: '/mail?box=held',
  compose: '/mail?new=1',
  addresses: '/mail/addresses',
  /** Addresses with the New mailbox drawer open (the first mailbox's way in). */
  newMailbox: '/mail/addresses?new=mailbox',
  newThrowaway: '/mail/addresses?new=throwaway',
  domains: '/mail/domains',
  forwarding: '/mail/forwarding',
  usage: '/mail/usage',
} as const;
