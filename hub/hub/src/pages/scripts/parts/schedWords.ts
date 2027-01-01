// A schedule in words, read through the one cron preset model (kit/cron.ts through @kit/pure): every N minutes, hourly, daily,
// weekdays, weekly and monthly expressions get a sentence, others the words of the Schedules page (kit/cronWords.ts); what neither
// can say (a name, most macros, none) is null and is shown as written. The exec kit runs schedules in UTC, so the times are UTC ("8:00", as the list always said).
import type { Translate } from '@kit';
import { cronRecognise as recognise, cronText } from '@kit/pure';
import type strings from '../strings.en.json';

const pad = (n: number): string => String(n).padStart(2, '0');
const DAY_KEYS = ['when.day.0', 'when.day.1', 'when.day.2', 'when.day.3', 'when.day.4', 'when.day.5', 'when.day.6'] as const;

/** The expression as the kit compares it: trimmed, single spaces. */
export const cronOf = (cron: unknown): string => (typeof cron === 'string' ? cron.trim().replace(/\s+/g, ' ') : '');

/** The words name the hour of the day ("Every day at 8:00"), so a next run within a day needs no second time beside them. */
export const saysHour = (cron: unknown): boolean => ['daily', 'weekdays', 'weekly', 'monthly'].includes(recognise('exec', cronOf(cron)).k);

export function schedText(t: Translate<typeof strings>, cron: unknown): string | null {
  const e = cronOf(cron);
  if (!e) return null;
  const p = recognise('exec', e);
  switch (p.k) {
    case 'every': return t('when.every', { n: p.n });
    case 'hourly': return p.m === 0 ? t('when.hourly') : t('when.hourlyAt', { m: pad(p.m) });
    case 'daily': return t('when.daily', { time: `${p.h}:${pad(p.m)}` });
    case 'weekdays': return t('when.weekdays', { time: `${p.h}:${pad(p.m)}` });
    case 'weekly': return t('when.weekly', { days: p.days.map((d) => t(DAY_KEYS[d] ?? 'when.day.0')).join(', '), time: `${p.h}:${pad(p.m)}` });
    case 'monthly': return t('when.monthly', { d: p.d, time: `${p.h}:${pad(p.m)}` });
    // Any other expression in the Hub's one set of words for schedules (kit/cronWords); null for what those can't say either.
    default: return cronText(e, { own: 'UTC' });
  }
}

/** A change of the schedule in words. Words shorten a long list of times: two schedules that read the same keep their
 *  expressions, so the change is seen. */
export function schedChange<L extends { before: string | null; after: string | null }>(t: Translate<typeof strings>, l: L): L {
  const before = schedText(t, l.before) ?? l.before, after = schedText(t, l.after) ?? l.after;
  return before === after ? l : { ...l, before, after };
}
