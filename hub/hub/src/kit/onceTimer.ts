// An agent's timer that runs once (the hoody-timer skill). Its entry names one minute, hour, day and month by the computer's clock, and ends
// soon after: onceByClock. The schedule alone would read as one of every year.
// A second form, which no timer.sh writes yet (onceTimer): the entry rings every 15 minutes for some days, so that a run the computer was
// off for is made up for (up to an hour late) or named. What it is stands in the entry's comment, written when it was made and approved
// with it: `once` and its time in UTC. Either form is believed only when the whole entry is, to the letter, one that the skill writes; any
// other entry is shown by its schedule, never by a guess.
import { hubLocale } from './lang';

export interface OnceTimer {
  /** When it is due, epoch ms. */
  due: number;
  /** The timer's own folder on the computer: its file `once.json` says how it ended. */
  dir: string;
}

const NAME = /^hoody-timer-([a-z0-9][a-z0-9-]{0,31})$/;
const COMMENT = /^once (\S+)$/;
const COMMAND = /^sh ((?:\/[A-Za-z0-9_@+-][A-Za-z0-9_@+.-]*)+\/\.hoody\/timers\/([a-z0-9][a-z0-9-]{0,31})-[0-9a-f]{12})\/timer\.sh run$/;
const DAY = 86_400_000;
/** timer.sh: ASK, the minutes between two rings; END_GRACE, how long the entry outlives the timer's own end, which comes after its time. */
const RING_MINUTES = 15;
const END_GRACE = 7 * DAY;
/** The most days timer.sh names, and the longest an entry outlives its timer's time. More would be a schedule of its own. */
const MAX_DAYS = 31;
/** How long after its time a one-time timer of today ends, and its entry with it. */
const ONCE_ENDS = 2 * 3_600_000;

/** A time as timer.sh writes every one (UTC, seconds, `Z` at its end), to epoch ms; null when it is no such time. */
export function timerTime(text: unknown): number | null {
  if (typeof text !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(text)) return null;
  const at = Date.parse(text);
  // A day that does not exist (31 February) can be read as another one: no time.
  return Number.isFinite(at) && new Date(at).toISOString() === text.replace('Z', '.000Z') ? at : null;
}

/** The schedule timer.sh writes for a timer due at `due` whose entry goes at `end` (its cron_line): the four minutes of each hour, and
 *  each day from the one to the other with its month. In UTC: it makes a timer only on a computer whose clock is UTC. */
function onceSchedule(due: number, end: number): string {
  const days: Date[] = [];
  for (let at = due; at < end && days.length < MAX_DAYS; at += DAY) days.push(new Date(at));
  if (days.length < MAX_DAYS) days.push(new Date(end));
  const each = (part: (d: Date) => number): string => [...new Set(days.map(part))].join(',');
  const first = new Date(due).getUTCMinutes() % RING_MINUTES;
  const minutes = Array.from({ length: 60 / RING_MINUTES }, (_, i) => first + i * RING_MINUTES).join(',');
  return `${minutes} * ${each((d) => d.getUTCDate())} ${each((d) => d.getUTCMonth() + 1)} *`;
}

/** The one-time timer an entry stands for, or null: an ordinary schedule, a repeating timer, or one made before entries said it. */
export function onceTimer(e: { name?: unknown; comment?: unknown; command?: unknown; schedule?: unknown; expires_at?: unknown }): OnceTimer | null {
  const name = typeof e.name === 'string' ? NAME.exec(e.name)?.[1] : undefined;
  const cmd = typeof e.command === 'string' ? COMMAND.exec(e.command) : null;
  const due = timerTime(typeof e.comment === 'string' ? COMMENT.exec(e.comment)?.[1] : undefined);
  if (name === undefined || cmd?.[2] !== name || due === null) return null;
  const end = typeof e.expires_at === 'string' ? Date.parse(e.expires_at) : NaN;
  // Both in whole minutes, as all of the script's times are.
  if (!(end - due > END_GRACE && end - due <= MAX_DAYS * DAY && due % 60_000 === 0 && end % 60_000 === 0)) return null;
  const schedule = typeof e.schedule === 'string' ? e.schedule.trim().replace(/\s+/g, ' ') : '';
  return schedule === onceSchedule(due, end) ? { due, dir: cmd[1]! } : null;
}

/** When the one-time timer of an entry as timer.sh writes it today is due, epoch ms, or null. Its line names no year: it is the last such
 *  time before the entry ends. `offset`: the computer's, in seconds; `next`: the entry's next run as the schedule program works it out,
 *  which counts when it is given, as summer time can begin or end before it. */
export function onceByClock(e: { name?: unknown; command?: unknown; schedule?: unknown; expires_at?: unknown }, offset: number | null, next: number | null): number | null {
  const name = typeof e.name === 'string' ? NAME.exec(e.name)?.[1] : undefined;
  const line = typeof e.schedule === 'string' ? /^(\d\d?) (\d\d?|\*) (\d\d?) (\d\d?) \*$/.exec(e.schedule.trim().replace(/\s+/g, ' ')) : null;
  const end = typeof e.expires_at === 'string' ? Date.parse(e.expires_at) : NaN;
  if (name === undefined || typeof e.command !== 'string' || COMMAND.exec(e.command)?.[2] !== name || !line || !Number.isFinite(end)) return null;
  const fits = (at: number): boolean => at < end && end - at <= MAX_DAYS * DAY;
  // Every hour of its day: a time in the second of the two equal hours of an autumn night, which a named hour would miss. Its runs say
  // nothing of it, but its entry goes two hours after it, unless another end was asked for. The minute tells, by quarters: some clocks
  // are half an hour or 45 minutes apart from UTC.
  if (line[2] === '*') return (new Date(end - ONCE_ENDS).getUTCMinutes() - Number(line[1])) % 15 === 0 ? end - ONCE_ENDS : null;
  if (next !== null) return fits(next) ? next : null;
  if (offset === null) return null;
  const [minute, hour, day, month] = line.slice(1).map(Number) as [number, number, number, number];
  const year = new Date(end + offset * 1000).getUTCFullYear();
  for (const y of [year, year - 1]) {
    const local = new Date(Date.UTC(y, month - 1, day, hour, minute));
    // A day that does not exist becomes another one: no time.
    if (local.getUTCMonth() !== month - 1 || local.getUTCDate() !== day || hour > 23 || minute > 59) continue;
    const at = local.getTime() - offset * 1000;
    if (fits(at)) return at;
  }
  return null;
}

/** What the skill's call to `hoody_cron` holds (SKILL.md, "Call `hoody_cron`"), and what its entry holds. */
const CALL_FIELDS: readonly string[] = ['action', 'computer', 'entry'];
const ENTRY_FIELDS: readonly string[] = ['schedule', 'command', 'name', 'expires_at', 'comment'];

/** The one-time timer a call to `hoody_cron` would make, or null. Any field more than the skill sends makes it an ordinary call: the
 *  schedule program could read `Command` beside `command` as the command that counts, and then "once" would stand above another one. */
export function onceCall(call: Record<string, unknown>): OnceTimer | null {
  const { action, entry } = call;
  if (action !== 'create' || entry === null || typeof entry !== 'object') return null;
  // A field that begins with "_" is never sent on, and the card does not show it.
  if (!Object.keys(call).every((k) => k.startsWith('_') || CALL_FIELDS.includes(k))) return null;
  return Object.keys(entry).every((k) => ENTRY_FIELDS.includes(k)) ? onceTimer(entry) : null;
}

/** The timer's time in the reader's own time zone and language ("December 26 at 14:00"), with the year when it is another one. */
export function onceTime(due: number, now: number = Date.now()): string {
  const year = new Date(due).getFullYear() === new Date(now).getFullYear() ? {} : ({ year: 'numeric' } as const);
  return new Intl.DateTimeFormat(hubLocale(), { ...year, month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(due);
}

/** How the timer ended, and when that was settled; 'waiting': it is not settled yet. */
export type OnceState = { k: 'waiting' } | { k: 'done' | 'missed' | 'cut'; at: number };

/** What the timer's file `once.json` says of the timer that is due at `due`: {due, state, at}. Null: nothing that can be told. */
export function onceState(file: unknown, due: number): OnceState | null {
  const v = file !== null && typeof file === 'object' && !Array.isArray(file) ? (file as Record<string, unknown>) : {};
  if (timerTime(v.due) !== due) return null;
  if (v.state === 'waiting') return { k: 'waiting' };
  const at = timerTime(v.at);
  return at !== null && (v.state === 'done' || v.state === 'missed' || v.state === 'cut') ? { k: v.state, at } : null;
}
