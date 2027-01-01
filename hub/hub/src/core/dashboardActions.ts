// dashboardActions.ts: what a dashboard's buttons do when a person presses one.
//
// Contract, in plain words:
//   - The one way in is press(), called from a press. Nothing here runs when a dashboard is drawn, read again, previewed or
//     shown again, and one press sends at most one request: while it is on the way the same button sends nothing.
//   - Only the changes of ACTIONS that are not a place to open: start, stop and restart of a computer or a program, and
//     the script the person chose for this button. asksFirst() names those the host asks about before it calls press().
//   - Computers and programs go through the Hub's shared changes with their shared locks (power.ts, programs.ts), so a change
//     that is still open on another page refuses this one, and the other way round.
//   - Such a change whose answer was lost stays held, and holds the computer or program in the whole Hub, until a read proves
//     it (check(): a read, never a second send; a restart has none) or the person stops tracking it (dismiss(), after the
//     host's warning). Both work on this page's own change only; another page's is said to be there and left to that page.
//   - A script is called once with POST and never again by itself. No answer in time is `unknown`, not `failed`: it may
//     have done its work. So is a 502 or 503 without hoody-exec's execution id, which the way to the
//     script answers in its place, and a 504.
//   - A connection counts for the shape it was chosen for: a `values` script is never run by a button.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActionId } from '../kit/theme/v3/tiles';
import type { HubButton } from '../kit/tiles/tile.read';
import { heldChanges, useChangesVersion, type HeldChange } from './changes';
import type { Target } from './ctx';
import { execIndex } from './exec';
import { run } from './kit-io';
import { OWN, type OwnConnection, type OwnScript } from './ownData';
import { computerLifecycle, lifecycleLock } from './power';
import { programProves } from './program-model';
import { programLock, programOp, programRoutes } from './programs';
import { defineMutation, defineQuery, queryClient, useCore, type MutationResult } from './query';
import { defineRoute } from './routes';
import { isPlainRecord } from './shape';

const PAGE = 'dashboards';
/** A script that does something may take longer than one that only answers. */
export const SCRIPT_TIMEOUT_MS = 60_000;
/** The call a button's script gets (its fixtures and tests name it). */
export const scriptRoute = defineRoute({ method: 'POST', path: '/', scope: 'kit', kit: 'exec', index: execIndex, run: true });

const lifecycle = computerLifecycle.forPage(PAGE);
interface ProgramVars { id: string; range: boolean; target: Target }
const overview = defineQuery(programRoutes.overview);
const programChange = (act: 'start' | 'stop' | 'restart') => {
  const op = (v: ProgramVars) => programOp({ id: v.id, act, port: null, range: v.range });
  return {
    input: (v: ProgramVars) => ({ index: 1, recovers: true, target: v.target, params: { id: v.id }, body: op(v).body }),
    lock: programLock[act],
    lockKey: (v: ProgramVars) => op(v).identity,
    page: PAGE,
    name: PAGE,
  };
};
const programs = {
  start: defineMutation<ProgramVars>(programRoutes.start, { ...programChange('start'), reads: [overview], proves: programProves('start') }),
  stop: defineMutation<ProgramVars>(programRoutes.stop, { ...programChange('stop'), reads: [overview], proves: programProves('stop') }),
  restart: defineMutation<ProgramVars>(programRoutes.restart, programChange('restart')),
};

/** The buttons the Hub asks about before they are carried out. */
export const asksFirst = (act: ActionId): boolean => act === 'computer.stop' || act === 'computer.restart' || act === 'program.stop' || act === 'program.restart';

/** What a press works on, as the sources found it when it was pressed. `target`: missing for a computer that is off. */
export interface ActionTarget { connection: OwnConnection; target: Target | null; range?: boolean }
type Last = NonNullable<HubButton['last']>;
type Held = NonNullable<HubButton['held']>;
type Op = Extract<Held, { here: true }>['was'];
const OPS: readonly Op[] = ['start', 'stop', 'restart'];
const opOf = (act: ActionId): Op | null => OPS.find((op) => act === `computer.${op}` || act === `program.${op}`) ?? null;

/** The change that holds what this button works on, whoever sent it: any change of the computer, the same one of a program. */
function holdOn(act: ActionId, c: OwnConnection, realm: string): Held | undefined {
  const op = opOf(act);
  if (!op) return undefined;
  const say = (h: HeldChange | undefined, was: Op | undefined, by: 'self' | 'other' | undefined): Held | undefined =>
    h && (by === 'self' && was && h.hold ? { id: h.hold, here: true, was, check: was !== 'restart' } : { id: h.hold ?? `${h.at}`, here: false });
  const named = (h: HeldChange) => (isPlainRecord(h.identity) ? h.identity : {});
  if (c.shape === 'computer') {
    const h = heldChanges(lifecycleLock.lock, { realm }).findLast((x) => named(x).computer === c.computer);
    return say(h, h && OPS.find((x) => x === named(h).op), h && lifecycle.heldBy(h));
  }
  if (c.shape !== 'program') return undefined;
  const h = heldChanges(programLock[op], { realm }).findLast((x) => named(x).id === c.program && named(x).port === null && x.target?.container.id === c.computer);
  return say(h, op, h && programs[op].heldBy(h));
}

/** The codes the way to a script answers with when the script itself did not. */
const ON_THE_WAY: readonly unknown[] = [502, 503, 504];

async function runScript(c: OwnScript, target: Target): Promise<Last> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), SCRIPT_TIMEOUT_MS);
  try {
    const r = await run(scriptRoute, target, c.path, { method: 'POST', index: c.folder, signal: stop.signal });
    return r.status >= 200 && r.status < 300 ? 'done'
      // With hoody-exec's execution id the answer is the script's own, except a 504: its time ran out and work may go on.
      : ON_THE_WAY.includes(r.status) && (r.executionId === null || r.status === 504) ? 'unknown' : 'failed';
  } catch (e) {
    // Refused before it was sent, or answered with a status: known not to have worked. Anything else may have reached it.
    const x = isPlainRecord(e) ? e : {};
    return x.kind === 'refused' || (typeof x.status === 'number' && x.status >= 400 && x.status < 500) ? 'failed' : 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

/** Carries one button out. Exported for its tests; a page calls it through useDashboardActions. */
export async function carryOut(act: ActionId, at: ActionTarget): Promise<Last> {
  const { connection: c, target } = at;
  if (act === 'script.run') return c.shape === 'script' && target ? runScript(c, target) : 'failed';
  const op = opOf(act);
  if (!op) return 'failed';
  let r: Pick<MutationResult<unknown>, 'outcome' | 'error'>;
  if (c.shape === 'computer' && act.startsWith('computer.')) r = await lifecycle.run({ id: c.computer, op });
  else if (c.shape === 'program' && act.startsWith('program.') && target) r = await programs[op].run({ id: c.program, range: at.range === true, target });
  else return 'failed';
  if (r.outcome === 'done') return 'done';
  // Refused because an earlier change is still open: nobody knows yet how that one ended.
  const open = r.outcome === 'not_sent' && OPEN.includes(r.error?.code ?? '');
  return open || r.outcome === 'pending' || r.outcome === 'stale' ? 'unknown' : 'failed';
}
const OPEN: readonly string[] = ['BUSY', 'READ_BACK_FIRST', 'HELD_BY_OTHER'];

export interface DashboardActions {
  /** How the last press of a button ended, and the change that holds what it works on. */
  shown: (own: string, act: ActionId, connection: OwnConnection) => Pick<HubButton, 'last' | 'held'>;
  /** Carries out one button now. A second press while it is on the way does nothing. */
  press: (own: string, act: ActionId, at: ActionTarget) => void;
  /** Reads whether this page's held change went through. Sends nothing again. */
  check: (own: string, act: ActionId, at: ActionTarget) => void;
  /** The person's warned word that it did not: frees the held change that was shown (`hold`), and no later one. */
  dismiss: (own: string, act: ActionId, at: ActionTarget, hold: string) => void;
}
/** How long "Done" stays beside a button. */
const SAID_MS = 20_000;

/** The buttons' presses on one dashboard. Another account or realm forgets them. */
export function useDashboardActions(): DashboardActions {
  const core = useCore();
  const place = `${core.account ?? ''} ${core.realm}`;
  const [said, setSaid] = useState<{ place: string; by: Readonly<Record<string, Last>> }>({ place, by: {} });
  const out = useRef(new Set<string>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => { const all = timers.current; return () => { for (const id of all) clearTimeout(id); all.clear(); }; }, []);
  // Draws again when a held change comes or goes, here or in another tab.
  useChangesVersion();
  const by = said.place === place ? said.by : {};
  /** Does one thing for a button, once at a time, and says how it ended beside it. */
  const once = useCallback((own: string, act: ActionId, work: () => Promise<Last | null>) => {
    const key = `${place} ${own} ${act}`;
    if (out.current.has(key)) return;
    out.current.add(key);
    const tell = (last: Last | null) => setSaid((x) => {
      const { [`${own} ${act}`]: _, ...rest } = x.place === place ? x.by : {};
      return { place, by: last ? { ...rest, [`${own} ${act}`]: last } : rest };
    });
    tell('busy');
    void work().catch((): Last => 'unknown').then((last) => {
      out.current.delete(key);
      tell(last);
      // What the change moved is read again now, not at its next turn.
      // A script that ran, or may have, can have changed what the person's own reads show (GET only, as at their turn).
      const ran = act === 'script.run' && last !== 'failed';
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes('dashboard') || (ran && q.queryKey.includes(OWN)) });
      if (last !== 'done') return;
      const id = setTimeout(() => { timers.current.delete(id); if (!out.current.has(key)) tell(null); }, SAID_MS);
      timers.current.add(id);
    });
  }, [place]);
  const held = (act: ActionId, c: OwnConnection): Held | undefined => (core.account === null ? undefined : holdOn(act, c, core.realm));

  return {
    shown: (own, act, c) => {
      const last = by[`${own} ${act}`];
      const now = held(act, c);
      if (now) return { held: now, ...(last === 'busy' ? { last } : {}) };
      // Nothing holds it: a press whose outcome was not known has been settled.
      return last === undefined || (last === 'unknown' && opOf(act)) ? {} : { last };
    },
    press: (own, act, at) => once(own, act, () => carryOut(act, at)),
    check: (own, act, at) => {
      const now = held(act, at.connection);
      if (!now?.here || !now.check) return;
      const { connection: c, target } = at;
      once(own, act, async () => {
        const proven = c.shape === 'computer' ? await lifecycle.readBack({ id: c.computer, op: now.was })
          : c.shape === 'program' && target ? await programs[now.was].readBack({ id: c.program, range: at.range === true, target }) : false;
        return proven ? 'done' : 'unknown';
      });
    },
    dismiss: (own, act, at, hold) => {
      const now = held(act, at.connection);
      if (!now?.here || now.id !== hold) return;
      const { connection: c, target } = at;
      once(own, act, async () => {
        if (c.shape === 'computer') await lifecycle.dismiss({ id: c.computer, op: now.was }, hold);
        else if (c.shape === 'program' && target) await programs[now.was].dismiss({ id: c.program, range: at.range === true, target }, hold);
        return null;
      });
    },
  };
}
