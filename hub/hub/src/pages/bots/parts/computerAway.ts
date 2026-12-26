// The open Bot's computer is not in this page's list of computers, so nothing of the Bot can be read. The page says what is known, never
// more: the list names only what this account sees in the realm shown, so a computer that was deleted, one in another realm and one of
// another account look the same. BotPane says it, in the place where it says that a Bot is gone (ComputerAway.strings.en.json).

/** How many computers the Bots page lists: the first page of the containers read (data.ts, `computers`). */
export const LISTED_COMPUTERS = 100;

export type Away =
  /** The whole list was read at once, and the computer is not in it. `everyRealm`: All realms is shown, so it is in no other one either. */
  | { is: 'gone'; everyRealm: boolean }
  /** Not found, and the list was read in parts, only up to its limit, or not at all (offline): it may be there. */
  | { is: 'unsure'; onRetry: () => void }
  /** It is there, past the computers this page lists. `onOpen` is missing where this Hub shows no Computers page. */
  | { is: 'later'; name: string; onOpen: (() => void) | undefined };

/** What the Bot's page shows while its Bot cannot be read: nothing yet, why the read failed, or where its computer is. */
export type Instead = 'wait' | { error: unknown; onRetry: () => void } | Away;
