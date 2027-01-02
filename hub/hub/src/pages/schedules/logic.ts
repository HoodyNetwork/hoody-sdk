// Pure rules of the schedules page: presets, labels, masking, the per-source row adapters, the merged
// list and the summary. No DOM, no network. Words leave as keys ({k, ...}); words.ts turns them into text.
// Listed next runs are the kit's; the editor's preview of a cron expression is computed here (nextRuns).
import { computerHandle, stringOrEmpty as str } from '@core';
import { hash53 } from '@core/pure';
import { cleanAgentText, shownText } from '@kit';
import { cronNextRuns, cronRecognise as recognise, cronToExpr as toExpr, formatDay, hubLocale, onceByClock, onceTimer, unsureTimer, type CronKit as Kit, type CronPreset as Preset, type OnceState, type TimerSays } from '@kit/pure';
import { chatLink, links as aiLinks, loopLink } from '../ai/links';
import { routeName, toHandoff } from '../scripts/links';
import { withTimerSays } from './timerSays';

// ── Raw shapes (what the kits answer; only the fields read here) ─────────────────────────────

export interface RawCronEntry {
  user: string;
  id: string;
  name?: string | null;
  command?: string;
  /** What the entry's maker wrote beside it: a one-time timer's own time (kit/onceTimer.ts). */
  comment?: string | null;
  expires_at?: string | null;
  schedule: string;
  schedule_human?: string;
  enabled?: boolean;
  expired?: boolean;
  tz_override?: boolean;
  warnings?: string[];
  next_runs?: string[];
  run_reports?: boolean;
  revision?: string;
  last_run?: RawCronRun | null;
  /** How a one-time timer stands, by its own file (live.ts onceStates); null when it could not be read, absent while it has not answered. */
  once?: OnceState | null;
  /** What is said of a timer whose line can name more times than it has (kit/repeatTimer.ts); null or absent: nobody told. */
  timer?: TimerSays | null;
}
export interface RawCronRun {
  run_id: string;
  status: 'running' | 'finished' | 'lost';
  started_at: string;
  finished_at?: string;
  exit_code?: number;
}
export interface RawHandLine {
  user: string;
  line: number;
  schedule: string;
  schedule_human?: string;
  command: string;
}
export interface RawExec {
  scriptRel: string;
  /** The path trigger and history send; only a listed one is ever sent. */
  scriptPath?: string;
  expression: string;
  enabled?: boolean;
  nextFire?: string | number | null;
  lastFireAt?: string | number | null;
  lastFireStatus?: string | null;
}
export interface RawCurl {
  id: string;
  name?: string;
  cron: string;
  enabled?: boolean;
  next_run?: string | number | null;
  last_run?: string | number | null;
  last_status?: string;
  /** Curl leaves `data` and `form` null and `json` out when the request has no body. */
  request: { url?: string; method?: string | null; data?: unknown; json?: unknown; form?: unknown };
}
export interface RawLoop {
  id: string;
  session_id: string;
  /** The realm of its chat: its changes are sent there. */
  realm?: string;
  session_title?: string;
  /** What each run asks for. */
  prompt?: string;
  interval_ms: number;
  state: string;
  paused?: boolean;
  /** Time until the next run, counted from the moment of the answer; 0 when none is counted (due now, running, paused or over). */
  next_in_ms?: number;
  run_count?: number;
  stop_reason?: string;
  last_error?: string;
  last_run_at?: string | number | null;
  next_run_at?: string | number | null;
  last_fire?: { outcome: string; started_at?: string; ended_at?: string } | null;
}

/** How a source answered. `ok` is the only state that lists rows. `sign_in_unsure`: the agent refused for its own sign-in, and an
 *  older one does not say whether it is signed out (kit agentLogin). */
export type SourceState = 'ok' | 'private' | 'old' | 'failed' | 'down' | 'off' | 'stopped' | 'signed_out' | 'sign_in_unsure' | 'not_checked' | 'absent';

export interface Source<T> {
  state: SourceState;
  /** Every row was read (not cut by a page limit or a missing user). */
  complete: boolean;
  items: T[];
  /** Schedules saved in a program that stands still (web requests): known by number only, and none of them runs now. */
  saved?: number;
}
export interface RawSchedules {
  /** Fetch time, epoch ms. */
  now: number;
  /** The computer's own offset from UTC in seconds, when known. */
  utcOffset: number | null;
  cron: Source<RawCronEntry> & { hand: RawHandLine[]; caps: Caps };
  exec: Source<RawExec>;
  curl: Source<RawCurl>;
  /** `at`: when the loops were answered, epoch ms (`next_in_ms` counts from there); `now` when it is not given. */
  loop: Source<RawLoop> & { caps: Caps; at?: number };
  programsRunning: number;
  /** The computer these were read from (stamped by the loader). */
  computer?: string;
}
export interface Caps {
  runs?: boolean;
  run_now?: boolean;
  loop_receipts?: boolean;
  loop_list_titles?: boolean;
  trigger_receipts?: boolean;
}

// ── Helpers ─────────────────────────────────────────────────────────────────────────────

const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** RFC 3339 text or epoch ms to epoch ms; null when it is neither. */
export function ms(v: unknown): number | null {
  const t = typeof v === 'string' ? Date.parse(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(t) ? t : null;
}

// ── Presets and the preview: kit/cron.ts through @kit/pure, re-exported under the names
// this page has always used ──

export { CRON_EVERY as EVERY, cronNextRuns as nextRuns, cronRecognise as recognise, cronToExpr as toExpr, type CronField, type CronKit as Kit, type CronPreset as Preset, type CronPreview as Preview } from '@kit/pure';

// ── Names and masking ───────────────────────────────────────────────────────────────────

const TIMER = /^hoody-timer-([a-z0-9][a-z0-9-]{0,31})$/;
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;
/** An assignment that ends with its word: plain, or one closed quote. */
const WHOLE = /^\w+=(?:[^'"\\`()]*|"[^"\\`$]*"|'[^']*')$/;

export const timerName = (name: unknown): string | null => TIMER.exec(str(name))?.[1] ?? null;

export type Label = { k: 'timer'; name: string } | { k: 'name'; name: string } | { k: 'cmd'; name: string } | { k: 'unnamed' } | { k: 'script'; name: string } | { k: 'web'; method: string; host: string } | { k: 'loop'; every: number };

/** A command's label: the timer name, its own name, else the basename of its first plain word. Never more. */
export function label(name: unknown, command: unknown): Label {
  const t = timerName(name);
  const n = str(name).trim();
  if (t) return { k: 'timer', name: t };
  if (n) return { k: 'name', name: n };
  for (const w of str(command).trim().split(/\s+/)) {
    // A value that goes on after a blank (A="Bearer key" run): what follows is still the value, never the program.
    if (ASSIGN.test(w) && !WHOLE.test(w)) return { k: 'unnamed' };
    if (ASSIGN.test(w)) continue;
    const b = /[:@$'"`=]/.test(w) ? '' : w.replace(/^.*\//, '');
    return /^[A-Za-z0-9._+-]{1,40}$/.test(b) ? { k: 'cmd', name: b } : { k: 'unnamed' };
  }
  return { k: 'unnamed' };
}

/** The name a command is saved with when the person gave none (the cron program takes no entry without one): what the list would show
 *  for it, never more of the command, and a number behind it when the list `shows` that already. `unnamed`: for a command without a plain
 *  first word. */
export function nameForCommand(command: string, unnamed: string, shows: readonly { name?: unknown; command?: unknown }[]): string {
  const l = label('', command);
  const own = l.k === 'cmd' && timerName(l.name) === null ? l.name : unnamed;
  const used = new Set(shows.map((e) => { const x = label(e.name, e.command); return 'name' in x ? x.name : ''; }));
  let name = own;
  for (let n = 2; used.has(name); n++) name = `${own} ${n}`;
  return name;
}

const DOTS ='••••';
// A value stops at a control: masking as written must never cut an escape in two (what it left of the value, the readings below take).
// A control in a value costs that output its colours, nothing else.
const CTRL = String.raw`\u0000-\u0008\u000e-\u001f\u007f-\u009f`;
const VAL = `("[^"${CTRL}]*"|'[^'${CTRL}]*'|[^\\s'"&;|${CTRL}]+)`;
const MASKS: [RegExp, string][] = [
  // Scan from each `://`, not from each letter: a start per letter is quadratic on long inputs (and freezes the tab).
  [new RegExp(`(?<=[a-z0-9+.-]://)[^\\s/@'"${CTRL}]+@`, 'gi'), `${DOTS}@`],
  // A value is never exactly the scheme word: when the token after it starts with an escape, the value stops there, and masking the
  // scheme instead would leave the token for no reading to find. Only the whole word, where a value would end: a value
  // that merely starts with one (token-abc123, Basic-dXNl…, basic:abc) is masked.
  [new RegExp(`\\b((?:proxy-)?authorization|x-api-key|api[-_]key)(\\s*[:=]\\s*)((?:bearer|basic|token)\\s+)?(?!(?:bearer|basic|token)(?:[\\s'"&;|${CTRL}]|$))${VAL}`, 'gi'), `$1$2$3${DOTS}`],
  [new RegExp(`\\b(bearer)\\s+[^\\s'"${CTRL}]+`, 'gi'), `$1 ${DOTS}`],
  [new RegExp(`\\b((?:access_)?token|password|passwd|secret|api[-_]?key)=${VAL}`, 'gi'), `$1=${DOTS}`],
  [new RegExp(`(--(?:password|passwd|token|secret|api[-_]key))(=|\\s+)${VAL}`, 'gi'), `$1$2${DOTS}`],
  [new RegExp(`(^|[\\s;&|(])([A-Z_][A-Z0-9_]*)=${VAL}`, 'g'), `$1$2=${DOTS}`],
];

function applyMasks(text: string): string {
  let s = text;
  for (const [re, to] of MASKS) s = s.replace(re, to);
  return s;
}

// The two readings this text is checked as: CodeBlock's terminal reading, and the cleaner's. It is also shown raw (Detail's command
// block and copy, the fail line), where an escape is invisible and nothing reads it: a value with an escape right before one of its
// characters, which no reading masks, shows there. Masking is best effort.
const READINGS: ReadonlyArray<(s: string) => string> = [shownText, (s) => shownText(cleanAgentText(s).text)];
// A reader takes a control out and the word break with it: `note\u0007password=` reads as one word, where no name can start. So the text
// is also read with a mark before each control: the readers keep it, it breaks a word, and a value reads across it. Before the lone
// controls only, a name an escape splits stays whole; before every control, a name right after an escape gets its break. BEL stays
// where it is: it ends a title sequence.
const BREAK = '\ufffc';
const LONE = new RegExp(`[\u0000-\u0008\u000e-\u001a\u001c-\u001f\u007f]`, 'g');
const ANY = new RegExp(`[${CTRL}]`, 'g');
const PASSES: ReadonlyArray<(s: string) => string> = [(s) => s, (s) => s.replace(LONE, `${BREAK}$&`), (s) => s.replace(ANY, `${BREAK}$&`)];

/** Best effort (the screen says so): shown only behind Advanced, never in a row, toast or URL. The masks read the text as written,
 *  then as each reader shows it, so an escape or invisible character inside a name cannot hide its value. Output with nothing more
 *  to mask keeps its bytes and colours; output that had is shown as that reading, without them. */
export function mask(text: unknown): string {
  const written = applyMasks(str(text));
  for (const read of READINGS) {
    for (const pass of PASSES) {
      const seen = read(pass(written));
      const masked = applyMasks(seen).replaceAll(BREAK, '');
      if (masked !== seen.replaceAll(BREAK, '')) return masked;
    }
  }
  return written;
}

/** A web request is named by method and host only: never userinfo, path, query or headers. With no method saved,
 *  Curl sends POST when the request has a body (data, json or form) and GET otherwise. */
export function curlTarget(req: RawCurl['request'] | undefined): { method: string; host: string } {
  const m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?(\[[^\]]+\]|[^/?#:[]+)/i.exec(str(req?.url));
  const body = req != null && (req.data != null || req.json !== undefined || req.form != null);
  const fallback = body ? 'POST' : 'GET';
  const meth = str(req?.method).toUpperCase() || fallback;
  return { method: /^[A-Z]{1,10}$/.test(meth) ? meth : fallback, host: m?.[1]?.toLowerCase() ?? '' };
}

// ── Rows ────────────────────────────────────────────────────────────────────────────────

export type SrcKind = 'timer' | 'cron' | 'raw' | 'exec' | 'curl' | 'loop';
export type KindFilter = 'commands' | 'scripts' | 'web' | 'loops';

export type Next = { at: number } | { k: 'paused' | 'expired' | 'reboot' | 'tz' | 'never' | 'needs' | 'none' | 'invalid' | 'off' | 'unknown' | 'scheduled' | 'running' | 'error' | 'ended' | 'stopped' | 'due' | 'over' };
export interface Last {
  k: string;
  at?: number | null;
  n?: number | null;
  why?: string | undefined;
}
export interface Can {
  pause?: boolean;
  edit?: boolean;
  del?: boolean;
  run?: boolean;
  history?: boolean;
  change?: boolean;
  open?: boolean;
}
export interface SchedRow {
  src: SrcKind;
  kind: KindFilter;
  key: string;
  label: Label;
  /** Expression kept for the tooltip and Advanced; words come from preset. */
  sched: {
    expr?: string; human?: string; preset?: Preset; every?: number; once?: number;
    /** What the words say instead of `expr`, on the same clock: the one hour and the days of a timer whose line names more (timerSays.ts). */
    rule?: string;
    /** `expr` can name more times than it has, and nobody told which are its own: no words are made of it. */
    unsure?: true;
    zone?: 'system' | 'utc' | 'mine';
    /** A line above the entry may give its hour another time zone. The computer does not say which. */
    own?: true;
  };
  next: Next;
  /** The kit's next runs (up to five); empty when it gives none. */
  upcoming: number[];
  last: Last;
  paused: boolean;
  /** Whether its entry is switched off, where `paused` does not say so: a one-time timer that is over is never "paused". */
  off?: boolean;
  attention: boolean;
  /** When its entry goes by itself: only for a one-time timer that is over, and only while that is still to come. */
  goes?: number;
  can: Can;
  /** Why Run now is missing, as a words key suffix. */
  runWhy?: string;
  /** A loop's state word. */
  state?: { k: string; n?: number | undefined; why?: string | null };
  /** Loop run needs a confirm: resume or once. */
  confirm?: 'resume' | 'once' | undefined;
  /** What a write needs to name the entry. */
  ref: Record<string, string | number | null | undefined>;
  /** A web request's method and host (never its path, query or headers), when the address has a host. */
  target?: { method: string; host: string };
}

function base(src: SrcKind, kind: KindFilter, id: string, lab: Label, extra: Partial<SchedRow>): SchedRow {
  return { src, kind, key: `${src}:${id}`, label: lab, sched: {}, next: { k: 'unknown' }, upcoming: [], last: { k: 'unknown' }, paused: false, attention: false, can: {}, ref: {}, ...extra };
}

/** A five-field expression with a field out of its range (hour 24): the computer can never run it. Names and macros,
 *  which only the computer reads, are never judged here. */
export function badExpr(expr: string): boolean {
  const p = cronNextRuns(expr, 0, 0, 1);
  return !p.ok && p.field !== null;
}

const lastRun = (rs: RawCronRun[]): RawCronRun | null => rs.find((r) => r.status !== 'running') ?? null;

export interface CronCtx {
  runs: RawCronRun[];
  caps: Caps;
}

/** What `hoody` ends with when there is no login at all (NOT_SIGNED_IN_EXIT_CODE of the CLI's http-client.ts). Cron keeps
 *  no output, so this code is the only thing that tells the person why such a command failed. */
export const HOODY_NOT_SIGNED_IN = 77;

/** Whether a command runs `hoody` as a program: `hoody …` or `/usr/bin/hoody …` where a command starts (also after `;`,
 *  `&&`, `|`), behind variables and starters such as `sudo` or `timeout 30`. Not `hoody` as a word handed to another
 *  program: `curl` ends with 77 too, for a certificate. */
export function runsHoody(command: unknown): boolean {
  return typeof command === 'string'
    && /(?:^|[;&|({`\n])\s*(?:(?:[A-Za-z_]\w*=[^\s;&|]*|sudo|env|nohup|nice|time|timeout|exec|then|do|else|-[\w-]+|\d+[smh]?)\s+)*(?:\/[\w./-]*\/)?hoody\s+[\w-]/.test(command);
}

/** Whether a failed run of `row` ended because its `hoody` command had no login. Another program may end with 77 too. */
export function needsSignIn(row: Pick<SchedRow, 'ref'>, exit: unknown): boolean {
  return exit === HOODY_NOT_SIGNED_IN && row.ref.hoody === 1;
}

/** Commands and agent timers. Timers never read Worked and offer no Run now and no Edit. A timer is the agent's, so the
 *  Kind filter lists it under Agent with the loops, never under Commands (the tag beside its name says Agent timer).
 *  Its exit code 0 ('chat') says only that it ran: a check that found nothing new, a skipped or ended timer and, depending
 *  on the agent's version, one that could not reach the agent (it leaves a notification) end with 0 too, and a run report carries
 *  nothing else. So the words never say that a result is in the chat, nor that there was nothing to tell. */
function cronRow(e: RawCronEntry, c: CronCtx, now: number, offset: number | null): SchedRow {
  const timer = timerName(e.name) !== null;
  const runs = e.last_run && !c.runs.some((x) => x.run_id === e.last_run?.run_id) ? [...c.runs, e.last_run] : c.runs;
  const caps = c.caps;
  const r = base(timer ? 'timer' : 'cron', timer ? 'loops' : 'commands', `${e.user}/${e.id}`, label(e.name, e.command), {
    sched: { expr: str(e.schedule), human: str(e.schedule_human), zone: 'system', preset: recognise('cron', e.schedule), ...(e.tz_override ? { own: true as const } : {}) },
    // `cmd`: a fingerprint of the stored command (never its text): an editor opened without a revision sees a command
    // changed elsewhere as a change, as it does the schedule and the name.
    // `hoody`: 1 when the command runs `hoody` itself, so its exit code can be read as that command's own (needsSignIn).
    ref: { user: e.user, entry: e.id, revision: typeof e.revision === 'string' ? e.revision : null, cmd: typeof e.command === 'string' ? hash53(e.command) : null, hoody: runsHoody(e.command) ? 1 : null },
  });
  const running = runs.filter((x) => x.status === 'running').length;
  const lr = lastRun(runs);
  if (e.run_reports === false) r.last = { k: 'no_reports' };
  else if (!caps.runs) r.last = { k: 'needs_cron' };
  else if (running) r.last = { k: 'running', n: running };
  else if (lr?.status === 'lost') r.last = { k: 'lost', at: ms(lr.started_at) };
  else if (lr) r.last = lr.exit_code === 0 ? { k: timer ? 'chat' : 'worked', at: ms(lr.finished_at) } : { k: 'failed', n: lr.exit_code ?? null, at: ms(lr.finished_at) };
  else r.last = { k: 'none_since' };
  const nx = e.next_runs;
  const first = ms(nx?.[0]);
  r.next = e.enabled === false ? { k: 'paused' }
    : e.expired ? { k: 'expired' }
    : e.schedule === '@reboot' ? { k: 'reboot' }
    : e.tz_override ? { k: 'tz' }
    : e.warnings?.length ? { k: 'never' }
    : nx === undefined ? { k: 'needs' }
    : first !== null ? { at: first }
    // No run listed, and the line itself is why: a field is out of range. Said as that, never as a quiet "Not scheduled".
    : badExpr(str(e.schedule)) ? { k: 'invalid' }
    : { k: 'none' };
  r.upcoming = e.enabled === false ? [] : (nx ?? []).flatMap((x) => ms(x) ?? []).slice(0, 5);
  r.paused = e.enabled === false;
  r.attention = ['failed', 'lost'].includes(r.last.k) || ('k' in r.next && r.next.k === 'invalid');
  r.can = { pause: true, del: true, history: true, edit: !timer, run: !timer && !!caps.run_now && e.enabled !== false && !e.expired };
  if (!timer && !caps.run_now) r.runWhy = 'needs_cron';
  const once = onceTimer(e);
  if (once) return onceRow(r, once.due, e, now);
  // As timers are made today: one line for its one time. Only the words of its schedule differ, as it reads like one of every year.
  const due = e.tz_override ? null : onceByClock(e, offset, first);
  if (due !== null) {
    r.sched = { once: due, zone: 'mine' };
    r.upcoming = r.upcoming.slice(0, 1);
    // A line for every hour of its day (the second of two equal hours in autumn): it rings each hour and runs only at its time.
    if (/^\S+\s+\*\s/.test(str(e.schedule).trim()) && 'at' in r.next) {
      r.next = due > now ? { at: due } : { k: 'none' };
      r.upcoming = due > now ? [due] : [];
    }
  }
  return unsureTimer(e) && !e.tz_override ? withTimerSays(r, e.timer, offset, now) : r;
}

/** How long after its time a one-time timer can still be "due now": timer.sh makes a run up for up to an hour (LATE), at its next ring. */
const DUE_FOR = 75 * 60_000;

/** A timer that runs once, told by its own time and never by its entry's schedule: that rings every 15 minutes for some days, to make up
 *  for a computer that was off (kit/onceTimer.ts). For the same reason a reported run that ended well is no news: most of them found
 *  nothing to do. One that failed or was lost is, until its file says how the timer ended: only that file does. Once it is over, or its
 *  entry is past its end, nothing of it runs any more, so there is nothing left to pause; `off` keeps the entry's own switch, which a
 *  press sent before is proven by. */
function onceRow(r: SchedRow, due: number, e: RawCronEntry, now: number): SchedRow {
  const s = e.once ?? null;
  const over = s !== null && s.k !== 'waiting';
  const gone = !over && !!e.expired;
  // Its file is read only when its time has come, on the reader's clock or on the computer's (live.ts onceStates).
  const early = !over && !gone && now < due && e.once === undefined;
  r.sched = { once: due, zone: 'mine' };
  r.next = over ? { k: 'over' } : gone ? { k: 'expired' } : r.paused ? { k: 'paused' } : early ? { at: due } : s && now - due < DUE_FOR ? { k: 'due' } : { k: 'unknown' };
  r.upcoming = 'at' in r.next ? [due] : [];
  // Missed: the time that was missed, not the one at which that was found.
  if (over) r.last = { k: `once_${s.k}`, at: s.k === 'missed' ? due : s.at };
  else if (early) r.last = { k: 'not_yet' };
  // Its file has not answered yet: until then a failed look is no news.
  else if (e.once === undefined && !gone) r.last = { k: 'unknown', why: 'reading' };
  else if (r.last.k !== 'failed' && r.last.k !== 'lost') r.last = { k: s && !gone ? 'once_open' : 'unknown' };
  r.attention = r.last.k === 'failed' || r.last.k === 'lost';
  r.off = r.paused;
  r.paused = r.paused && !over && !gone;
  r.can = { pause: !over && !gone, del: true };
  const goes = ms(e.expires_at);
  if (over && goes !== null && goes > now) r.goes = goes;
  return r;
}

/** A hand-written crontab line the kit parsed: read-only, no results. */
export function rawRow(j: RawHandLine, i: number): SchedRow {
  return base('raw', 'commands', `${str(j.user)}/raw${j.line > 0 ? j.line : i}`, label(null, j.command), {
    sched: { expr: str(j.schedule), human: str(j.schedule_human), zone: 'system', preset: recognise('cron', j.schedule) },
    next: { k: 'unknown' },
    last: { k: 'no_reports' },
  });
}

const EXEC_LAST: Record<string, string> = { ok: 'worked', error: 'failed', timeout: 'timeout', disabled: 'skipped', skipped_overload: 'skipped', load_error: 'load_error', incompatible: 'incompatible' };
// A dynamic or catch-all script is named as the Scripts page names it, never by its bracket file name (`[id]`).
const scriptName = (p: string): string => routeName(p) ?? p.replace(/^.*\//, '').replace(/\.(?:ts|js)$/, '');

/** Scripts (exec @schedule): no switch, no Delete; Run now runs it the way its timer does. */
export function execRow(s: RawExec): SchedRow {
  const rel = str(s.scriptRel);
  const st = s.lastFireStatus;
  const k = st == null ? 'not_yet' : own(EXEC_LAST, st) ? (EXEC_LAST[st] ?? 'problem') : 'problem';
  const next = ms(s.nextFire);
  const r = base('exec', 'scripts', rel, { k: 'script', name: scriptName(rel) }, {
    sched: { expr: str(s.expression), zone: 'utc', preset: recognise('exec', s.expression) },
    next: s.enabled === false ? { k: 'off' } : next !== null ? { at: next } : { k: 'none' },
    last: { k, at: ms(s.lastFireAt), why: st === 'disabled' ? 'off' : st === 'skipped_overload' ? 'busy' : undefined },
    ref: { script: rel, handoff: toHandoff(rel), path: typeof s.scriptPath === 'string' ? s.scriptPath : null },
  });
  r.attention = k === 'failed' || k === 'timeout' || k === 'load_error';
  r.can = { run: true, history: true, change: true };
  return r;
}

const CURL_LAST: Record<string, string> = { completed: 'worked', failed: 'failed', running: 'running', pending: 'running' };

/** Web requests: last_run is when a job was submitted, never a result, unless the kit gives last_status. */
function curlRow(j: RawCurl): SchedRow {
  const t = curlTarget(j.request);
  const n = str(j.name).trim();
  const at = ms(j.last_run);
  const next = ms(j.next_run);
  const ls = j.last_status;
  const r = base('curl', 'web', j.id, n ? { k: 'name', name: n } : { k: 'web', method: t.method, host: t.host }, {
    sched: { expr: str(j.cron), zone: 'utc', preset: recognise('curl', j.cron) },
    next: j.enabled === false ? { k: 'paused' } : next !== null ? { at: next } : { k: 'none' },
    last: ls !== undefined && own(CURL_LAST, ls) ? { k: CURL_LAST[ls] ?? 'unknown', at } : at !== null ? { k: 'started', at } : { k: 'not_started' },
    ref: { job: j.id },
    ...(t.host ? { target: t } : {}),
  });
  r.paused = j.enabled === false;
  r.attention = r.last.k === 'failed';
  // Its runs come from the program's own jobs (kit/webcalls), also where the list does not say how the last one went.
  r.can = { pause: true, edit: true, del: true, history: true };
  return r;
}

const STOP: Record<string, string> = { stop_when: 'met', max_cost_usd: 'cost', max_wall_clock_ms: 'time', predicate_error: 'check' };
const LSTATE: Record<string, string> = { running: 'scheduled', firing: 'running', error: 'error', ended: 'ended', stopped: 'stopped', paused: 'paused', expired: 'expired' };
const LOOP_OUT: Record<string, string> = { ok: 'worked', error: 'failed', skipped: 'skipped' };
const LOOP_ERR = /^(?:loop turn reported an error|auto-paused after \d+ consecutive errors)$/;

const NAME_MAX = 80;
/** A loop's request as its name: on one line, a long one by its beginning, cut between words. */
function requestName(prompt: string): string {
  const one = prompt.replace(/\s+/g, ' ').trim();
  if (one.length <= NAME_MAX) return one;
  const cut = one.slice(0, NAME_MAX + 1);
  const end = cut.lastIndexOf(' ');
  return `${end > NAME_MAX / 2 ? cut.slice(0, end) : Array.from(one.slice(0, NAME_MAX)).slice(0, -1).join('')}…`;
}

/** Agent loops: state, last result and next run are three separate facts, never derived from the prompt. The prompt only names a loop
 *  whose chat's title was not sent. */
export function loopRow(l: RawLoop, c: { caps: Caps; now: number }): SchedRow {
  const caps = c.caps;
  const st = str(l.state);
  const s: NonNullable<SchedRow['state']> = { k: own(LSTATE, st) ? (LSTATE[st] ?? 'unknown') : 'unknown' };
  if (st === 'ended') s.n = l.run_count;
  if (st === 'stopped') s.why = (l.stop_reason && STOP[l.stop_reason]) || null;
  const lf = l.last_fire;
  const le = str(l.last_error);
  let last: Last;
  if (caps.loop_receipts) last = { k: (lf && LOOP_OUT[lf.outcome]) || 'not_yet', at: lf ? (ms(lf.ended_at) ?? ms(lf.started_at)) : null };
  else if (LOOP_ERR.test(le)) last = { k: 'failed', at: ms(l.last_run_at) };
  else if (le.startsWith('skipped: ')) last = { k: 'skipped' };
  else if (le) last = { k: 'problem' };
  else last = ms(l.last_run_at) !== null ? { k: 'ended_at', at: ms(l.last_run_at) } : { k: 'not_yet' };
  const name = (caps.loop_list_titles && str(l.session_title).trim()) || requestName(str(l.prompt));
  const left = l.next_in_ms;
  const na = ms(l.next_run_at) ?? (l.paused !== true && typeof left === 'number' && left > 0 ? c.now + left : null);
  const r = base('loop', 'loops', `${str(l.session_id)}/${str(l.id)}`, name ? { k: 'name', name } : { k: 'loop', every: l.interval_ms }, {
    state: s,
    last,
    next: s.k !== 'scheduled' ? ({ k: s.k } as Next) : na !== null ? { at: na } : { k: 'none' },
    sched: { every: l.interval_ms },
    ref: { sid: str(l.session_id), loop: str(l.id), ...(str(l.realm) ? { realm: str(l.realm) } : {}) },
  });
  const ended = ['ended', 'expired', 'stopped'].includes(st);
  const ok = /^loop_[0-9a-f]{8}$/.test(str(l.id));
  r.paused = st === 'paused' || st === 'error';
  r.attention = st === 'error' || last.k === 'failed';
  const go = ok && !ended && s.k !== 'unknown';
  r.can = { run: go, pause: go, del: ok, open: true };
  if (ended) r.runWhy = st;
  r.confirm = st === 'error' ? 'resume' : st === 'paused' ? 'once' : undefined;
  return r;
}

/** The chat a loop runs in, as an address on the AI page: its own session, in the realm its row names, on the computer `at` the row
 *  was read from. '' when any of them is not known for certain (an older agent's row names no realm): nothing is guessed. */
export function chatIn(row: Pick<SchedRow, 'src' | 'ref'>, at: { id: string; name: string } | null): string {
  const { sid, realm, computer } = row.ref;
  if (row.src !== 'loop' || !at || (computer !== undefined && computer !== at.id)) return '';
  return typeof sid === 'string' && typeof realm === 'string' ? chatLink({ computer: computerHandle(at), realm, sid, id: at.id }) : '';
}

/** A loop's own page on its own computer, where it is also changed, given a later end or started again. '' wherever its chat can't be
 *  linked either: then this page's own details show it. */
export function loopIn(row: Pick<SchedRow, 'src' | 'ref'>, at: { id: string; name: string } | null): string {
  const { sid, realm, loop } = row.ref;
  return at && chatIn(row, at) && typeof loop === 'string' ? loopLink({ computer: computerHandle(at), realm: String(realm), sid: String(sid), id: at.id }, loop) : '';
}

/** The window that repeats a request in a chat that is already open. */
export const NEW_LOOP = `${aiLinks.loops}?win=new-loop`;

// ── List and summary ────────────────────────────────────────────────────────────────────

const nameOf = (r: SchedRow): string => ('name' in r.label ? r.label.name : 'host' in r.label ? r.label.host : '');

/** When a row runs next, or the time that has just come for one that is due now; null when there is none. */
const timeOf = (r: SchedRow): number | null => ('at' in r.next ? r.next.at : r.next.k === 'due' ? (r.sched.once ?? null) : null);

/** One list sorted by next run (rows with a time first), then name, then key. */
export function merge(rows: readonly SchedRow[]): SchedRow[] {
  const at = timeOf;
  return [...rows].sort((a, b) => {
    const x = at(a);
    const y = at(b);
    if ((x !== null) !== (y !== null)) return x !== null ? -1 : 1;
    if (x !== null && y !== null && x !== y) return x - y;
    return nameOf(a).localeCompare(nameOf(b), hubLocale(), { numeric: true }) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  });
}

/** The saved line has a field out of range: it is listed, and it never runs. */
export const isInvalid = (r: SchedRow): boolean => 'k' in r.next && r.next.k === 'invalid';

export type SourceKey = 'cron' | 'exec' | 'curl' | 'loop';
export const SOURCE_KEYS: readonly SourceKey[] = ['cron', 'exec', 'curl', 'loop'];

export interface Model {
  rows: SchedRow[];
  /** Per source: how it answered. */
  sources: Record<SourceKey, { state: SourceState; complete: boolean; count: number; saved?: number }>;
  total: number;
  /** Some source did not answer completely: every count is "at least". */
  atLeast: boolean;
  unchecked: SourceKey[];
  next: SchedRow | null;
  failedToday: number;
  programsRunning: number;
  /** Rows the kit parsed but cannot be edited here. */
  empty: boolean;
}

/** Builds the merged model from the raw sources. Rows of a source that did not answer are absent. `mine`: the person's
 *  own IANA zone, the day "failed today" counts in when the computer's offset is not known (the history's labels use
 *  the same zone: words.whenText). */
export function model(raw: RawSchedules, mine = 'utc'): Model {
  const { now } = raw;
  const rows: SchedRow[] = [];
  const cronRows = raw.cron.items.map((e) => cronRow(e, { runs: [], caps: raw.cron.caps }, now, raw.utcOffset));
  rows.push(...cronRows, ...raw.cron.hand.map(rawRow));
  rows.push(...raw.exec.items.map(execRow));
  rows.push(...raw.curl.items.map(curlRow));
  rows.push(...raw.loop.items.map((l) => loopRow(l, { caps: raw.loop.caps, now: raw.loop.at ?? now })));
  for (const r of rows) if (!r.upcoming.length && 'at' in r.next) r.upcoming = [r.next.at];
  const merged = merge(rows);
  if (raw.computer) for (const r of merged) r.ref = { ...r.ref, computer: raw.computer };
  const sources = {} as Model['sources'];
  const unchecked: SourceKey[] = [];
  for (const k of SOURCE_KEYS) {
    const s = raw[k];
    sources[k] = { state: s.state, complete: s.complete, count: s.items.length + (k === 'cron' ? raw.cron.hand.length : 0), ...(s.saved ? { saved: s.saved } : {}) };
    if (!s.complete) unchecked.push(k);
  }
  const zone = raw.utcOffset ?? mine;
  // A line that can never run needs a look, but it did not fail today: only a row whose last run went wrong counts.
  // "Today" is the day on the clock the row's History is written in (UTC for scripts and web requests, the
  // reader's own for a one-time timer, else the computer's), so the count and the History rows beside it always agree.
  const failedToday = merged.filter((r) => {
    if (!r.attention || (isInvalid(r) && !['failed', 'lost'].includes(r.last.k)) || r.last.at == null) return false;
    const z = r.sched.zone === 'utc' ? 'utc' : r.sched.zone === 'mine' ? mine : zone;
    const today = dayIndex(now, z);
    return today !== null && dayIndex(r.last.at, z) === today;
  }).length;
  return {
    rows: merged,
    sources,
    total: merged.length,
    atLeast: unchecked.length > 0,
    unchecked,
    // Not simply the first row: one that is due now stands before it, and has no time still to come.
    next: merged.find((r) => 'at' in r.next) ?? null,
    failedToday,
    programsRunning: raw.programsRunning,
    empty: unchecked.length === 0 && merged.length === 0,
  };
}

/** The two chip groups of the list: what kind of schedule, and which need a look. */
export const KIND_FILTERS = ['commands', 'scripts', 'web', 'loops'] as const;
export const SHOW_FILTERS = ['paused', 'attention'] as const;

/** The status chips a row answers to. */
export const statusOf = (r: SchedRow): ('paused' | 'attention')[] => [...(r.paused ? (['paused'] as const) : []), ...(r.attention ? (['attention'] as const) : [])];

/** When a row runs next, for sorting: soonest first, rows without a time last. */
export const nextAt = (r: SchedRow): number => timeOf(r) ?? Number.MAX_SAFE_INTEGER;

/** Failing rows sort first, then the paused ones, then the rest. */
export const attentionRank = (r: SchedRow): number => (r.attention ? 0 : r.paused ? 2 : 1);

/** What a row's search matches on: its name, its schedule in words and its kind, never a command. */
export const searchWords = (r: SchedRow, words: string): string[] => [words, r.src];

// ── Time words ──────────────────────────────────────────────────────────────────────────

/** The calendar day of an instant in a zone (an IANA name, 'utc', or a fixed offset in seconds east of UTC), as a
 *  day number (days since 1970-01-01 there). Every "today" and "yesterday" of the page counts from it, so the history
 *  labels and the failed-today count agree. null when the zone is unknown here. The parts are read in a fixed format
 *  (latin digits), never shown. */
export function dayIndex(at: number, zone: string | number): number | null {
  if (!Number.isFinite(at)) return null;
  if (typeof zone === 'number') return Math.floor((at + zone * 1000) / 86400000);
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone === 'utc' ? 'UTC' : zone, year: 'numeric', month: 'numeric', day: 'numeric', numberingSystem: 'latn' }).formatToParts(at);
    const n = (k: string): number => Number(parts.find((x) => x.type === k)?.value);
    const d = Date.UTC(n('year'), n('month') - 1, n('day')) / 86400000;
    return Number.isFinite(d) ? d : null;
  } catch {
    return null;
  }
}

/** How long a run took: both times known and in order, else null (never NaN or a negative span). */
export function tookMs(started: number | null, finished: number | null): number | null {
  return started !== null && finished !== null && Number.isFinite(started) && Number.isFinite(finished) && finished >= started ? finished - started : null;
}

/** Clock text in an IANA zone, 'utc', or a fixed offset in seconds east of UTC, with its day when asked, and with the year of a
 *  day in another year than today's there. null when the zone is unknown here. */
export function clock(at: number, zone: string | number, lang: string, withDate: boolean, now: number = Date.now()): string | null {
  const time: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  if (withDate) return dayIn(at, zone, lang, { ...time, month: 'short', day: 'numeric' }, now);
  try {
    return new Intl.DateTimeFormat(lang, { ...time, timeZone: typeof zone === 'string' && zone !== 'utc' ? zone : 'UTC' }).format(typeof zone === 'number' ? at + zone * 1000 : at);
  } catch {
    return null;
  }
}

/** The day alone ("Oct 21", "21 okt", "21 أكتوبر"; "Oct 21, 2025" in another year) in the same zones as `clock`. null when the
 *  zone is unknown here. */
export function dayText(at: number, zone: string | number, lang: string, now: number = Date.now()): string | null {
  return dayIn(at, zone, lang, { month: 'short', day: 'numeric' }, now);
}

function dayIn(at: number, zone: string | number, locale: string, parts: Intl.DateTimeFormatOptions, now: number): string | null {
  // A fixed offset is no zone Intl knows: both moments are moved by it and read in UTC.
  const east = typeof zone === 'number' ? zone * 1000 : 0;
  try {
    return Number.isFinite(at) ? formatDay(at + east, { ...parts, timeZone: typeof zone === 'string' && zone !== 'utc' ? zone : 'UTC' }, { now: now + east, locale }) : null;
  } catch {
    return null;
  }
}

/** Whether Run now needs a keyed retry or only a read-back after an unconfirmed outcome. */
const RETRY_CONTENT = new Set(['create', 'edit', 'pause', 'del', 'curl.pause', 'curl.edit', 'curl.del', 'loop.pause', 'loop.del']);
export type Act = 'create' | 'edit' | 'pause' | 'del' | 'run' | 'exec.run' | 'curl.pause' | 'curl.edit' | 'curl.del' | 'loop.pause' | 'loop.run' | 'loop.del';

/** After an unconfirmed outcome: 'try' repeats the same request (a repeat cannot do it twice), else only 'check'. */
export function retry(act: Act, caps?: Caps): 'try' | 'check' {
  if (RETRY_CONTENT.has(act)) return 'try';
  if (act === 'run') return caps?.run_now ? 'try' : 'check';
  if (act === 'exec.run') return caps?.trigger_receipts ? 'try' : 'check';
  if (act === 'loop.run') return caps?.loop_receipts ? 'try' : 'check';
  return 'check';
}

/** The act a row's own source uses for a pause, run or delete. */
export function actFor(row: SchedRow, verb: 'pause' | 'run' | 'del' | 'edit'): Act {
  if (row.src === 'curl') return verb === 'run' ? 'run' : (`curl.${verb}` as Act);
  if (row.src === 'loop') return `loop.${verb === 'edit' ? 'pause' : verb}` as Act;
  if (row.src === 'exec') return 'exec.run';
  return verb;
}

// ── Hand-off from Scripts ───────────────────────────────────────────────────────────────

// One implementation for every page that links to Scripts (scripts/links.ts, the only import allowed from there).
export { fromHandoff, normRel, toHandoff } from '../scripts/links';

// ── Editor ──────────────────────────────────────────────────────────────────────────────

export const MAX_NAME = 120;
export const MAX_COMMAND = 4096;
export const oneLine = (s: string): boolean => !/[\r\n]/.test(s);

export interface Draft {
  name: string;
  command: string;
  kind: Preset['k'];
  every: number;
  minute: number;
  hour: number;
  days: number[];
  dom: number;
  custom: string;
  runAs: 'user' | 'root';
}

export const emptyDraft = (): Draft => ({ name: '', command: '', kind: 'daily', every: 15, minute: 0, hour: 8, days: [1], dom: 1, custom: '', runAs: 'user' });

/** A draft that starts from a saved preset (the command is never loaded on edit). */
export function draftFrom(row: SchedRow, name: string): Draft {
  const d = { ...emptyDraft(), name };
  const p = row.sched.preset;
  if (!p) return d;
  d.kind = p.k;
  if (p.k === 'every') d.every = p.n;
  if (p.k === 'hourly') d.minute = p.m;
  if (p.k === 'daily' || p.k === 'weekdays' || p.k === 'weekly' || p.k === 'monthly') {
    d.hour = p.h;
    d.minute = p.m;
  }
  if (p.k === 'weekly') d.days = p.days;
  if (p.k === 'monthly') d.dom = p.d;
  if (p.k === 'custom') d.custom = p.expr;
  return d;
}

export function draftExpr(kit: Kit, d: Draft): string | null {
  switch (d.kind) {
    case 'custom': return d.custom.trim() || null;
    case 'every': return toExpr(kit, { k: 'every', n: d.every });
    case 'hourly': return toExpr(kit, { k: 'hourly', m: d.minute });
    case 'daily': return toExpr(kit, { k: 'daily', h: d.hour, m: d.minute });
    case 'weekdays': return toExpr(kit, { k: 'weekdays', h: d.hour, m: d.minute });
    case 'weekly': return toExpr(kit, { k: 'weekly', h: d.hour, m: d.minute, days: d.days });
    case 'monthly': return toExpr(kit, { k: 'monthly', d: d.dom, h: d.hour, m: d.minute });
    case 'reboot': return toExpr(kit, { k: 'reboot' });
  }
}

export type DraftProblem = 'name' | 'command' | 'when' | 'curl';

/** What stops a save, if anything. Editing keeps a saved command when the field is left empty. */
export function problem(kit: Kit, d: Draft, creating: boolean): DraftProblem | null {
  if (d.name.length > MAX_NAME || !oneLine(d.name)) return 'name';
  if (kit !== 'curl' && ((creating && !d.command.trim()) || d.command.length > MAX_COMMAND || !oneLine(d.command))) return 'command';
  const expr = draftExpr(kit, d);
  if (expr === null) return 'when';
  if (kit === 'curl' && d.kind === 'custom' && !/^\S+( \S+){5,6}$/.test(expr)) return 'curl';
  return null;
}

/** A new web address: GET, or POST with its data. */
export interface NewWeb { url: string; post: boolean; body: string }
/** A create as its proof looks for it in the list. */
export interface Created { user: string; schedule: string; command: string; name: string; web?: NewWeb }

/** The saved web requests with this time, address and method. A program that stands still with nothing saved in it holds none;
 *  any other list that is not complete proves nothing. */
function countWeb(raw: RawSchedules, schedule: string, w: NewWeb): number | null {
  if (!raw.curl.complete || (raw.curl.state !== 'ok' && raw.curl.state !== 'stopped')) return null;
  const method = w.post ? 'POST' : 'GET';
  return raw.curl.items.filter((j) => j.cron === schedule && j.request?.url === w.url && (str(j.request?.method).toUpperCase() || 'GET') === method).length;
}

/** What a fresh read of the list says about a change whose answer was lost. */
export type Proof = 'proven' | 'unproven' | 'unreadable';

const SOURCE_OF: Partial<Record<Act, SourceKey>> = {
  pause: 'cron', del: 'cron', run: 'cron', edit: 'cron', create: 'cron', 'exec.run': 'exec', 'curl.pause': 'curl', 'curl.edit': 'curl', 'curl.del': 'curl', 'loop.pause': 'loop', 'loop.run': 'loop', 'loop.del': 'loop',
};

/**
 * Only a read that is ok and complete proves anything: a source that is down answers an empty list,
 * which must never read as "deleted". A run cannot be proven by reading the list; 'unproven' ends in the
 * person's Dismiss, which releases the lock (a repeat replays the same key).
 */
export function proofOf(fresh: Model, row: SchedRow, op: { act: Act; enabled?: boolean; expr?: string }): Proof {
  const k = SOURCE_OF[op.act];
  const src = k ? fresh.sources[k] : undefined;
  if (!src || src.state !== 'ok' || !src.complete) return 'unreadable';
  const after = fresh.rows.find((r) => r.key === row.key);
  if (op.act === 'del' || op.act === 'curl.del' || op.act === 'loop.del') return after ? 'unproven' : 'proven';
  if (op.enabled !== undefined && after) return (after.off ?? after.paused) === !op.enabled ? 'proven' : 'unproven';
  if (op.expr !== undefined && after) return after.sched.expr === op.expr ? 'proven' : 'unproven';
  return 'unproven';
}

/**
 * Whether a fresh, complete read shows the edit that was sent. Every field sent must read back: the schedule, the
 * name (a command's), and the entry's revision must have moved when one was sent. A typed command is never read
 * back, so without a revision to move it cannot be proven. `after` is the entry as the fresh read shows it.
 */
export function editProven(sent: { row: SchedRow; name: string; command: string; schedule: string }, after: SchedRow | undefined, afterCommand: string | null = null): boolean {
  if (!after || after.sched.expr !== sent.schedule) return false;
  if (sent.row.src === 'curl') return true;
  // Only a stored name reads back as a name: an unnamed entry's label is its command's basename, not a name.
  if (storedName(after) !== sent.name) return false;
  const was = typeof sent.row.ref.revision === 'string' ? sent.row.ref.revision : '';
  const now = typeof after.ref.revision === 'string' ? after.ref.revision : '';
  if (!was) return !sent.command.trim();
  if (!now || now === was) return false;
  // A moved revision proves only that something changed: a typed command must read back as sent (another edit may have
  // moved the revision with a different command).
  return !sent.command.trim() || afterCommand === sent.command;
}

/** A command entry's own stored name ('' when it has none). The label of an unnamed entry is its command's basename,
 *  shown only: an edit starts from, and is proven against, the stored name. */
export const storedName = (r: SchedRow): string => (r.label.k === 'name' ? r.label.name : '');

/** The command a fresh list shows for a cron entry; null when the entry is absent or the list hides its command. */
export function commandOf(raw: RawSchedules, row: SchedRow): string | null {
  if (raw.cron.state !== 'ok') return null;
  const e = raw.cron.items.find((x) => x.user === row.ref.user && x.id === row.ref.entry);
  return e && typeof e.command === 'string' ? e.command : null;
}

/**
 * The baseline of a create: how many matching entries a FRESH read (taken just before the send) shows. null when that
 * read could not be taken or cannot prove anything; then no later read can prove the create.
 */
export function createBaseline(fresh: RawSchedules | null | undefined, a: Created): number | null {
  return fresh ? countCreated(fresh, a) : null;
}

/** A create is proven only by a complete read showing more matching entries than the baseline did. */
export const createProven = (before: number | null, now: number | null): boolean => before !== null && now !== null && now > before;

/**
 * How many commands in the cron list read as this create (same user, schedule and command, and the same name
 * when one was given). null when the list cannot prove anything (the source did not answer completely, or an
 * entry hides its command). A create is proven by this count rising above the count before it was sent.
 */
export function countCreated(raw: RawSchedules, a: Created): number | null {
  if (a.web) return countWeb(raw, a.schedule, a.web);
  if (raw.cron.state !== 'ok' || !raw.cron.complete) return null;
  let n = 0;
  for (const e of raw.cron.items) {
    if (e.user !== a.user || e.schedule !== a.schedule) continue;
    if (typeof e.command !== 'string') return null;
    if (e.command === a.command && (!a.name || e.name === a.name)) n++;
  }
  return n;
}

/** Whether an open Run now / Delete question still fits its row: a loop's question (turn it back on, or run once)
 *  stands only while the row still asks that same one; a poll that changes it closes the dialog instead of rewording it. */
export function confirmStands(asked: { kind: 'delete' | 'loop'; variant?: SchedRow['confirm'] }, row: SchedRow): boolean {
  return asked.kind !== 'loop' || (row.confirm !== undefined && row.confirm === asked.variant);
}
