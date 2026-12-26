// Which computers restart when a share is taken away from them: Stop sharing, Turn off, Make read only, or its end. The
// server restarts every receiver that runs and could still hold the folder, and everything running on it stops with it.
// Pure: SharesSection.tsx says it in the question before the change (strings `restart.*`) and on a share that has an end
// (strings `ends.*`).
//   - A receiver known to be stopped does not restart; a paused one does (it still holds the folder). One the Hub does
//     not list is said to restart: a missing warning costs the person their work, one too many does not.
//   - A share that is off already, or one of the older kind the servers never mount, is held by nobody: nothing restarts.
//     Off while the servers are still taking the access away (SWITCHED_OFF_DRAINING), or could not yet (TEARDOWN_INCOMPLETE),
//     is not off yet.
//   - A share with a whole project reaches every computer of it but the one that shares. They are named, or counted, only
//     from a list that is whole and of every realm; otherwise the sentence speaks of every running computer.
import { computerDisplayState } from '@core';
import type { ShareComputer } from './section';
import type { ShareReason } from './state';
import { mountPathOk, type ShareRow } from './wire';

/** A listed computer with the project it is in. */
export type ShareReceiver = ShareComputer & { readonly project_id: string };

export type Restarts =
  | { readonly who: 'none' }
  /** The computer this page shows. */
  | { readonly who: 'here'; readonly name: string }
  | { readonly who: 'one'; readonly name: string }
  /** One computer the Hub does not list. */
  | { readonly who: 'unlisted' }
  /** `here`: the name of the computer this page shows, when it is one of them. */
  | { readonly who: 'named'; readonly names: readonly string[]; readonly here: string | null }
  | { readonly who: 'counted'; readonly count: number; readonly here: string | null }
  | { readonly who: 'project'; readonly here: string | null };

/** The most computers a question names; past it, it says how many. */
export const NAMES_MAX = 3;

const NONE: Restarts = { who: 'none' };

/** Whether a computer restarts: not when it is stopped, being deleted, or its server was reinstalled. */
function runs(c: ShareComputer): boolean {
  const s = computerDisplayState(c.status);
  return s !== 'stopped' && s !== 'gone' && s !== 'reinstalled';
}

/** Whether a receiver may hold the share now. */
export function mayBeHeld(row: Pick<ShareRow, 'enabled' | 'mountPath'>, reason: ShareReason | null): boolean {
  if (row.mountPath !== null && !mountPathOk(row.mountPath)) return false;
  return row.enabled || reason === 'SWITCHED_OFF_DRAINING' || reason === 'TEARDOWN_INCOMPLETE';
}

/** `shown`: the computer this page shows. `whole`: `computers` is every computer of the account. */
export function restartsOf(row: ShareRow, o: { reason: ShareReason | null; shown: string; computers: readonly ShareReceiver[]; whole: boolean }): Restarts {
  if (!mayBeHeld(row, o.reason)) return NONE;
  if (row.targetType === 'computer') {
    const to = o.computers.find((c) => c.id === row.targetComputerId);
    if (!to) return { who: 'unlisted' };
    if (!runs(to)) return NONE;
    return { who: to.id === o.shown ? 'here' : 'one', name: to.name };
  }
  const all = o.computers.filter((c) => c.project_id === row.targetProjectId && c.id !== row.sourceComputerId && runs(c));
  const here = all.find((c) => c.id === o.shown)?.name ?? null;
  if (!o.whole) return { who: 'project', here };
  const [first] = all;
  if (!first) return NONE;
  if (all.length === 1) return { who: here === null ? 'one' : 'here', name: first.name };
  return all.length <= NAMES_MAX ? { who: 'named', names: all.map((c) => c.name), here } : { who: 'counted', count: all.length, here };
}
