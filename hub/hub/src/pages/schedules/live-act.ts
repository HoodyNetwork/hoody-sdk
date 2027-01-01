// The live changes of the schedules page: one request per press, never resent. A change that may have gone
// through answers 'pending'; the page's Check again only reads (the schedules are loaded again). Core's lock refuses
// a second send of the same entry until the lock is settled; settling is the caller's call and happens in two ways:
// after a fresh read proved the outcome, or when the person explicitly dismisses or allows another try (no proof).
// Nothing here proves an outcome by itself. A settle names the one send it is about (its hold): the pending answer
// carries it, and the page keeps it, so a late proof for an older send never frees a newer send of the same change.
import { api, capture, defineMutation, recordOrEmpty } from '@core';
import { routes } from './routes';
import type { Act, NewWeb, SchedRow } from './logic';
import { readBody, readText } from './readTime';

/** `made`: the row a create made, as the list keys it (its program's own answer names it). */
type Out = { outcome: 'done' | 'pending' | 'failed' | 'not_sent' | 'stale'; code?: string; hold?: string; made?: string };
type Ref = SchedRow['ref'];
const s = (v: unknown): string => (typeof v === 'string' ? v : '');

// Pause, edit, run and delete of one entry share a lock: while any may have gone through, none of the others is sent
// (their request bodies differ, so core's default key would let them pass each other). The computer is part of the key.
const cronEdit = defineMutation<{ user: string; id: string; body: Record<string, unknown>; at?: string }>(routes.edit, {
  lock: 'cron.entry',
  lockKey: (v) => ({ user: v.user, id: v.id, at: v.at }),
  input: (v) => ({ index: 1, recovers: true, params: { user: v.user, id: v.id }, body: v.body }),
});
// The create route takes no idempotency key, so while one is held nothing else may be created on the computer.
const cronCreate = defineMutation<{ user: string; body: Record<string, unknown>; at?: string }>(routes.create, {
  lockKey: (v) => ({ at: v.at }),
  input: (v) => ({ index: 1, recovers: true, params: { user: v.user }, body: v.body }),
});
// Nor does the web address one. Its program answers the same id for the same schedule, but this page counts on no such thing.
const curlCreate = defineMutation<{ body: Record<string, unknown>; at?: string }>(routes.curlCreate, {
  lockKey: (v) => ({ at: v.at }),
  input: (v) => ({ index: 1, recovers: true, body: v.body }),
});
const cronDelete = defineMutation<{ user: string; id: string; rev: string; at?: string }>(routes.remove, {
  lock: 'cron.entry',
  lockKey: (v) => ({ user: v.user, id: v.id, at: v.at }),
  input: (v) => ({ index: 1, recovers: true, params: { user: v.user, id: v.id }, ...(v.rev ? { query: { expected_revision: v.rev } } : {}) }),
});
const cronRun = defineMutation<{ user: string; id: string; rev: string; at?: string }>(routes.run, {
  lock: 'cron.entry',
  lockKey: (v) => ({ user: v.user, id: v.id, at: v.at }),
  input: (v) => ({ index: 1, recovers: true, params: { user: v.user, id: v.id }, body: v.rev ? { expected_revision: v.rev } : {} }),
});
// Scripts presses the same trigger: one shared lock, keyed by the script path (the computer is in core's scope).
const execRun = defineMutation<{ path: string; at?: string }>(routes.execTrigger, {
  lock: 'exec.script.run',
  lockKey: (v) => ({ path: v.path }),
  input: (v) => ({ index: 1, recovers: true, body: { scriptPath: v.path, force: true } }),
});
const curlToggle = defineMutation<{ id: string; enabled: boolean; at?: string }>(routes.curlToggle, {
  lock: 'curl.job',
  lockKey: (v) => ({ id: v.id, at: v.at }),
  input: (v) => ({ index: 1, recovers: true, params: { id: v.id }, body: { enabled: v.enabled } }),
});
const curlEdit = defineMutation<{ id: string; cron: string; at?: string }>(routes.curlEdit, {
  lock: 'curl.job',
  lockKey: (v) => ({ id: v.id, at: v.at }),
  input: (v) => ({ index: 1, recovers: true, params: { id: v.id }, body: { cron: v.cron } }),
});
const curlDelete = defineMutation<{ id: string; at?: string }>(routes.curlRemove, {
  lock: 'curl.job',
  lockKey: (v) => ({ id: v.id, at: v.at }),
  input: (v) => ({ index: 1, recovers: true, params: { id: v.id } }),
});
// A loop's changes name the loop's own realm, as its row was listed: under All realms a call that names none is refused unsent.
interface LoopRef { sid: string; loop: string; realm: string; at?: string }
const loopKey = (v: LoopRef) => ({ sid: v.sid, loop: v.loop, at: v.at });
const loopCall = (v: LoopRef) => ({ recovers: true, params: { sid: v.sid, loop: v.loop }, ...(v.realm ? { realm: v.realm } : {}) });
const loopPause = defineMutation<LoopRef & { paused: boolean }>(routes.loopPatch, {
  lock: 'loop.item',
  lockKey: loopKey,
  input: (v) => ({ ...loopCall(v), body: { paused: v.paused } }),
});
const loopRun = defineMutation<LoopRef>(routes.loopRun, { lock: 'loop.item', lockKey: loopKey, input: loopCall });
const loopDelete = defineMutation<LoopRef>(routes.loopDelete, { lock: 'loop.item', lockKey: loopKey, input: loopCall });

/** What the programs answer (cron, curl) and the agent, in the words this page has a sentence for (no.*, OpNote, Editor). Any other code
 *  stays as it came and is said in general. RUN_START_FAILED is not here: it comes as a 500, which core takes as "may have run". */
const SAID: Readonly<Record<string, string>> = {
  PRECONDITION_FAILED: 'changed', ENTRY_NOT_FOUND: 'gone', SCHEDULE_NOT_FOUND: 'gone', not_found: 'gone',
  ENTRY_DISABLED: 'disabled', ENTRY_EXPIRED: 'expired', RUN_IN_PROGRESS: 'inProgress', RUN_RATE_LIMITED: 'tooMany',
  ENTRY_EXISTS: 'exists', SCHEDULE_EXISTS: 'exists', INVALID_SCHEDULE: 'invalid', INVALID_CRON_EXPRESSION: 'invalid',
};
const done = (r: { outcome: Out['outcome']; error?: { code?: unknown } }): Out => ({ outcome: r.outcome, ...(typeof r.error?.code === 'string' ? { code: SAID[r.error.code] ?? r.error.code } : {}) });
const refuse = (code: string): Out => ({ outcome: 'not_sent', code });

/** The row a create's answer names, keyed as the list keys it (logic.ts model); none when the answer names none. */
function madeOf(a: LiveSave, data: unknown): string {
  const d = recordOrEmpty(data);
  if (a.row) return '';
  if (a.web) return s(d.schedule_id) ? `curl:${s(d.schedule_id)}` : '';
  return s(d.id) ? `cron:${s(d.user) || a.runAs}/${s(d.id)}` : '';
}

interface Plan { run: (made?: (data: unknown) => string) => Promise<Out>; hold: () => Promise<string | undefined>; settle: (hold: string) => Promise<boolean>; dismiss: (hold: string | undefined) => Promise<boolean> }
// The computer rides in the variables the lock is keyed on (the request ignores it): a held change on one
// computer must not lock the same script path or entry on another.
// Settle names the send it frees (core needs its hold). A proof passes the hold of the send it is about: the pending
// answer's (Out.hold), or, when that is unknown, the one held just before the proving read (hold()). The person's
// Stop tracking (or another try) is core's warned dismiss of the hold recorded when the note appeared, and of no other:
// without one it frees nothing (the send held now may be another tab's newer one).
type Def<V> = {
  run(v: V): Promise<{ outcome: Out['outcome']; data?: unknown; error?: { code?: unknown }; hold?: string }>;
  settle(v: V, hold: string): Promise<boolean>;
  dismiss(v: V, hold: string): Promise<boolean>;
  holdOf(v: V): Promise<string | undefined>;
};
/** Exported for its test (live-act.hold.test.ts): which core call each release goes through. */
export const plan = <V extends object>(m: Def<V>, v: V, at: string): Plan => {
  const vars = { ...v, at } as V;
  const holdNow = async (): Promise<string | undefined> => { try { return await m.holdOf(vars); } catch { return undefined; } };
  return {
    run: async (made) => {
      // The lookup starts in the same synchronous step as the press, so it reads the press's computer and realm: a
      // switch while the run awaits never names another computer's send (a script's lock key is its path only).
      const sending = m.run(vars);
      const before = holdNow();
      const r = await sending;
      const row = r.outcome === 'done' && made ? made(r.data) : '';
      const out: Out = { ...done(r), ...(row ? { made: row } : {}) };
      // A pending answer names its own send; READ_BACK_FIRST refused this one because an earlier send is held: that one.
      const hold = r.outcome === 'pending' ? r.hold : out.outcome === 'not_sent' && out.code === 'READ_BACK_FIRST' ? await before : undefined;
      return hold !== undefined ? { ...out, hold } : out;
    },
    hold: holdNow,
    settle: async (hold) => { try { return await m.settle(vars, hold); } catch { return false; } },
    dismiss: async (hold) => { if (hold === undefined) return false; try { return await m.dismiss(vars, hold); } catch { return false; } },
  };
};
const refused = (code: string): Plan => ({ run: async () => refuse(code), hold: async () => undefined, settle: async () => false, dismiss: async () => false });

/** The one mutation and variables an action on a row sends; send and settle share them. */
function planFor(act: Act, row: SchedRow, enabled?: boolean): Plan {
  const r: Ref = row.ref;
  const user = s(r.user);
  const id = s(r.entry);
  const rev = s(r.revision);
  const at = s(r.computer);
  const loop = { sid: s(r.sid), loop: s(r.loop), realm: s(r.realm) };
  switch (act) {
    case 'pause':
      return typeof enabled === 'boolean' ? plan(cronEdit, { user, id, body: { enabled } }, at) : refused('BAD_ARGS');
    case 'del':
      return plan(cronDelete, { user, id, rev }, at);
    case 'run':
      return plan(cronRun, { user, id, rev }, at);
    case 'exec.run':
      return s(r.path) ? plan(execRun, { path: s(r.path) }, at) : refused('BAD_ROW');
    case 'curl.pause':
      return typeof enabled === 'boolean' ? plan(curlToggle, { id: s(r.job), enabled }, at) : refused('BAD_ARGS');
    case 'curl.del':
      return plan(curlDelete, { id: s(r.job) }, at);
    case 'loop.pause':
      return typeof enabled === 'boolean' ? plan(loopPause, { ...loop, paused: !enabled }, at) : refused('BAD_ARGS');
    case 'loop.run':
      return plan(loopRun, loop, at);
    case 'loop.del':
      return plan(loopDelete, loop, at);
    default:
      return refused('BAD_ACTION');
  }
}

/** Sends one action on a row. Resolves with the change outcome; never throws. */
export function liveAct(act: Act, row: SchedRow, enabled?: boolean): Promise<Out> {
  return planFor(act, row, enabled).run();
}

/** The hold of the action of these variables held now: taken before a proving read when the answer named none. */
export function liveHold(act: Act, row: SchedRow, enabled?: boolean): Promise<string | undefined> {
  return planFor(act, row, enabled).hold();
}

/** Releases core's lock on a pending action after a read proved the send `hold` names. A hold that no longer holds frees
 *  nothing (false). */
export function liveSettle(act: Act, row: SchedRow, enabled?: boolean, hold?: string): Promise<boolean> {
  return hold === undefined ? Promise.resolve(false) : planFor(act, row, enabled).settle(hold);
}

/** The person's warned Stop tracking of a pending action: core's dismiss of exactly `hold`, the send the note was shown
 *  for. Without a hold nothing is freed (false); true only when that send was let go. */
export function liveDismiss(act: Act, row: SchedRow, enabled?: boolean, hold?: string): Promise<boolean> {
  return planFor(act, row, enabled).dismiss(hold);
}

export interface LiveSave {
  row: SchedRow | null;
  name: string;
  command: string;
  schedule: string;
  runAs: 'user' | 'root';
  /** The computer the change is for (part of its lock). */
  computer?: string;
  /** A new web address instead of a command. */
  web?: NewWeb;
  /** A new command that runs once: when its entry goes from the list (epoch ms). */
  expires?: number;
}

const isJson = (text: string): boolean => { try { JSON.parse(text); return true; } catch { return false; } };
/** The request as the web program takes it: the data goes as typed; what is JSON is named so. */
const webRequest = (w: NewWeb): Record<string, unknown> => ({
  url: w.url,
  method: w.post ? 'POST' : 'GET',
  ...(w.post && w.body ? { data: w.body, ...(isJson(w.body) ? { headers: { 'Content-Type': 'application/json' } } : {}) } : {}),
});

function savePlan(a: LiveSave): Plan {
  const at = s(a.computer ?? a.row?.ref.computer);
  if (!a.row && a.web) return plan(curlCreate, { body: { cron: a.schedule, request: webRequest(a.web) } }, at);
  if (!a.row) return plan(cronCreate, { user: a.runAs, body: { name: a.name, command: a.command, schedule: a.schedule, ...(a.expires !== undefined ? { expires_at: new Date(a.expires).toISOString() } : {}) } }, at);
  const r = a.row.ref;
  if (a.row.src === 'curl') return plan(curlEdit, { id: s(r.job), cron: a.schedule }, at);
  // An entry without a stored name keeps none: the program refuses an empty one (INVALID_NAME).
  const body: Record<string, unknown> = { ...(a.name ? { name: a.name } : {}), schedule: a.schedule };
  if (a.command.trim()) body.command = a.command;
  if (s(r.revision)) body.expected_revision = s(r.revision);
  return plan(cronEdit, { user: s(r.user), id: s(r.entry), body }, at);
}

/** Creates a command or a web address, or edits a command's name, schedule and (when typed) command, or a web request's time. */
export function liveSave(a: LiveSave): Promise<Out> {
  return savePlan(a).run((data) => madeOf(a, data));
}

/** What the chosen AI answered about the time in the words, as text; null when no usable answer came. One call, never sent again
 *  by itself. It changes nothing, so nothing is held for it and no note says a change may have gone through (recovers). */
export async function askTime(model: string, words: string, now: number, zone: string, signal: AbortSignal): Promise<string | null> {
  try {
    return readText(await api(routes.readTime, { ctx: capture(null), body: readBody(model, words, now, zone), signal, recovers: true } as never));
  } catch {
    return null;
  }
}

/** The hold of the save of these variables held now: taken before a proving read when the answer named none. */
export function liveHoldSave(a: LiveSave): Promise<string | undefined> {
  return savePlan(a).hold();
}

/** Releases core's lock on a pending save after a read proved the send `hold` names. A hold that no longer holds frees
 *  nothing (false). */
export function liveSettleSave(a: LiveSave, hold?: string): Promise<boolean> {
  return hold === undefined ? Promise.resolve(false) : savePlan(a).settle(hold);
}

/** The person's warned allow-another-try on a pending save: core's dismiss of exactly `hold`. Without a hold nothing is
 *  freed (false). */
export function liveDismissSave(a: LiveSave, hold?: string): Promise<boolean> {
  return savePlan(a).dismiss(hold);
}
