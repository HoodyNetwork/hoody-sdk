// A listed computer that is starting: the shell reads its list of computers again until the computer runs, or ends in
// another state, so the page that waits for it opens by itself. One timer for the whole Hub (LiveShellData mounts it
// once), on core's one rule for the pace (core/starting-poll.ts, Home's too). The shell's list is the entry Home, Files and
// the Bots badge read as well, and the wait counts from its last answer, whoever asked: two places never both ask.
// - Nothing is asked in a hidden tab; back in it, a check that came due is sent at once.
// - Nothing is asked while the person is in a dialog or a menu, or has typed into a field of the page (personBusy.ts): the
//   page would change under them. The check is sent once they are done.
// - A failed check changes nothing on the page. It is sent again at the slow pace, and never sooner than the server asked.
//   (A page that opens meanwhile reads the list for itself, once, as after any failed read: core/query.ts.)
// - After an hour the checks stop, and `watched` no longer holds the computer: the page asks to come back instead.
import { useEffect, useMemo, useRef, useState } from 'react';
import { computerStanding, nowRunning, refreshComputerLists, restartListed, startingDueAt, startingPoll } from '@core';
import { awaitComputers, restartsWaitWhile, useVisible } from '@core/shell';
import { usePersonBusy } from './personBusy';

interface Row { readonly id: string; readonly name?: string; readonly status?: unknown; readonly server_expired?: unknown }

export interface StartingWatchInput {
  /** What the rows belong to (account, realm, generation): another one starts over, and nothing is said across it. */
  scope: string;
  account: string | null;
  /** The computers listed, undefined until the list answered. */
  rows: readonly Row[] | undefined;
  /** When the list last answered and last failed (ms since the epoch, 0: never), and the failure that still stands. */
  answeredAt: number;
  failedAt: number;
  error: unknown;
  /** Reads the list again. Never rejects the page: a failure stands in `error`. */
  read: () => Promise<unknown>;
}

export interface StartingWatch {
  /** The computers whose start the shell follows now: a page waiting for one opens by itself. */
  watched: ReadonlySet<string>;
  /** The computers that were starting and run now, newest answer only (what a screen reader hears once). */
  started: readonly Row[];
}

const NONE: ReadonlySet<string> = new Set();
const NOBODY: readonly Row[] = [];
/** How long "is ready" waits for the pages' own lists. */
const READY_WAIT_MS = 5_000;

/** Follows every listed computer that is starting until it is no longer. */
export function useStartingWatch(o: StartingWatchInput): StartingWatch {
  const visible = useVisible();
  const busy = usePersonBusy();
  // A page that follows a start for itself (core/restart.ts) waits for the person in the same way.
  useEffect(() => restartsWaitWhile(busy), [busy]);
  const [tick, setTick] = useState(0);
  const [started, setStarted] = useState<{ scope: string; rows: readonly Row[] }>({ scope: o.scope, rows: NOBODY });
  // When each starting computer was first seen starting, and how often it was asked about since the newest one appeared.
  const seen = useRef<{ scope: string; since: Map<string, number>; asked: number; askedAt: number }>({ scope: o.scope, since: new Map(), asked: 0, askedAt: 0 });
  const now = Date.now();
  const starting = o.rows?.filter((c) => computerStanding(c) === 'starting').map((c) => c.id);
  const first = (id: string) => (seen.current.scope === o.scope ? seen.current.since.get(id) : undefined) ?? now;
  const key = (starting ?? []).filter((id) => now - first(id) < startingPoll.untilMs).sort().join(' ');
  const watched = useMemo<ReadonlySet<string>>(() => (key ? new Set(key.split(' ')) : NONE), [key]);
  const latest = useRef(o);
  latest.current = o;

  // Each answer: who started to start, and who is done. The other lists that show a computer (a page's own) are read once
  // when one is done, so a page that keeps its own list opens too.
  const { rows, scope, account, answeredAt } = o;
  // The answer that says "running" is told at once, however long the start took.
  useEffect(() => (watched.size ? awaitComputers(() => [...watched].map((id) => [account, id] as const)) : undefined), [watched, account]);
  useEffect(() => {
    if (!rows) return;
    if (seen.current.scope !== scope) seen.current = { scope, since: new Map(), asked: 0, askedAt: 0 };
    const at = seen.current;
    const standing = new Map(rows.map((c) => [c.id, computerStanding(c)] as const));
    for (const [id, s] of standing) if (s === 'starting' && !at.since.has(id)) { at.since.set(id, Date.now()); at.asked = 0; }
    const done = [...at.since.keys()].filter((id) => standing.get(id) !== 'starting');
    // The new computers whose page still owes the word that they are ready: that word is said instead of `started`.
    const ready = nowRunning(account, rows);
    if (done.length === 0 && ready.length === 0) return;
    // A page that follows one of them hears it too, also while it is not drawn: a later start is another one.
    for (const id of done) { at.since.delete(id); restartListed(id, standing.get(id)); }
    const running = rows.filter((c) => done.includes(c.id) && standing.get(c.id) === 'running' && !ready.some((r) => r.id === c.id));
    if (running.length) setStarted({ scope, rows: running });
    const read = refreshComputerLists(account, answeredAt);
    if (ready.length === 0) return;
    // Said once the pages' own lists show it running too, so no card still says "Starting" beside it. A list that does not
    // answer holds it back for a moment only.
    const say = () => { for (const r of ready) r.say(); };
    void Promise.race([read, new Promise((res) => { setTimeout(res, READY_WAIT_MS); })]).then(say, say);
  }, [rows, scope, account, answeredAt]);

  const { failedAt, error } = o;
  useEffect(() => {
    if (!key || !visible) return undefined;
    let live = true;
    const again = () => { if (live) setTick((n) => n + 1); };
    // A read that ended with neither an answer nor a failure (it was cancelled) is not sent again at once either.
    const due = Math.max(startingDueAt({ asked: seen.current.asked, answeredAt, failedAt, error }), seen.current.askedAt + startingPoll.ms);
    const left = Math.max(0, due - Date.now());
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      if (busy()) { timer = setTimeout(again, startingPoll.ms); return; }
      seen.current.asked += 1;
      seen.current.askedAt = Date.now();
      void latest.current.read().then(again, again);
    };
    // At most the slow pace at once: a longer wait (the server's) is looked at again then, and a browser timer holds no weeks.
    timer = left > startingPoll.slowMs ? setTimeout(again, startingPoll.slowMs) : setTimeout(check, left);
    return () => { live = false; clearTimeout(timer); };
  }, [key, visible, scope, answeredAt, failedAt, error, busy, tick]);

  return { watched, started: started.scope === scope ? started.rows : NOBODY };
}
