// The Shared folders section's pure parts: which rows a scope shows, what the Hub knows of each end, the pill each
// state draws and the line under it. No reads and no React: SharesSection.tsx draws what these say.
// A share always joins two computers of one owner, so "all my computers" is one list: the shares those computers give
// plus any share they receive that list does not hold (a source the realm view cannot list). Showing both
// lists there would show every share twice.
import { computerHandle, computerState } from '@core';
import type { Tone } from '@kit';
import type { ShareState, ShareStateKind } from './state';
import type { ShareList, ShareRow } from './wire';

/** 'this': the computer shown (gives and receives). 'all': every computer of the realm view (gives, then receives). */
export type ShareScope = 'this' | 'all';

/** A computer as the section needs it: its name and handle for links, its status for the stopped states. */
export interface ShareComputer { readonly id: string; readonly name: string; readonly status: string }

/** The rows of the "all my computers" list: every given share, then each received one not already there. */
export function allRows(given: ShareList, received: ShareList): readonly ShareRow[] {
  const seen = new Set(given.rows.map((r) => r.id));
  return [...given.rows, ...received.rows.filter((r) => !seen.has(r.id))];
}

/** Whether a computer runs, from the Hub's own list: null when the list does not hold it (another realm, not read). */
export function runningOf(c: ShareComputer | undefined): boolean | null {
  if (!c) return null;
  const s = computerState(c.status);
  return s === 'running' ? true : s === 'stopped' ? false : null;
}

/** The handle a link may name for a computer (name.last4), or null: none while the list is not known whole (a computer
 *  on a page not read yet could share it), none when another listed computer has the same handle (a handle two listed
 *  computers share opens neither, logic.ts findByHandle). */
export function linkHandle(c: ShareComputer | undefined, listed: readonly ShareComputer[], whole: boolean): string | null {
  if (!c || !whole) return null;
  const h = computerHandle(c);
  return listed.some((o) => o.id !== c.id && computerHandle(o) === h) ? null : h;
}

/** What a section shows of its list reads: failed (one read failed with nothing to show), loading, stale (an older
 *  answer kept after a failed read), or ready. A list that cannot be read is never shown as empty. */
export function listKind(reads: readonly { readonly data?: unknown; readonly isError: boolean }[]): 'failed' | 'loading' | 'stale' | 'ready' {
  if (reads.some((r) => r.isError && r.data === undefined)) return 'failed';
  if (reads.some((r) => r.data === undefined)) return 'loading';
  return reads.some((r) => r.isError) ? 'stale' : 'ready';
}

/** The pill of each state: its tone and whether it moves (a dot while the Hub or the server is working on it). */
export const SHARE_PILL = {
  sending: { tone: 'info', dot: true },
  unsure: { tone: 'warn', dot: false },
  expired: { tone: 'neutral', dot: false },
  legacy: { tone: 'warn', dot: false },
  unreadable: { tone: 'neutral', dot: false },
  failed: { tone: 'danger', dot: false },
  off: { tone: 'neutral', dot: false },
  waiting: { tone: 'info', dot: true },
  pausedRw: { tone: 'warn', dot: false },
  interrupted: { tone: 'warn', dot: false },
  ownerDown: { tone: 'warn', dot: false },
  sourceStopped: { tone: 'neutral', dot: false },
  targetStopped: { tone: 'neutral', dot: false },
  unclear: { tone: 'neutral', dot: false },
  on: { tone: 'ok', dot: false },
} as const satisfies Record<ShareStateKind, { tone: Tone; dot: boolean }>;

/** Whether the servers say a share works, for reading at least: only then are its files where it appears. A change on its way, an
 *  answer that was lost and a state the Hub can't read are none of it. */
export const showsFiles = (s: Pick<ShareState, 'kind'>): boolean => s.kind === 'on' || s.kind === 'pausedRw';
/** The computer a received share is on, known for certain: the one it names, once the list has that very one; for a share with a
 *  whole project, the computer whose list this is, while it is of that project. Never the one shown for one not found. */
export function receiverOf<C extends { readonly id: string; readonly project_id: string }>(row: Pick<ShareRow, 'targetType' | 'targetComputerId' | 'targetProjectId'>, to: C | undefined, here: C | undefined): C | undefined {
  if (row.targetType === 'computer') return to && to.id === row.targetComputerId ? to : undefined;
  return here && here.project_id !== '' && here.project_id === row.targetProjectId ? here : undefined;
}

/** The line under a share (strings `line.<this>`): its state's own, or a closer one where the reason says more. */
export type ShareLine = ShareStateKind
  | 'unconfirmed' | 'unconfirmedHere' | 'unconfirmedSome' | 'unconfirmedNone' | 'noAnswer' | 'restoring' | 'stillOpen' | 'stillOpenRetry';

/** Which line a share shows. A closer line stands only on the state its reason gives: a change the Hub is sending, an
 *  expired or an older share keep their own. A share with a whole project has no computer to name, so its lines speak of
 *  "some", "no" or "this" computer (the API gives 'this' to the receiving computer's own list only). */
export function shareLine({ kind, reason }: Pick<ShareState, 'kind' | 'reason'>, { targetType }: Pick<ShareRow, 'targetType'>): ShareLine {
  const one = targetType === 'computer';
  switch (reason) {
    case 'PARTLY_CONNECTED':
    case 'OWN_SOME_NOT_CONNECTED':
      return kind !== 'unclear' ? kind : one ? 'unconfirmed' : 'unconfirmedSome';
    case 'NONE_CONNECTED':
      return kind !== 'unclear' ? kind : one ? 'unconfirmed' : 'unconfirmedNone';
    case 'OWN_NOT_CONNECTED':
      return kind !== 'unclear' ? kind : one ? 'unconfirmed' : 'unconfirmedHere';
    case 'SOURCE_NO_ANSWER':
      return kind === 'interrupted' ? 'noAnswer' : kind;
    case 'SOURCE_RESTORING':
      return kind === 'waiting' ? 'restoring' : kind;
    // Never "doesn't see it" while the servers have not taken the access away.
    case 'SWITCHED_OFF_DRAINING':
      return kind === 'off' || kind === 'failed' || kind === 'waiting' ? 'stillOpen' : kind;
    case 'TEARDOWN_INCOMPLETE':
      return kind === 'failed' || kind === 'interrupted' ? 'stillOpenRetry' : kind === 'off' ? 'stillOpen' : kind;
    default:
      return kind;
  }
}
