// This computer's chat list while its computer does not run: what stands in the list's place (ComputerBand), and its Start.
//
// Contract, in plain words:
//   - The word is the list's own refused read: the proxy in front of a computer answers in its place and says how it stands
//     (core edgeSays: stopped, starting, being set up). Any other failure stays the list's own error, in the kit's words.
//   - Reading again clears a refusal while the read runs (react-query): the word stays until the next answer.
//   - Start is core's shared lifecycle change, sent as this page: its lock is the Computers, Bots and Board pages' too. While
//     a start runs, went through or may have (whichever page sent it), the list says "starting" and offers none. A computer
//     whose server ended (standing `expired`) has no Start: nothing can start it.
//   - After such a start the list is read again every AGAIN_MS until it answers, at most TRIES times (the chat engine's own
//     pace after a Start, ask/engine.ts). A start with a lost answer is read back at the same pace, never sent again by
//     itself; when the computer still says "stopped" after all of them, that start had no effect: its hold goes, and Start
//     is offered again.
//   - The top bar shows the computer list, and nothing reads that list again while a computer runs: stopped from somewhere
//     else, it would stay "Running" above this list's "stopped". So each refusal that says "stopped" while the computer list
//     says "running" has the computer list read again, once, and both say the same. While earlier rows stay on the screen
//     (nothing stands in the list's place then), on the AI screens without this list, and for the way back to "running",
//     useBarCatchesUp does it from the AI layout.
import { computerLifecycle, edgeSays, heldChanges, lifecycleLock, refreshComputerLists, useChangesVersion, useCore, type EdgeSays } from '@core';
import { useShellData } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { ComputerBandState } from './ComputerBand';

export const AGAIN_MS = 5_000;
export const TRIES = 36;

const lifecycle = computerLifecycle.forPage('ai');
const UP: readonly unknown[] = ['start', 'resume', 'restart'];

/** The start of this computer that may have gone through: this page's own (its token), or another page's (null). */
function heldStart(id: string): { own: string | null } | null {
  for (const h of heldChanges(lifecycleLock.lock)) {
    const x = h.identity as { computer?: unknown; op?: unknown } | null;
    if (x?.computer === id && UP.includes(x.op)) return { own: lifecycle.heldBy(h) === 'self' && typeof h.hold === 'string' ? h.hold : null };
  }
  return null;
}

type Refusal = { readonly code?: string | null } | null;

/** The top bar follows a computer that is stopped or started from somewhere else, on every AI screen (the AI layout calls this).
 *   - Each `refusal` (one object for each failed read) that says "stopped", with no start under way, has the computer list read
 *     again, once, while that list says "running". `listSays`: the chat list is drawn and has no rows, so it does this itself
 *     (useStoppedHere, which knows its own Start).
 *   - The first answer after it (`answered`: the chats were read and nothing is refused) has the list read again, once, when
 *     that list does not say "running". */
export function useBarCatchesUp(id: string, { refusal, answered, listSays }: { refusal: Refusal; answered: boolean; listSays: boolean }): void {
  const { account } = useCore();
  const standing = useShellData().computers.find((c) => c.id === id)?.lifecycle;
  useChangesVersion();
  const says = refusal ? edgeSays(refusal.code) : null;
  const older = !listSays && says === 'stopped' && standing === 'running' && heldStart(id) === null ? refusal : null;
  // (+ 1, here and below: as in useStoppedHere.)
  useEffect(() => { if (older) void refreshComputerLists(account, Date.now() + 1); }, [older, account]);
  const stopped = useRef<string | null>(null);
  useEffect(() => {
    if (says === 'stopped') { stopped.current = id; return; }
    if (!answered || standing === undefined) return;
    const due = stopped.current === id && standing !== 'running';
    stopped.current = null;
    if (due) void refreshComputerLists(account, Date.now() + 1);
  }, [says, answered, standing, id, account]);
}

interface Read {
  /** The list's failure when it has no rows to show; null while it reads or has read. */
  error: Refusal;
  reading: boolean;
  refetch: () => void;
}

/** What stands in the list's place, or null: the list itself (its rows, its own error). */
export function useStoppedHere(id: string, computer: string, handle: string, read: Read): ComputerBandState | null {
  const { error, reading, refetch } = read;
  const { account } = useCore();
  const standing = useShellData().computers.find((c) => c.id === id)?.lifecycle;
  // Another page's start, and this page's own after a reload, count as well.
  useChangesVersion();
  const held = heldStart(id);
  const [last, setLast] = useState<{ id: string; says: EdgeSays | null } | null>(null);
  // This page's own Start of each computer: the person can pick a second stopped one while the first start is not answered yet.
  const [starts, setStarts] = useState<Readonly<Record<string, 'sending' | 'went' | 'refused' | undefined>>>({});
  const mark = (what?: 'sending' | 'went' | 'refused'): void => setStarts((all) => (all[id] === what ? all : { ...all, [id]: what }));
  const mine = starts[id];

  const before = last?.id === id ? last : null;
  const now = error ? { id, says: edgeSays(error.code) } : reading ? before : null;
  if (now?.id !== last?.id || now?.says !== last?.says) setLast(now);
  const down = now !== null;
  const says = now?.says ?? null;
  const onItsWay = mine === 'went' || held !== null || says === 'starting' || says === 'settingUp';
  const own = held?.own ?? null;

  const latest = useRef({ says, refetch });
  useEffect(() => { latest.current = { says, refetch }; });
  // The list answered: the start is over.
  useEffect(() => { if (!down) setStarts((all) => (all[id] === 'went' || all[id] === 'refused' ? { ...all, [id]: undefined } : all)); }, [down, id]);
  // The computer list says it runs (started here or anywhere else): read now, not at the next step.
  useEffect(() => { if (down && standing === 'running') latest.current.refetch(); }, [down, standing]);
  // It says "running" and this read says "stopped", with no start under way: the computer list is the older one.
  const outdated = !reading && says === 'stopped' && standing === 'running' && !onItsWay && mine !== 'sending';
  // (+ 1: a list read in this very millisecond is the older one too; without it that list would count as fresh and stay.)
  useEffect(() => { if (outdated) void refreshComputerLists(account, Date.now() + 1); }, [outdated, account]);
  useEffect(() => {
    if (!down || !onItsWay) return undefined;
    let n = 0;
    let next: ReturnType<typeof setTimeout>;
    const again = (): void => {
      if (++n > TRIES) {
        setStarts((all) => ({ ...all, [id]: undefined }));
        if (own && latest.current.says === 'stopped') void lifecycle.discard({ id, op: 'start' }, own);
        return;
      }
      if (own) void lifecycle.readBack({ id, op: 'start' });
      latest.current.refetch();
      next = setTimeout(again, AGAIN_MS);
    };
    next = setTimeout(again, AGAIN_MS);
    return () => clearTimeout(next);
  }, [down, onItsWay, id, own]);

  const start = (): void => {
    if (mine === 'sending' || onItsWay) return;
    mark('sending');
    void lifecycle.run({ id, op: 'start' }).then((r) => {
      // `pending` may have gone through. Its hold says "starting" too, but goes as soon as the computer list shows the computer
      // running, which can be before this computer answers here. `stale` belongs to an earlier view.
      mark(r.outcome === 'done' || r.outcome === 'pending' ? 'went' : r.outcome === 'failed' || r.outcome === 'not_sent' ? 'refused' : undefined);
    });
  };

  if (!down || !handle) return null;
  if (says === 'settingUp') return { k: 'provisioning', computer, handle };
  if (mine !== 'sending' && onItsWay) return { k: 'starting', computer, handle };
  if (says !== 'stopped') return null;
  const expired = standing === 'expired';
  return { k: 'stopped', computer, handle, start: expired ? null : start, starting: mine === 'sending', refused: mine === 'refused', expired };
}
