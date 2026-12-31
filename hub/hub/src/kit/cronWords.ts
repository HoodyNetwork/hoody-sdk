// A schedule in words: the one function of the Hub. Every place that says when something repeats (the schedules, a script's
// schedule, their cards) says it with these words: the rhythm where the times have one, else the first two and how many more.
import { type CronTimes, cronTimes, type Rhythm, rhythmOf } from './cron';
import { hubLocale } from './lang';
import { makeT } from './strings';
import strings from './cronWords.strings.en.json';

const pad = (n: number): string => String(n).padStart(2, '0');
const at = (min: number): string => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const list = (items: string[]): string => new Intl.ListFormat(hubLocale(), { type: 'conjunction' }).format(items);
const dayName = (d: number): string => new Intl.DateTimeFormat(hubLocale(), { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + d));
const monthName = (m: number): string => new Intl.DateTimeFormat(hubLocale(), { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2023, m - 1, 1));

/** Up to three are named; of more the first two, and how many more there are. */
function some(items: string[]): string {
  if (items.length <= 3) return list(items);
  return makeT(strings)('more', { shown: items.slice(0, 2).join(', '), count: items.length - 2 });
}

const WORKDAYS = '1,2,3,4,5';
/** Days of the week: three or more in a row by the first and the last ("Tuesday – Saturday"), else each. */
function daysText(days: number[]): string {
  const first = days.find((d) => !days.includes((d + 6) % 7));
  if (days.length < 3 || first === undefined || !days.every((_, i) => days.includes((first + i) % 7))) return days.map(dayName).join(', ');
  return `${dayName(first)} – ${dayName((first + days.length - 1) % 7)}`;
}

function said({ times, weekdays, dates, months }: CronTimes, on: string): string {
  const t = makeT(strings);
  const hour = (words: string): string => (on ? `${words} ${on}` : words);
  const long = (min: number): string => (min % 60 === 0 ? t('h', { count: min / 60 }) : t('min', { count: min }));
  const every = (min: number): string => (min === 1 ? t('everyMinute') : min === 60 ? t('everyHour') : t('every', { d: long(min) }));
  const inMonths = months ? ` (${some(months.map(monthName))})` : '';
  const found = rhythmOf(times);
  // From 22:00 to 04:00 on weekdays would read as Friday's night into Saturday, but each day has its own hours, from 00:00 on.
  const r: Rhythm = found.k === 'span' && found.first > found.last && (weekdays || dates || months) ? { k: 'times', times } : found;
  if (r.k === 'times') {
    const when = hour(some(r.times.map(at)));
    const rule = dates ? t('monthly', { d: some(dates.map(String)), at: when })
      : !weekdays ? t('daily', { at: when })
        : weekdays.join() === WORKDAYS ? t('weekdays', { at: when }) : t('weekly', { days: daysText(weekdays), at: when });
    return rule + inMonths;
  }
  const rule = r.k === 'minutes' ? t('minutes', { list: some(r.minutes.map(pad)) })
    : r.k === 'span' ? t('span', { rule: every(r.every), from: at(r.first), to: hour(at(r.last)) })
      : r.every === 60 ? t('hourly', { m: pad(r.first) })
        : r.every < 60 ? every(r.every) : t('from', { d: long(r.every), at: hour(at(r.first)) });
  const days = dates ? t('dates', { d: some(dates.map(String)) })
    : weekdays ? daysText(weekdays) : '';
  // Days are whole days on one clock: beside a rhythm that names no hour they name it.
  const kept = days && on && r.k !== 'span' && !(r.k === 'step' && r.every > 60) ? `${days}, ${on}` : days;
  return `${rule}${kept ? ` (${kept})` : ''}${inMonths}`;
}

export interface CronClock {
  /** Minutes the reader's clock is ahead of the one the expression is kept on. 0 or absent: the same hours. */
  ahead?: number;
  /** The short name of the expression's own clock ("UTC"), said where its hours can't be moved to the reader's. */
  own?: string;
}

/** An expression in words on the reader's clock: "Every hour at :55", "Weekdays at 09:00". Where its days are not whole days there,
 *  on its own clock, which is then named. null: these words can't say it. */
export function cronText(expr: string, { ahead = 0, own = '' }: CronClock = {}): string | null {
  if (expr.trim().toLowerCase() === '@reboot') return makeT(strings)('reboot');
  const mine = cronTimes(expr, ahead);
  if (mine) return said(mine, ahead === 0 ? own : '');
  const kept = ahead === 0 ? null : cronTimes(expr);
  return kept && said(kept, own);
}
