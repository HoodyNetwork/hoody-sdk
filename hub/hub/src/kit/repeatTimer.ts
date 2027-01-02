// A repeating timer of the agent (the hoody-timer skill) whose cron line can name more times than it has. The line is read by the computer's
// clock, so it holds every hour the timer can have there over a year: for a time of day in a zone with summer time, both the summer and the
// winter one. And it names every day, also for a timer of some days only. The timer's script rings at the right ones only. Read as it stands, a
// daily reminder looked like one of twice a day and "weekdays at 8" like every day, with a next run that never comes. What is true is told by the
// agent (GET /timers/{timer_id}), or, without its answer, by the timer's own file `conf`, which knows the time of day and the days but not the
// next run. Nothing is guessed from the line.

const NAME = /^hoody-timer-([a-z0-9][a-z0-9-]{0,31})$/;
const COMMAND = /^sh ((?:\/[A-Za-z0-9_@+-][A-Za-z0-9_@+.-]*)+\/\.hoody\/timers\/(([a-z0-9][a-z0-9-]{0,31})-[0-9a-f]{12}))\/timer\.sh run$/;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const AT = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** How the line of a repeating timer names its hours. `once`: one a day, where its days may still be too many. `all`: one minute of every hour,
 *  as an hourly one has it, and one of every two hours on a clock with summer time. `halves`: two minutes of every hour, one every half hour, or
 *  an hourly one in a zone whose summer time is half an hour. `twice`: more than one for each run, two neighbouring hours, or two minutes of
 *  named hours (such a zone again). null: as often as it runs: one every few hours names no two beside each other. */
function hoursOf(schedule: string): 'once' | 'all' | 'halves' | 'twice' | null {
  const line = /^([\d,]+) ([\d,]+|\*) \* \* \S+$/.exec(schedule.trim().replace(/\s+/g, ' '));
  if (!line) return null;
  if (line[2] === '*') return (['all', 'halves'] as const)[line[1]!.split(',').length - 1] ?? null;
  const hours = new Set(line[2]!.split(',').map(Number));
  if (line[1]!.includes(',') || (hours.size > 1 && [...hours].some((h) => hours.has((h + 1) % 24)))) return 'twice';
  return hours.size === 1 ? 'once' : null;
}

/** The timer of an entry whose line can name too many times, or null: any other entry is told by its line, two real hours of a person's own
 *  too. `dir`: the timer's folder on the computer. */
export function unsureTimer(e: { name?: unknown; command?: unknown; schedule?: unknown }): { id: string; dir: string } | null {
  const cmd = typeof e.command === 'string' ? COMMAND.exec(e.command) : null;
  const name = typeof e.name === 'string' ? NAME.exec(e.name)?.[1] : undefined;
  return cmd && name === cmd[3] && typeof e.schedule === 'string' && hoursOf(e.schedule) !== null ? { id: cmd[2]!, dir: cmd[1]! } : null;
}

/** Whether its line names its own times and no other, by what is said of it: every hour for an hourly one, or one hour a day, on all days or
 *  after a period of days. */
export function lineHolds(says: TimerSays, schedule: string): boolean {
  const hours = hoursOf(schedule);
  if (hours === 'all' || hours === 'halves') return says.every === (hours === 'all' ? 3600 : 1800);
  return hours === 'once' && (says.daily ? says.daily.days.length === 7 : (says.every ?? 0) >= 86_400);
}

export interface TimerSays {
  /** Its next run, epoch ms; null when that is not told (over, resting, or only its file could be read). */
  next: number | null;
  over: boolean;
  /** Its last run, epoch ms; null before the first one. Absent: told by its file, not by the agent. */
  last?: number | null;
  /** A time of day: "08:00" on the clock of `zone`, on these days (0 is Sunday). */
  daily?: { at: string; zone: string; days: readonly number[] };
  /** A period, in seconds. */
  every?: number;
}

const record = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const time = (v: unknown): number | null => {
  const at = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(at) ? at : null;
};

/** The agent's answer about the timer `id`; null when it is not one about it. */
export function timerSaysOf(raw: unknown, id: string): TimerSays | null {
  const o = record(raw);
  if (o.timer_id !== id || typeof o.over !== 'boolean') return null;
  const days = Array.isArray(o.days) ? o.days.map((d) => DAYS.indexOf(String(d))) : [];
  const daily = typeof o.at === 'string' && AT.test(o.at) && typeof o.zone === 'string' && days.length > 0 && !days.includes(-1);
  return {
    next: o.over || o.paused === true ? null : time(o.next_run), over: o.over, last: time(record(o.last_run).at),
    ...(daily ? { daily: { at: o.at as string, zone: o.zone as string, days } } : {}),
    ...(typeof o.every_seconds === 'number' && o.every_seconds > 0 ? { every: o.every_seconds } : {}),
  };
}

/** What is asked of the files program for the timer in the folder `dir`: four lines of its file `conf`, which also holds addresses. */
export const timerFileAsk = (dir: string): { params: { parts: string[] }; query: { pattern: string } } => ({ params: { parts: [...dir.slice(1).split('/'), 'conf'] }, query: { pattern: '^(ZONE|AT|DAYS|PERIOD)=' } });

/** The same as timerSaysOf from these lines (KEY=value; days are 1 Monday to 7 Sunday): how often, never when next. */
export function timerConfOf(raw: unknown): TimerSays | null {
  const found = record(raw).matches;
  const text = (Array.isArray(found) ? found : []).map((m) => String(record(m).line ?? '').trim()).join('\n');
  const of = (key: string): string => new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1]?.trim() ?? '';
  const [zone, at, days, every] = [of('ZONE'), of('AT'), of('DAYS'), Number(of('PERIOD'))];
  if (zone !== '') return AT.test(at) && /^[1-7]{1,7}$/.test(days) ? { next: null, over: false, daily: { at, zone, days: [...days].map((d) => Number(d) % 7) } } : null;
  return Number.isInteger(every) && every > 0 ? { next: null, over: false, every } : null;
}

/** How far a time zone is from UTC at a moment, in minutes; null for a zone this browser does not know. */
function minutesAhead(zone: string, at: number): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(at);
    const of = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
    return Math.round((Date.UTC(of('year'), of('month') - 1, of('day'), of('hour'), of('minute')) - Math.floor(at / 60_000) * 60_000) / 60_000);
  } catch { return null; }
}

/** Whether a run of the line is one of the timer's own: at its time of day on one of its days in its zone, or a whole number of periods after
 *  `next`. */
export function ownRun(says: TimerSays, at: number): boolean {
  if (says.daily) {
    const ahead = minutesAhead(says.daily.zone, at);
    const there = ahead === null ? null : new Date(at + ahead * 60_000);
    return there !== null && there.toISOString().slice(11, 16) === says.daily.at && says.daily.days.includes(there.getUTCDay());
  }
  return says.every !== undefined && says.next !== null && (at - says.next) % (says.every * 1000) === 0;
}

/** Its one time of day as a schedule on a clock `offset` seconds from UTC, as that clock has it at the next run, or `now` when that is not
 *  told. null for a period, and for a zone this browser does not know. */
export function ruleOf(says: TimerSays, offset: number, now: number): string | null {
  const ahead = says.daily ? minutesAhead(says.daily.zone, says.next ?? now) : null;
  if (!says.daily || ahead === null) return null;
  const [h, m] = says.daily.at.split(':').map(Number) as [number, number];
  const at = h * 60 + m + Math.round(offset / 60) - ahead;
  // Its days are those of its own zone: on the computer's clock the same run can be on the day before or after.
  const moved = Math.floor(at / 1440), minute = at - moved * 1440;
  const days = [...new Set(says.daily.days.map((d) => (d + moved + 7) % 7))].sort((a, b) => a - b);
  return `${minute % 60} ${Math.floor(minute / 60)} * * ${days.length === 7 ? '*' : days.join(',')}`;
}
