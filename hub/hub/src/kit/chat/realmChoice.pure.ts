// Which realm a new chat starts in: the one rule for New, the side panel and Browsers. A person is asked only where there is something to
// choose, and never meets a Send that is off with no way on.
//   - One realm at the top: that one.
//   - All realms: the computer's own. In none: Global. In one: that one. In several: a choice, with the one last used on this computer
//     chosen; none used yet: the first that is known not to be shared, for the realm decides what the agent can reach; else none chosen,
//     and Send opens the choice.
//   - A login that is limited to realms offers only those, and never Global.
// The realm does not hide a chat: whoever can open the computer's agent can read its chats in every realm. No words here may say otherwise.

export interface RealmAsk {
  /** The realm at the top: 'all', 'global' or a realm's id. */
  top: string;
  /** The realms the computer is in. undefined: still being read. null: they could not be read. */
  computer: readonly string[] | null | undefined;
  /** The realms the agent's login is limited to; null: it is not limited. */
  allowed?: readonly string[] | null | undefined;
  /** Picked for this chat. */
  picked?: string | null | undefined;
  /** Last used for a chat on this computer, by this account. */
  last?: string | null | undefined;
  /** Whether a realm is shared; undefined: not known. */
  shared?: ((realm: string) => boolean | undefined) | undefined;
}

export type RealmPlace =
  /** The computer's realms are still being read. */
  | { is: 'reading' }
  /** They could not be read: say so, with Try again. */
  | { is: 'failed' }
  /** The agent's login reaches no realm of this computer. */
  | { is: 'none' }
  /** Nothing to ask. */
  | { is: 'one'; realm: string }
  /** `chosen` null: Send stays on and opens the choice. */
  | { is: 'choice'; realms: readonly string[]; chosen: string | null };

export function realmPlace(a: RealmAsk): RealmPlace {
  const may = (realm: string) => !a.allowed || a.allowed.includes(realm);
  if (a.top !== 'all') return may(a.top) ? { is: 'one', realm: a.top } : { is: 'none' };
  if (a.computer === undefined) return { is: 'reading' };
  if (a.computer === null) return { is: 'failed' };
  const own = [...new Set(a.computer)];
  if (own.length === 0) return may('global') ? { is: 'one', realm: 'global' } : { is: 'none' };
  const realms = own.filter(may);
  if (realms.length === 0) return { is: 'none' };
  if (realms.length === 1) return { is: 'one', realm: realms[0]! };
  const here = (realm: string | null | undefined) => (realm && realms.includes(realm) ? realm : null);
  return { is: 'choice', realms, chosen: here(a.picked) ?? here(a.last) ?? realms.find((r) => a.shared?.(r) === false) ?? null };
}

/** The realm the chat starts in, or null while there is none (being read, not read, or still to be chosen). */
export const realmIn = (p: RealmPlace): string | null => (p.is === 'one' ? p.realm : p.is === 'choice' ? p.chosen : null);

/** The realm last used on each computer, the newest first. */
export type RealmsUsed = ReadonlyArray<readonly [computer: string, realm: string]>;
/** Computers remembered; the oldest goes. */
export const REALMS_USED_MAX = 50;

/** What an account has stored, checked: anything else is nothing used yet. */
export function realmsUsedOf(raw: unknown): RealmsUsed {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is [string, string] => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'string' && v !== '')).slice(0, REALMS_USED_MAX);
}
export const lastRealm = (used: RealmsUsed, computer: string): string | null => used.find(([c]) => c === computer)?.[1] ?? null;
export const withRealm = (used: RealmsUsed, computer: string, realm: string): RealmsUsed => [[computer, realm] as const, ...used.filter(([c]) => c !== computer)].slice(0, REALMS_USED_MAX);

// "Share this realm" names its keys so (pages/keys/share-logic.ts).
const SHARE = /^hoody share [a-z0-9]{12}(?: |$)/;
/** From the account's keys, which realms are shared with somebody. A key without realms reaches all of them; an ended one reaches none.
 *  Where the answer holds only a part of the keys, a realm without a share in it is not known, never "not shared". */
export function sharedRealms(raw: unknown, now: number): (realm: string) => boolean | undefined {
  const o = (raw ?? {}) as { data?: unknown; truncated?: unknown };
  if (!Array.isArray(o.data)) return () => undefined;
  const live = (o.data as unknown[]).flatMap((r) => {
    const x = (r ?? {}) as { alias?: unknown; realm_ids?: unknown; expires_at?: unknown };
    const ends = typeof x.expires_at === 'string' ? Date.parse(x.expires_at) : NaN;
    return typeof x.alias === 'string' && SHARE.test(x.alias) && !(ends <= now) ? [Array.isArray(x.realm_ids) ? (x.realm_ids as unknown[]) : []] : [];
  });
  return (realm) => (live.some((ids) => ids.length === 0 || ids.includes(realm)) ? true : o.truncated === true ? undefined : false);
}
