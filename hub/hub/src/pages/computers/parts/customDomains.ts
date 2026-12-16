// Use your own domain, HTTPS state: the ask to check one custom domain of an alias again, and what its answer says.
//
// The list itself (each domain's state, one plain reason, when it is tried again) is the page source's read
// (data.ts useCustomDomains over core's aliasRoutes.customDomains). The check (core's aliasRoutes.customDomainCheck)
// only asks the proxy to try the domain again: it changes nothing a person keeps, and the API takes one per domain
// per 5 minutes (429 CHECK_TOO_SOON after that), so a second ask can never do anything twice.
//
// Unknown outcome: a check whose answer was lost may have gone through. The domain's row then offers only Check
// again that READS the list (never the ask) for UNSURE_MS, the API's own per-domain window: after it a new ask is the
// same harmless ask whether or not the first one arrived. The record lives here, outside the drawer and its render,
// keyed by the alias and the domain captured at the press, so closing and reopening the drawer keeps it.
import { api, aliasRoutes, outcomeOf, recordOrUndefined as rec } from '@core';
import { useEffect, useRef, useSyncExternalStore } from 'react';

/** What the last check of one domain said. `sending` while the ask is out. */
export type CheckNote =
  | { kind: 'sending' }
  | { kind: 'started' }
  | { kind: 'idle' }
  | { kind: 'soon' }
  | { kind: 'wait'; until: string | null }
  | { kind: 'unsure' }
  | { kind: 'failed'; error: unknown };

/** How long a note is shown, and how long a check whose answer was lost keeps the ask away from its row. */
export const UNSURE_MS = 5 * 60 * 1000;

/** A check's answer as a note: 200 `{data: {started}}` or `{started}`; `started: true` is "started", anything else
 *  (nothing new was needed, or an answer without the flag) is "idle": the fresh row says why. */
export function noteOfAnswer(raw: unknown): CheckNote {
  const body = rec(raw);
  const started = (rec(body?.data) ?? body)?.started;
  return started === true ? { kind: 'started' } : { kind: 'idle' };
}

/** A time the refusal names (`retry_at`), read from either body shape a rejection carries (`data` is the whole body on
 *  the web, the body's own `data` in the terminal); null when none reads as a date. */
export function retryAtOf(e: unknown): string | null {
  const d = rec(rec(e)?.data);
  for (const v of [rec(d?.data)?.retry_at, d?.retry_at]) if (typeof v === 'string' && v !== '' && !Number.isNaN(Date.parse(v))) return v;
  return null;
}

/** A check's rejection as a note. A lost or late answer may have gone through (unsure); 429 is "checked a moment ago";
 *  409 CERT_BACKOFF is "waits until" (its retry_at when it reads); anything else is a failure shown with the kit's words. */
export function noteOfError(e: unknown): CheckNote {
  if (outcomeOf(e, true) === 'pending') return { kind: 'unsure' };
  const x = rec(e);
  if (x?.status === 429) return { kind: 'soon' };
  if (x?.status === 409 && x.code === 'CERT_BACKOFF') return { kind: 'wait', until: retryAtOf(e) };
  return { kind: 'failed', error: e };
}

interface Kept { note: CheckNote; at: number }
const kept = new Map<string, Kept>();
const listeners = new Set<() => void>();
let version = 0;
const keyOf = (alias: string, domain: string): string => `${alias}\n${domain}`;
function put(key: string, note: CheckNote | null): void {
  if (note) kept.set(key, { note, at: Date.now() });
  else kept.delete(key);
  version++;
  for (const l of listeners) l();
}

/** The note of one domain of an alias, or null (none, or older than UNSURE_MS; a note still sending never ages). */
export function noteOf(alias: string, domain: string, now: number = Date.now()): CheckNote | null {
  const k = kept.get(keyOf(alias, domain));
  if (!k) return null;
  return k.note.kind === 'sending' || now - k.at < UNSURE_MS ? k.note : null;
}

/** When the last answer to a check of any domain of `alias` arrived (ms), or null: none kept, or older than UNSURE_MS. */
export function lastCheckAt(alias: string, now: number = Date.now()): number | null {
  let last: number | null = null;
  for (const [k, v] of kept) if (k.startsWith(`${alias}\n`) && v.note.kind !== 'sending' && now - v.at < UNSURE_MS && (last === null || v.at > last)) last = v.at;
  return last;
}

/** How often the open list is read again after a check, and for how long (the burst). */
export const REREAD_EVERY_MS = 30 * 1000;
export const REREAD_FOR_MS = 5 * 60 * 1000;
/** While any domain is not ready: how often the open list is read again, and for how long after the list was opened. The
 *  proxy's state reaches the API on its own schedule (about every 5 minutes), so a result can land after the burst. */
export const WATCH_EVERY_MS = 60 * 1000;
export const WATCH_FOR_MS = 30 * 60 * 1000;
/** The API takes one check per domain per this long: once it has passed since the last check's answer, the list is read
 *  again so the row's Check again comes back. */
export const CHECK_PACE_MS = 5 * 60 * 1000;

// A wait further out than this gets no timer (setTimeout's own limit is about 24.8 days; nobody keeps a drawer open a day).
const DEADLINE_MAX_MS = 24 * 60 * 60 * 1000;

/** The earliest time ahead at which a row that takes no check now names its next try (the CA's retry_at), in ms, or null.
 *  Read again then, so its Check again comes back in the open drawer even past the watch window. */
export function nextDeadline(rows: readonly { canCheckAgain: boolean; retryAt: string | null }[], now: number = Date.now()): number | null {
  let next: number | null = null;
  for (const r of rows) {
    if (r.canCheckAgain || !r.retryAt) continue;
    const at = Date.parse(r.retryAt);
    if (Number.isFinite(at) && at > now && (next === null || at < next)) next = at;
  }
  return next;
}

/** True while some domain of the list is not ready (any state but ok): the open list keeps watching it. */
export function needsWatch(rows: readonly { state: string }[]): boolean {
  return rows.some((r) => r.state !== 'ok');
}

/** While the list shows (the drawer is open; nothing runs once it unmounts):
 *  - burst: every REREAD_EVERY_MS for REREAD_FOR_MS after the last check's answer (`last`, lastCheckAt);
 *  - deadline: ONE read (+1 s) at the earliest of the check pace (`last` + CHECK_PACE_MS) and `deadline` (nextDeadline),
 *    when that is under 24 h away;
 *  - watch: while `watch` (needsWatch), every WATCH_EVERY_MS, for WATCH_FOR_MS after the list first showed or after
 *    the last check's answer, whichever is later (every Check again restarts the window). */
export function useHttpsRereads(last: number | null, watch: boolean, deadline: number | null, reread: () => void): void {
  // The query's refetch is a fresh function each render: the timers call the latest through this ref.
  const latest = useRef(reread);
  latest.current = reread;
  const opened = useRef<number | null>(null);
  if (opened.current === null) opened.current = Date.now();
  // The latest check seen while open: `last` goes back to null once its note ages out, the restarted window must not.
  const lastSeen = useRef<number | null>(null);
  if (last !== null && (lastSeen.current === null || last > lastSeen.current)) lastSeen.current = last;
  const since = lastSeen.current;
  useEffect(() => {
    if (last === null) return;
    const id = setInterval(() => {
      if (Date.now() - last >= REREAD_FOR_MS) clearInterval(id);
      latest.current();
    }, REREAD_EVERY_MS);
    return () => clearInterval(id);
  }, [last]);
  const pace = last === null ? null : last + CHECK_PACE_MS;
  const due = pace === null ? deadline : deadline === null ? pace : Math.min(pace, deadline);
  useEffect(() => {
    if (due === null) return;
    const wait = due + 1000 - Date.now();
    if (wait > DEADLINE_MAX_MS) return;
    const id = setTimeout(() => latest.current(), Math.max(0, wait));
    return () => clearTimeout(id);
  }, [due]);
  useEffect(() => {
    if (!watch) return;
    const until = Math.max(opened.current ?? Date.now(), since ?? 0) + WATCH_FOR_MS;
    if (Date.now() >= until) return;
    const id = setInterval(() => {
      if (Date.now() >= until) { clearInterval(id); return; }
      latest.current();
    }, WATCH_EVERY_MS);
    return () => clearInterval(id);
  }, [watch, since]);
}

/** Re-renders on every note change; read the notes with noteOf. */
export function useCheckNotes(): number {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => version,
    () => version,
  );
}

/** Asks the API to check `domain` of `alias` again, once: refused while a check of it is out or unsure. `after` runs
 *  once the answer is in (the caller reads the list again). The alias and domain are the ones captured at the press. */
export async function checkDomain(alias: string, domain: string, after?: () => void): Promise<CheckNote | null> {
  const key = keyOf(alias, domain);
  const now = noteOf(alias, domain);
  if (now?.kind === 'sending' || now?.kind === 'unsure') return null;
  put(key, { kind: 'sending' });
  let note: CheckNote;
  try {
    note = noteOfAnswer(await api(aliasRoutes.customDomainCheck, { params: { id: alias }, body: { domain }, recovers: true }));
  } catch (e) {
    note = noteOfError(e);
  }
  put(key, note);
  after?.();
  return note;
}

/** Test seam: forgets every note. */
export function resetCheckNotes(): void {
  kept.clear();
  put('', null);
}
