// Words for the keyed values logic.ts returns. Nothing here decides anything; it only spells.
import { formatRelative, type Tone, type Translate } from '@kit';
import { hubLocale } from '@kit';
import { type CronClock, cronFits, cronText, onceTime } from '@kit/pure';
import type { Kit, Label, Last, Next, Preset, SchedRow, SourceKey, SourceState } from '../logic';
import { clock, dayIndex, dayText, recognise } from '../logic';
import { offsetOf } from '../newTime';
import type strings from '../strings.en.json';

export type T = Translate<typeof strings>;

export const pad = (n: number): string => String(n).padStart(2, '0');
const at = (h: number, m: number): string => `${pad(h)}:${pad(m)}`;

export function labelText(t: T, l: Label): string {
  switch (l.k) {
    case 'timer': return t('label.timer', { name: l.name });
    case 'name': case 'cmd': case 'script': return l.name;
    case 'unnamed': return t('label.unnamed');
    case 'web': return l.host ? t('label.webHost', { method: l.method, host: l.host }) : t('label.web');
    case 'loop': return t('label.loop');
  }
}

/** Why a save was refused, by the code the cron or the web program answered with. */
const SAVE_NO: Readonly<Record<string, 'no.exists' | 'no.invalid' | 'no.badUrl' | 'no.changed' | 'no.gone' | 'e.badName' | 'e.badCmd'>> = {
  EXISTS: 'no.exists', ENTRY_EXISTS: 'no.exists', INVALID: 'no.invalid', INVALID_SCHEDULE: 'no.invalid', INVALID_CRON_EXPRESSION: 'no.invalid',
  INVALID_EXPIRES_AT: 'no.invalid', EXPIRES_IN_PAST: 'no.invalid', INVALID_URL: 'no.badUrl', INVALID_NAME: 'e.badName', INVALID_COMMAND: 'e.badCmd',
  CHANGED: 'no.changed', PRECONDITION_FAILED: 'no.changed', GONE: 'no.gone', ENTRY_NOT_FOUND: 'no.gone',
};
export const saveRefused = (t: T, code: string): string => t(SAVE_NO[code.toUpperCase()] ?? 'no.generic');

/** "5 minutes", "2 hours": the whole units an interval is made of. */
function durationText(t: T, msec: number): string {
  const s = Math.max(1, Math.round(msec / 1000));
  if (s < 60) return t('dur.s', { count: s });
  const m = Math.round(s / 60);
  if (m < 60) return t('dur.min', { count: m });
  const h = Math.round(m / 60);
  if (h < 48) return t('dur.h', { count: h });
  return t('dur.d', { count: Math.round(h / 24) });
}

const weekday = (d: number): string => new Intl.DateTimeFormat(hubLocale(), { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + d));

/** The clock a rule's hours are kept on, by its short name in every language ("UTC", "UTC+8"): only when it shows another
 *  hour than the reader's own, else nothing (nor when the computer's clock is not known). */
export function zoneName(zone: Zone, source: ZoneSource | undefined, now: number): string {
  const off = source === 'mine' ? null : source === 'utc' ? 0 : zone.offset;
  return off === null || off === offsetOf(zone.mine, now) ? '' : utcName(off);
}
function utcName(off: number): string {
  const min = Math.round(Math.abs(off) / 60);
  return min === 0 ? 'UTC' : `UTC${off < 0 ? '-' : '+'}${Math.floor(min / 60)}${min % 60 ? `:${pad(min % 60)}` : ''}`;
}
/** The same for one schedule. One with a time zone of its own names none here: which one is not known, and its next run says so. */
export const ruleZone = (zone: Zone, r: SchedRow, now: number): string => (r.sched.own ? '' : zoneName(zone, r.sched.zone, now));
/** A rule's clock (cronText), and whether it is one of its own that has no name here. */
export type RuleClock = CronClock & { unnamed?: true };

/** Every distance two clocks can have, in minutes. */
const APART = Array.from({ length: 113 }, (_, i) => (i - 56) * 15);
/** Whether one run (`local`, as in cronFits) could also belong to this rule kept hours away, read in other words: 12:00 fits "09:00 to
 *  17:00" on many clocks, and "Every day at 12:00" on one only. */
const couldBeAnother = (expr: string, local: number): boolean => {
  const here = cronText(expr);
  return APART.some((far) => far !== 0 && cronFits(expr, far, local) && cronText(expr, { ahead: far }) !== here);
};

/** How a rule kept on another clock is moved to the reader's: by how much, and that clock's name. The words never contradict the next
 *  run beside them: where the moved rule does not hold it (a clock that is not known, a time zone of the schedule's own, clocks that
 *  change before it), the rule stays on its own clock and says so. On a clock that is not known one run proves the reader's hours only
 *  where no other clock would give it too. */
export function ruleClock(zone: Zone, r: SchedRow, now: number): RuleClock {
  const off = r.sched.own ? null : r.sched.zone === 'utc' ? 0 : r.sched.zone === 'mine' ? null : zone.offset;
  const at = 'at' in r.next ? r.next.at : null;
  const mine = offsetOf(zone.mine, at ?? now);
  const ahead = off === null ? 0 : Math.round((mine - off) / 60);
  const expr = r.sched.rule ?? r.sched.expr ?? '';
  const unsure = off === null && (r.sched.own === true || r.sched.zone !== 'mine');
  const fits = at === null ? !r.sched.own : cronFits(expr, ahead, at + mine * 1000) && !(unsure && couldBeAnother(expr, at + mine * 1000));
  // Both clocks show the same hour now and change together before that run: the rule holds it as it is written.
  if (!fits && off !== null && at !== null && off === offsetOf(zone.mine, now) && cronFits(expr, 0, at + mine * 1000)) return {};
  if (!fits) return off === null ? { unnamed: true } : { own: utcName(off) };
  return ahead !== 0 && off !== null ? { ahead, own: utcName(off) } : {};
}

/** The schedule in words: "Every hour at :55", "Every day at 08:00", on the reader's clock when `clock` moves it there (ruleClock);
 *  with only the name of its own clock (ruleZone) on that one, named. The expression itself goes in a tooltip. */
export function scheduleText(t: T, r: SchedRow, clock: RuleClock = {}): string {
  if (r.sched.once !== undefined) return t('p.once', { at: onceTime(r.sched.once) });
  if (r.sched.every !== undefined) return t('p.interval', { d: durationText(t, r.sched.every) });
  if (r.sched.unsure) return t('next.unknown');
  const expr = r.sched.rule ?? r.sched.expr ?? '';
  const said = cronText(expr, clock);
  if (said !== null) return clock.unnamed ? t('p.itsClock', { rule: said }) : said;
  // What the words can't say (a day of the month together with a weekday) is as the program wrote it, on its own clock.
  const written = r.sched.human || expr;
  return written && clock.own ? `${written} (${clock.own})` : written;
}

/** What pointing at a rule says: its hours on its own clock where they were moved, and the expression. */
export function ruleTip(t: T, r: SchedRow, clock: CronClock = {}): string | undefined {
  if (!r.sched.expr) return undefined;
  const tip = t('tip.expr', { expr: r.sched.expr });
  return clock.ahead && clock.own && r.sched.every === undefined && !r.sched.unsure ? `${cronText(r.sched.rule ?? r.sched.expr, { own: clock.own }) ?? ''}\n${tip}`.trim() : tip;
}

function presetText(t: T, p: Exclude<Preset, { k: 'custom' }>, on: string): string {
  const hour = (h: number, m: number): string => (on ? `${at(h, m)} ${on}` : at(h, m));
  switch (p.k) {
    case 'reboot': return t('p.reboot');
    case 'every': return t('p.every', { d: t('dur.min', { count: p.n }) });
    case 'hourly': return t('p.hourly', { m: pad(p.m) });
    case 'daily': return t('p.daily', { at: hour(p.h, p.m) });
    case 'weekdays': return t('p.weekdays', { at: hour(p.h, p.m) });
    case 'weekly': return t('p.weekly', { days: p.days.map(weekday).join(', '), at: hour(p.h, p.m) });
    case 'monthly': return t('p.monthly', { d: p.d, at: hour(p.h, p.m) });
  }
}

/** What an expression typed in the editor means, in words: every minute, every n minutes (only when n divides 60: cron
 *  steps restart each hour, so `*\/7` is not every 7 minutes), or a preset as the list names it. Anything else is null
 *  (the editor still shows its next runs). A web request must already be in the shape logic.problem accepts (single
 *  spaces) with a leading seconds field of 0, so no words show beside its format error. `on`: as in scheduleText. */
export function exprText(t: T, kit: Kit, expr: string, on = ''): string | null {
  const e = kit === 'curl' ? expr.trim() : expr.trim().replace(/\s+/g, ' ');
  const f = kit === 'curl' ? (/^0 (\S+ \S+ \S+ \S+ \S+)$/.exec(e)?.[1] ?? null) : e;
  if (f === null) return null;
  if (f === '* * * * *') return t('p.everyMinute');
  const n = /^\*\/(\d{1,2}) \* \* \* \*$/.exec(f);
  if (n) {
    const k = Number(n[1]);
    return k >= 1 && k < 60 && 60 % k === 0 ? t('p.every', { d: t('dur.min', { count: k }) }) : null;
  }
  const p = recognise(kit, e);
  return p.k === 'custom' ? null : presetText(t, p, on);
}

export interface Zone {
  /** The computer's offset from UTC in seconds, when known. */
  offset: number | null;
  /** Your own IANA zone. */
  mine: string;
}

const MINUTE = 60000;
const HOUR = 60 * MINUTE;

/** How far away a run is, in words. As the kit's formatRelative, with two differences a list of runs needs:
 *  under two hours it counts minutes (runs 53 and 68 minutes away are not both "in 1 hour"), and where the kit counts
 *  days (from 22 hours on) it counts calendar days on the clock the run's date is written in (`zone`), so "tomorrow" is
 *  always the day after the one that clock shows now, and a run later on the same day is counted in hours. */
export function relText(when: number, now: number, zone: string | number): string {
  const diff = when - now;
  const abs = Math.abs(diff);
  if (abs >= 45 * MINUTE && abs < 2 * HOUR && Math.round(abs / MINUTE) !== 60) return new Intl.RelativeTimeFormat(hubLocale(), { numeric: 'auto' }).format(Math.round(diff / MINUTE), 'minute');
  if (abs >= 22 * HOUR && abs < 30 * 24 * HOUR) {
    const a = dayIndex(when, zone);
    const b = dayIndex(now, zone);
    // Later on the same calendar day stays in hours: "in 23 hours", never "tomorrow".
    if (a !== null && b !== null) return new Intl.RelativeTimeFormat(hubLocale(), { numeric: 'auto' }).format(a === b ? Math.round(diff / HOUR) : a - b, a === b ? 'hour' : 'day');
  }
  return formatRelative(when, now);
}

/** How long ago a run ended, in the words of every page. `now` is when the list began to load: one that ended while it did is just over, never still to come. */
export const agoText = (at: number, now: number): string => formatRelative(Math.min(at, now), now);

type ZoneSource = 'system' | 'utc' | 'mine';
/** The clock a row's times are written on: UTC for scripts and web requests, yours for a one-time timer, else the computer's, else yours. */
export const zoneOf = (zone: Zone, source: ZoneSource | undefined): string | number => (source === 'utc' ? 'utc' : source === 'mine' ? zone.mine : zone.offset ?? zone.mine);

const NEXT_KEYS = ['paused', 'expired', 'reboot', 'tz', 'never', 'needs', 'none', 'invalid', 'off', 'unknown', 'running', 'error', 'ended', 'stopped', 'due', 'over'] as const;

export function nextText(t: T, r: SchedRow, now: number, zone: Zone): string {
  const n: Next = r.next;
  if ('at' in n) return runLine(t, n.at, now, zone, r.sched.zone);
  if (r.state && n.k === r.state.k) return loopText(t, r);
  return (NEXT_KEYS as readonly string[]).includes(n.k) ? t(`next.${n.k}` as 'next.paused') : t('next.unknown');
}

/** A row with its times on the reader's own clock: a list over several computers shows one clock, and each rule names its own. */
export const onYours = <R extends SchedRow>(r: R): R => ({ ...r, sched: { ...r.sched, zone: 'mine' } });

/** The short next-run line for table cells:relative time, then the hour on the clock the row's rule is kept on, named when it is not the reader's. */
export function nextShort(t: T, r: SchedRow, now: number, zone: Zone): { rel: string; clock: string | null } | null {
  if (!('at' in r.next)) return null;
  const z = zoneOf(zone, r.sched.zone);
  const hour = clock(r.next.at, z, hubLocale(), Math.abs(r.next.at - now) >= 20 * 3600000, now);
  const on = zoneName(zone, r.sched.zone, now);
  void t;
  return { rel: relText(r.next.at, now, z), clock: hour && on ? `${hour} ${on}` : hour };
}

/** A list cell's next run: the short form when there is a time; a schedule that runs when the computer starts says
 *  "At start", so the row does not say "When the computer starts" in its Schedule and its Next run alike. */
export function nextCellText(t: T, r: SchedRow, now: number, zone: Zone): string {
  const n = nextShort(t, r, now, zone);
  if (n) return n.rel;
  return 'k' in r.next && r.next.k === 'reboot' ? t('next.rebootShort') : nextText(t, r, now, zone);
}

export function loopText(t: T, r: SchedRow): string {
  const s = r.state;
  if (!s) return '';
  // No count is not a count of zero, and zero has its own words: many languages put 0 in the form that says "once".
  if (s.k === 'ended') return typeof s.n !== 'number' ? t('loop.endedUnknown') : s.n === 0 ? t('loop.endedNone') : t('loop.ended', { count: s.n });
  if (s.k === 'stopped' && s.why) return t(`loop.stopped.${s.why}` as 'loop.stopped.met');
  return t(`loop.${s.k}` as 'loop.paused');
}

const LAST_KNOWN = [
  'worked', 'failed', 'running', 'lost', 'no_reports', 'results_down', 'needs_cron', 'timeout', 'skipped', 'load_error', 'incompatible', 'problem',
  'started', 'not_started', 'ended_at', 'not_yet', 'none_since', 'unknown', 'once_done', 'once_missed', 'once_cut', 'once_open',
] as const;

/** `when` writes a last result's time ("Today 05:18"): the two results that are a time ("Last started …", "Last run
 *  ended …") name it, never an unfilled placeholder. With no time known they say what they can without one. */
export function lastText(t: T, l: Last, when: (at: number) => string): string {
  if (l.k === 'started') return l.at != null ? t('last.started', { at: when(l.at) }) : t('last.unknown');
  if (l.k === 'ended_at') return l.at != null ? t('last.ended_at', { at: when(l.at) }) : t('last.ended');
  if (l.k === 'failed' && l.n != null) return t('last.failedN', { n: l.n });
  if (l.k === 'running' && l.n && l.n > 1) return t('last.runningN', { n: l.n });
  if (l.k === 'skipped' && l.why) return t(`last.skipped.${l.why}` as 'last.skipped.off');
  // An agent timer that ended well: only that it ran, for its script ends the same way when it skipped the run. `last.chat` (over the
  // inspector's History, and on pointing in the list) says what is not known.
  if (l.k === 'chat') return t('last.chatShort');
  return (LAST_KNOWN as readonly string[]).includes(l.k) ? t(`last.${l.k}` as 'last.worked') : t('last.unknown');
}

export function lastTone(l: Last): Tone {
  switch (l.k) {
    case 'worked': case 'once_done': return 'ok';
    case 'failed': case 'lost': case 'timeout': case 'load_error': case 'problem': return 'danger';
    case 'running': return 'info';
    case 'once_missed': case 'once_cut': case 'skipped': case 'incompatible': case 'results_down': case 'needs_cron': return 'warn';
    default: return 'neutral';
  }
}

export function kindText(t: T, r: SchedRow): string {
  return t(`kind.${r.src}` as 'kind.cron');
}

const SRC_NAME = { cron: 'src.cron', exec: 'src.exec', curl: 'src.curl', loop: 'src.loop' } as const;

/** Why a source was not read completely, in one sentence. null when it was, and for a stopped system scheduler with
 *  no schedule of it known: its line would blame it on a computer that may have none. A stopped Curl says that its web
 *  requests do not run only when some are saved (live.ts curlSaved); when that could not be read it gets a neutral line
 *  (they can't be listed), never one that blames Curl. A source whose schedules may still run unseen keeps its line. */
export function sourceNote(t: T, key: SourceKey, s: { state: SourceState; complete: boolean; count: number; saved?: number }): string | null {
  if (s.complete) return null;
  // Not known whether a stopped Curl has any saved (the count says "at least"): adding one starts it, so it is never blamed.
  if (s.state === 'stopped' && s.count === 0 && !s.saved) return key === 'curl' ? t('n.curlUnlisted') : null;
  const what = t(SRC_NAME[key]);
  switch (s.state) {
    case 'private': return t('n.private', { what });
    case 'old': return key === 'cron' ? t('n.cronOld') : key === 'exec' ? t('n.exec.old') : t('n.daemonOld', { what });
    case 'off': return key === 'exec' ? t('n.exec.off') : t('n.curlOff');
    case 'stopped': return key === 'cron' ? t('line.cron_stopped') : key === 'curl' ? t('line.curl_stopped') : t('n.agentStopped');
    case 'signed_out': return t('n.agentSignedOut');
    case 'sign_in_unsure': return t('n.agentUnsure');
    case 'down': case 'failed':
      return key === 'cron' ? t('line.cron_down') : key === 'exec' ? t('n.exec.failed') : key === 'curl' ? t('n.curlFailed') : t('n.loopFailed');
    case 'ok': return t('n.partial', { what });
    default: return t('n.notChecked', { what });
  }
}

/** The last result in a table cell: the short word, never a sentence. The inspector has the full text (for a timer that ran, over its History). */
export function lastShort(t: T, l: Last, when: (at: number) => string): string {
  switch (l.k) {
    case 'no_reports': return t('last.noReportsShort');
    case 'failed': return t('last.failedShort');
    case 'skipped': return t('last.skippedShort');
    case 'none_since': case 'not_yet': case 'not_started': return t('last.noRunShort');
    default: return lastText(t, l, when);
  }
}

/** One line for a next run: "in 4 min · 05:18", with "· your 04:18" only when the two clocks differ. */
export function runLine(t: T, when: number, now: number, zone: Zone, source: ZoneSource = 'system'): string {
  const { rel, at, local } = runTimes(when, now, zone, source);
  return local ? t('next.rowMine', { rel, at, local }) : t('next.row', { rel, at });
}

/** Keep relative time and the schedule's clock aligned across runs in body font (exact local time sits on hover via When). */
export function runFact(t: T, when: number, now: number, zone: Zone, source: ZoneSource = 'system') {
  void t;
  const { rel, at } = runTimes(when, now, zone, source);
  return { label: rel, value: at };
}

/** One of several next runs under each other: every one with its date, and counted in calendar days ("tomorrow", "in 2 days"),
 *  so no day seems to be left out between a run in 6 hours and the one after it. A run of today says its hours. */
export function listedRun(when: number, now: number, zone: Zone, source: ZoneSource = 'system') {
  const z = zoneOf(zone, source);
  const a = dayIndex(when, z), b = dayIndex(now, z);
  const label = a !== null && b !== null && a > b ? new Intl.RelativeTimeFormat(hubLocale(), { numeric: 'auto' }).format(a - b, 'day') : relText(when, now, z);
  return { label, value: clock(when, z, hubLocale(), true) ?? '' };
}

function runTimes(when: number, now: number, zone: Zone, source: ZoneSource) {
  const rel = relText(when, now, zoneOf(zone, source));
  const far = Math.abs(when - now) >= 20 * 3600000;
  const at = clock(when, zoneOf(zone, source), hubLocale(), far, now) ?? '';
  const local = clock(when, zone.mine, hubLocale(), far, now);
  return { rel, at, local: local !== at && source !== 'utc' ? local : null };
}

/** "Today 06:14", "Yesterday 06:14", "Oct 21 06:14" on the clock the row's next runs are written on (`source`: UTC for
 *  scripts and web requests, the reader's own clock for a one-time timer, else the computer's), so a past run never reads
 *  hours after the next one. */
export function whenText(t: T, at: number, now: number, zone: Zone, source: ZoneSource = 'system'): string {
  const z = zoneOf(zone, source);
  const time = clock(at, z, hubLocale(), false) ?? '';
  // The calendar day in the zone the time is written in (an IANA zone included): the same day the failed-today count uses.
  const a = dayIndex(at, z);
  const b = dayIndex(now, z);
  const delta = a === null || b === null ? null : b - a;
  if (delta === 0) return t('hist.today', { at: time });
  if (delta === 1) return t('hist.yesterday', { at: time });
  // The day is formatted alone: cutting the time off a date-and-time text only works where the language writes the
  // time last and as 05:18 (Indonesian writes 05.18, Arabic leaves its comma behind).
  const date = dayText(at, z, hubLocale(), now) ?? '';
  return t('hist.on', { date, at: time });
}

/** "58 s", "1 min 12 s". */
export function tookText(t: T, ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 60 ? t('hist.tookS', { s }) : t('hist.tookMS', { m: Math.floor(s / 60), s: s % 60 });
}
