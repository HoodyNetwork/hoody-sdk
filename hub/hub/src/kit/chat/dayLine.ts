// When a conversation went on. A quiet line stands where another day begins; within a day the time stands beside the name of who answers,
// over the first of the answers that came together (newRun). Every other time shows in a message's foot (kit/agent/Reply MessageCopy,
// ReplyFooter).
import { formatDay } from '../format';
import { hubLocale } from '../lang';

/** After a longer rest the next answer says again who speaks, and when. */
const REST_MS = 15 * 60_000;
const DAY_MS = 86_400_000;

const midnight = (at: number): number => new Date(at).setHours(0, 0, 0, 0);
const isTime = (at: number | undefined): at is number => at !== undefined && Number.isFinite(at) && at > 0;

/** "Today", "Yesterday", "Monday", "Dec 12", in the Hub's language. */
export function dayWords(at: number, now: number = Date.now(), locale: string = hubLocale()): string {
  const days = Math.round((midnight(now) - midnight(at)) / DAY_MS);
  if (days !== 0 && days !== 1) return formatDay(at, days > 1 && days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'short' }, { now, locale });
  const word = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day');
  return word.charAt(0).toLocaleUpperCase(locale) + word.slice(1);
}

/** The line over what came at `at`, when `before` (absent: nothing stands over it) was on another day; else null. What a thread begins
 *  with has a line only when it is not of today. */
export function dayLineOf(at: number | undefined, before: number | undefined, now: number = Date.now()): string | null {
  if (!isTime(at)) return null;
  return midnight(at) !== midnight(isTime(before) ? before : now) ? dayWords(at, now) : null;
}

/** Whether an answer of `at` starts anew after the answer of `before` right over it: a rest lies between the two, or a night. An unknown
 *  time counts as a start. */
export function newRun(at: number | undefined, before: number | undefined): boolean {
  return !isTime(at) || !isTime(before) || at - before > REST_MS || midnight(at) !== midnight(before);
}
