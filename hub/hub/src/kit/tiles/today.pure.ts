// Which rows of a table or a list are today's, so that a week's plan shows at once where the person is in it. Pure: the
// values of one column in, the numbers of the rows out.
// - A column tells it when every value in it is a day: a weekday's name as people write it, long or short, in any language of
//   the Hub (the data is the person's, not the Hub's), or a date without a time.
// - Nothing is marked where it would say nothing or could be wrong: every row is today's, or today's weekday comes a second
//   time further down (a plan of two weeks), so nobody knows which of the two is meant.
import { HUB_LANGUAGES } from '../lang';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A date without a time (year, month and day alone) as the start of that day where the person is, or null. */
export function dayOf(v: unknown): number | null {
  if (typeof v !== 'string' || !DATE.test(v.trim())) return null;
  const [y, m, d] = v.trim().split('-').map(Number) as [number, number, number];
  const at = new Date(y, m - 1, d);
  return at.getMonth() === m - 1 && at.getDate() === d ? at.getTime() : null;
}

const plain = (s: string): string => s.normalize('NFKC').trim().replace(/\.$/, '').toLowerCase();
/** Noon of a Sunday in UTC, in milliseconds: three and a half days after the clock's zero, which was the start of a Thursday. */
const SUNDAY = 302_400_000;
let names: ReadonlyMap<string, number | null> | null = null;
/** Every weekday's name to its number (Sunday 0); null for a short form that means another day in another language. */
function weekdays(): ReadonlyMap<string, number | null> {
  if (names) return names;
  const out = new Map<string, number | null>();
  for (const { tag } of HUB_LANGUAGES) {
    for (const weekday of ['long', 'short'] as const) {
      const write = new Intl.DateTimeFormat(tag, { weekday, timeZone: 'UTC' });
      for (let day = 0; day < 7; day++) {
        const name = plain(write.format(SUNDAY + day * 86_400_000));
        const had = out.get(name);
        out.set(name, had === undefined || had === day ? day : null);
      }
    }
  }
  return (names = out);
}

/** The rows of this column that are today's. */
export function todayIn(column: readonly unknown[], now: Date = new Date()): ReadonlySet<number> {
  const none: ReadonlySet<number> = new Set();
  if (column.length < 2) return none;
  const dates = column.map(dayOf);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const asDates = dates.every((x) => x !== null);
  const is = asDates
    ? dates.map((x) => x === today)
    : column.map((x) => (typeof x === 'string' ? weekdays().get(plain(x)) : undefined)).map((day, _, all) => (all.every((d) => d !== undefined && d !== null) ? day === now.getDay() : false));
  const rows = is.flatMap((x, i) => (x ? [i] : []));
  const together = rows.every((x, i) => i === 0 || x === rows[i - 1]! + 1);
  return rows.length === 0 || rows.length === column.length || (!asDates && !together) ? none : new Set(rows);
}

/** The rows that are today's by the first column that tells it. `rows`: each row's values, column by column. */
export function todayRows(rows: readonly (readonly unknown[])[], now?: Date): ReadonlySet<number> {
  const width = rows[0]?.length ?? 0;
  for (let c = 0; c < width; c++) {
    const found = todayIn(rows.map((r) => r[c]), now);
    if (found.size > 0) return found;
  }
  return new Set();
}
