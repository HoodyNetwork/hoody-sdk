// The time rules of the New schedule window. No DOM, no network, no reading of words (readTime.ts asks the AI for that).
// Times are typed on the person's own clock and saved on the clock the schedule's program keeps: the computer's for commands and
// AI tasks, UTC for web addresses.
import { nextRuns, toExpr } from './logic';

/** Who does it: an AI, a command, a web address, a script. */
export type Kind = 'ai' | 'command' | 'web' | 'script';
export type WhenKind = 'daily' | 'weekdays' | 'weekly' | 'every' | 'hourly' | 'monthly' | 'once' | 'reboot' | 'custom';
/** The programs a rule is written for: five fields, or six with the seconds first. */
export type RuleKit = 'cron' | 'curl';
export const kitOf = (k: Kind): RuleKit => (k === 'web' ? 'curl' : 'cron');

export interface When {
  k: WhenKind;
  h: number;
  m: number;
  days: number[];
  dom: number;
  every: number;
  /** Epoch ms of a schedule that runs once. */
  once: number | null;
  custom: string;
}
export const WHEN0: When = { k: 'daily', h: 0, m: 0, days: [1], dom: 1, every: 15, once: null, custom: '' };

/** One choice of the list: "every 5 minutes" is a choice of its own, so nobody opens a second list for it. */
export type Choice = 'm5' | 'm10' | 'm15' | 'm30' | Exclude<WhenKind, 'every'>;
const EVERY: Partial<Record<Choice, number>> = { m5: 5, m10: 10, m15: 15, m30: 30 };
/** The choices that ask for a time of the day. */
export const TIMED: readonly Choice[] = ['daily', 'weekdays', 'weekly', 'monthly'];
/** The choices that are complete by themselves. */
export const COMPLETE: readonly Choice[] = ['m5', 'm10', 'm15', 'm30', 'reboot'];

const ALL: readonly Choice[] = ['m5', 'm10', 'm15', 'm30', 'hourly', 'daily', 'weekdays', 'weekly', 'monthly', 'once', 'reboot', 'custom'];
/** What each kind's program can keep. A script keeps its own time, inside itself. */
export const CHOICES: Record<Kind, readonly Choice[]> = {
  ai: ALL.filter((c) => c !== 'reboot'),
  command: ALL,
  web: ALL.filter((c) => c !== 'reboot'),
  script: [],
};

/** The fields under "When", as they stand while somebody fills them in. */
export interface Fields { c: Choice; time: string; minute: number; days: number[]; dom: number; once: number | null; custom: string }
/** Nobody chose anything yet: no time is ever set by itself. */
export const FIELDS0: Fields = { c: 'daily', time: '', minute: 0, days: [1], dom: 1, once: null, custom: '' };

/** The time the fields say, or null while they say none yet. */
export function whenOf(f: Fields): When | null {
  const every = EVERY[f.c];
  if (every !== undefined) return { ...WHEN0, k: 'every', every };
  if (f.c === 'hourly') return { ...WHEN0, k: 'hourly', m: f.minute };
  if (f.c === 'reboot') return { ...WHEN0, k: 'reboot' };
  if (f.c === 'once') return f.once === null ? null : { ...WHEN0, k: 'once', once: f.once };
  if (f.c === 'custom') return f.custom.trim() ? { ...WHEN0, k: 'custom', custom: f.custom.trim() } : null;
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(f.time);
  if (!t || (f.c === 'weekly' && f.days.length === 0)) return null;
  return { ...WHEN0, k: f.c as WhenKind, h: Number(t[1]), m: Number(t[2]), days: f.days, dom: f.dom };
}
export function fieldsOf(w: When): Fields {
  const c = w.k === 'every' ? (`m${w.every}` as Choice) : w.k;
  const two = (n: number): string => String(n).padStart(2, '0');
  return { c, time: TIMED.includes(c) ? `${two(w.h)}:${two(w.m)}` : '', minute: w.m, days: w.days, dom: w.dom, once: w.once, custom: w.custom };
}

/** A zone's distance from UTC in seconds at a moment. */
export function offsetOf(zone: string, at: number): number {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', numberingSystem: 'latn', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at);
  const n = (k: string): number => Number(p.find((x) => x.type === k)?.value);
  return Math.round((Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute')) - Math.floor(at / 60000) * 60000) / 1000);
}

/** The rule on the program's own clock, or null when the choice is not complete or cannot be written as one there (a day of the
 *  month that is another day on that clock). `shift`: seconds the program's clock is ahead of the person's. */
export function ruleOf(kit: RuleKit, w: When, shift: number): string | null {
  if (w.k === 'custom') return w.custom.trim() || null;
  if (w.k === 'reboot') return toExpr(kit, { k: 'reboot' });
  if (w.k === 'every') return toExpr(kit, { k: 'every', n: w.every });
  if (w.k === 'once') {
    if (w.once === null) return null;
    const d = new Date(w.once + shift * 1000);
    const day = `${d.getUTCMinutes()} ${d.getUTCHours()} ${d.getUTCDate()} ${d.getUTCMonth() + 1} *`;
    // The web program's rule may name its year, so it never comes back; a command's entry goes by itself instead (onceEnds).
    return kit === 'curl' ? `0 ${day} ${d.getUTCFullYear()}` : day;
  }
  // The shift below would make a real minute of a 75.
  if (!Number.isInteger(w.m) || w.m < 0 || w.m > 59) return null;
  const mins = w.h * 60 + w.m + shift / 60;
  const m = ((mins % 60) + 60) % 60;
  if (w.k === 'hourly') return toExpr(kit, { k: 'hourly', m });
  const day = Math.floor(mins / 1440);
  const h = Math.floor((mins - day * 1440) / 60);
  if (w.k === 'daily') return toExpr(kit, { k: 'daily', h, m });
  if (w.k === 'monthly') return day === 0 ? toExpr(kit, { k: 'monthly', d: w.dom, h, m }) : null;
  if (w.k === 'weekdays' && day === 0) return toExpr(kit, { k: 'weekdays', h, m });
  const days = (w.k === 'weekdays' ? [1, 2, 3, 4, 5] : w.days).map((d) => (d + day + 7) % 7).sort();
  return toExpr(kit, { k: 'weekly', h, m, days });
}

/** When the entry of a command that runs once goes from the list: a day after its run, so its result can still be read. */
export const onceEnds = (at: number): number => at + 86400000;

export interface Clocks {
  /** The program's distance from UTC in seconds; null while the computer's clock is not known. */
  program: number | null;
  /** The person's own. */
  mine: number;
}
/** The program's clock as `ruleOf` takes it. An unknown clock moves nothing: the time then stands on the computer's clock. */
export const shiftOf = (c: Clocks): number => (c.program === null ? 0 : c.program - c.mine);

/** at: the moment. none: no time yet. start: when the computer starts. past, never, day: no such moment comes, and why.
 *  ask: only the computer can say (`rule`). later: it is checked when it is saved. */
export type FirstRun = { k: 'at'; at: number } | { k: 'none' | 'start' | 'past' | 'never' | 'day' | 'later'; at: null } | { k: 'ask'; at: null; rule: string };

/** The first moment, computed from the rule that would be saved, so the window can never say more than it does. */
export function firstRun(kit: RuleKit, w: When | null, now: number, c: Clocks): FirstRun {
  if (w === null) return { at: null, k: 'none' };
  if (w.k === 'reboot') return { at: null, k: 'start' };
  if (w.k === 'once') return w.once === null ? { at: null, k: 'none' } : w.once > now ? { at: w.once, k: 'at' } : { at: null, k: 'past' };
  const rule = ruleOf(kit, w, w.k === 'custom' ? 0 : shiftOf(c));
  // A day no month has (40) is no time yet: the field says so itself.
  if (rule === null) return { at: null, k: w.k === 'monthly' && w.dom >= 1 && w.dom <= 31 ? 'day' : 'none' };
  if (kit === 'curl' && w.k === 'custom') return { at: null, k: 'later' };
  if (c.program === null) return { at: null, k: 'ask', rule };
  // Without its seconds a web address's rule is the same five fields; the days by name are only this page's own spelling.
  const p = nextRuns(kit === 'curl' ? (toFive(w, shiftOf(c)) ?? '') : rule, now, c.program, 1);
  if (!p.ok) return { at: null, k: 'ask', rule };
  const at = p.runs[0];
  return at === undefined ? { at: null, k: 'never' } : { at, k: 'at' };
}
const toFive = (w: When, shift: number): string | null => ruleOf('cron', w, shift);

/** What is wrong with a typed rule. short: it is not all there yet; shape: it can't be a rule any more; range: a field out of range. */
export type RuleProblem = { k: 'short' | 'shape' } | { k: 'range'; field: 'minute' | 'hour' | 'day' | 'month' | 'weekday'; min: number; max: number };
export function ruleProblem(kit: RuleKit, text: string): RuleProblem | null {
  const rule = text.trim();
  if (rule.startsWith('@') && kit === 'cron') return rule.length > 1 ? null : { k: 'short' };
  const n = rule === '' ? 0 : rule.split(/\s+/).length;
  const [min, max] = kit === 'curl' ? [6, 7] : [5, 5];
  if (n < min) return { k: 'short' };
  if (n > max) return { k: 'shape' };
  if (kit === 'curl') return null;
  const p = nextRuns(rule, 0, 0, 1);
  return !p.ok && p.field !== null ? { k: 'range', field: p.field, min: p.min, max: p.max } : null;
}

/** The day the person's clocks change, when that is within half a year: from then on a time kept on another clock is off by `by`. */
export function clockChange(zone: string, now: number): { at: number; by: number } | null {
  const was = offsetOf(zone, now);
  for (let d = 1; d <= 183; d++) {
    const at = now + d * 86400000;
    const by = offsetOf(zone, at) - was;
    if (by !== 0) return { at, by };
  }
  return null;
}
