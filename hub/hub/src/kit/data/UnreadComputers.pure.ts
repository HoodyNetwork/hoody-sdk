// What UnreadComputers says, without drawing it: which reasons there are, in which order they stand, and which of them count as "could
// not be read" (a computer that is off, still starting or past what a list reads at once is no fault).

/** Why nothing was read from a computer.
 *  attention: it did not start, or is gone from its server; signedOut: its agent is signed out; unsure: its agent can't confirm its
 *  sign-in; noAnswer: it runs and gave no answer, or only a part; starting; limit: the list reads only so many at once; off. */
export type UnreadReason = 'signedOut' | 'unsure' | 'noAnswer' | 'attention' | 'starting' | 'limit' | 'off';

/** What the person can mend stands first. */
export const UNREAD_ORDER: readonly UnreadReason[] = ['signedOut', 'unsure', 'noAnswer', 'attention', 'starting', 'limit', 'off'];
const FAULT: ReadonlySet<UnreadReason> = new Set<UnreadReason>(['signedOut', 'unsure', 'noAnswer', 'attention']);

export const isFault = (r: UnreadReason): boolean => FAULT.has(r);

export function groupUnread<T extends { reason: UnreadReason }>(rows: readonly T[]): { reason: UnreadReason; rows: T[] }[] {
  return UNREAD_ORDER.flatMap((reason) => {
    const of = rows.filter((x) => x.reason === reason);
    return of.length ? [{ reason, rows: of }] : [];
  });
}

/** What the one row names: the faults, or, where there are none, what is off or not read for another reason. */
export function unreadSaid<T extends { reason: UnreadReason }>(rows: readonly T[]): { kind: 'fault' | 'off' | 'rest'; rows: T[] } {
  const faults = rows.filter((x) => isFault(x.reason));
  if (faults.length) return { kind: 'fault', rows: faults };
  return { kind: rows.every((x) => x.reason === 'off') ? 'off' : 'rest', rows: [...rows] };
}

/** A name in two parts, so that a narrow row cuts it in the middle: the end tells names apart that begin alike. */
export function nameParts(name: string, end = 8): [string, string] {
  const all = Array.from(name);
  return all.length <= end * 2 ? [name, ''] : [all.slice(0, -end).join(''), all.slice(-end).join('')];
}
