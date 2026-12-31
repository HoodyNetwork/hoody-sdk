// Numbers and dates through Intl in the language in use (kit/lang.ts hubLocale). Money is never formatted here:
// core/commerce owns money rules and its own formatting.
import { onBrowserPage } from '../core/browserPage';
import { byLocale, hourDigits, hubDir, hubLocale } from './lang';
import { countryFlag as flagOf } from './countryFlag';
import { FLAG_GAP, flagCode } from './flag';
import { shownInOrder } from './strings';

const numberFmt = byLocale((l) => new Intl.NumberFormat(l));
const compactFmt = byLocale((l) => new Intl.NumberFormat(l, { notation: 'compact', maximumFractionDigits: 1 }));
const dateFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium' }));
const dateTimeFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short' }));
const dateTimeUtcFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', timeZone: 'UTC' }));
const momentFmt = byLocale((l) => new Intl.DateTimeFormat(l, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: hourDigits(l), minute: '2-digit', second: '2-digit', timeZoneName: 'short' }));
const timeFmt = byLocale((l) => new Intl.DateTimeFormat(l, { timeStyle: 'short' }));
const relFmt = byLocale((l) => new Intl.RelativeTimeFormat(l, { numeric: 'always' }));
const nowFmt = byLocale((l) => new Intl.RelativeTimeFormat(l, { numeric: 'auto' }));
const pctSmall = byLocale((l) => new Intl.NumberFormat(l, { maximumFractionDigits: 1 }));
const pctLarge = byLocale((l) => new Intl.NumberFormat(l, { maximumFractionDigits: 0 }));

export function formatNumber(n: number): string {
  return numberFmt().format(n);
}

export function formatCompact(n: number): string {
  return compactFmt().format(n);
}

/** A percentage, without the % (the caller's string adds it): one decimal under 10, whole numbers from 10, "<0.1"
 * for a reading above 0 that would round to 0, 0 for a negative one, "—" when it is not a finite number. */
export function formatPercent(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const x = Math.max(0, v);
  if (x > 0 && x < 0.05) return `<${pctSmall().format(0.1)}`;
  return x < 10 ? pctSmall().format(x) : pctLarge().format(x);
}

/**
 * The size unit policy: how many of one unit make the next (bytes → KB → MB → GB → TB → PB), one number per kind of
 * size. Disks, storage and file sizes count in thousands, as disks are sold: a 1,920 GB disk reads "1.92 TB". Memory
 * counts in 1024s, as memory is made: 1,024 GB of memory reads "1 TB". No page steps or converts sizes itself: it uses
 * formatStorage, formatBytes and bytesToGb for a disk, storage or file size, and formatMemory, formatBinaryBytes and
 * bytesToMemoryGb for memory (formatBinaryBytes also for the few sizes set in 1024s: see it).
 */
const STORAGE_STEP = 1000;
const MEMORY_STEP = 1024;
const STORAGE_UNITS = ['GB', 'TB', 'PB'] as const;
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

/** The space between a number and its unit. A page gets a no-break space, so no line ends between the two; a terminal
 *  draws plain spaces only, because a person marks and copies its cells. */
const unitSpace = (): string => (onBrowserPage() ? '\u00a0' : ' ');

/** A text whose numbers keep the word after them on their line ("3 vCPU", "8 cores"): for a count that comes from a
 *  strings file. A size from the formatters below has it already. */
export const keepUnits = (text: string): string => text.replace(/(\d) (?=\p{L})/gu, `$1${unitSpace()}`);

/** One number format for each language and number of digits: making one is far slower than using it, and a list of a hundred computers
 *  writes hundreds of sizes each time it is drawn. */
const sizeNumbers = new Map<string, Intl.NumberFormat>();
function sizeNumber(locale: string, digits: number): Intl.NumberFormat {
  const key = `${locale} ${digits}`;
  let f = sizeNumbers.get(key);
  if (!f) sizeNumbers.set(key, (f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })));
  return f;
}

/**
 * The one unit walk both storage formatters share: step to the next unit when the value rounded to a whole number
 * reaches a whole step (so 1023.6 B is "1 KB", 1023.75 GB is "1 TB" from bytes and from GB alike, whatever digits
 * each formatter shows), up to the last unit; then round in that unit with the formatter's digits (a value kept in a
 * unit never rounds up to a whole step there). Not a finite size of 0 or more: "—".
 */
function scaleSize(value: number, step: number, units: readonly string[], digitsOf: (i: number, v: number) => number, locale: string): string {
  if (!Number.isFinite(value) || value < 0) return '—';
  let v = value;
  let i = 0;
  for (;;) {
    // One promotion rule for every formatter: the digits shown never decide the unit.
    if (Math.round(v) >= step && i < units.length - 1) {
      v /= step;
      i++;
      continue;
    }
    const digits = digitsOf(i, v);
    const rounded = Math.round(v * 10 ** digits) / 10 ** digits;
    return shownInOrder(`${sizeNumber(locale, digits).format(rounded)}${unitSpace()}${units[i]}`);
  }
}

/** The size formatters for one step (the exported ones use STORAGE_STEP and MEMORY_STEP; tests read either policy through this). */
export function storageFormatters(step: number, locale?: string) {
  /** Bytes as GB under this policy (for a page that reads sizes in bytes and shows them with formatStorage). */
  const bytesToGb = (bytes: number): number => bytes / step ** 3;
  /** A size in bytes, B to PB: whole bytes, then one decimal under 10 of a unit. Not a finite size of 0 or more: "—". */
  const formatBytes = (bytes: number): string =>
    scaleSize(bytes, step, BYTE_UNITS, (i, v) => (i > 0 && Math.round(v * 10) / 10 < 10 ? 1 : 0), locale ?? hubLocale());
  /**
   * A size given in GB, in steps of the policy: under one step in GB (at most one decimal), then TB
   * and PB (at most two decimals). Trailing zeros drop ("1 TB", "1.5 TB", never "1.0 TB"); a size that rounds up to a
   * whole step reads in the next unit. Numbers follow the locale (the UI's unless one is given). Not a finite size of
   * 0 or more: "—".
   */
  const formatStorage = (gb: number, opts: { locale?: string } = {}): string =>
    scaleSize(gb, step, STORAGE_UNITS, (i) => (i === 0 ? 1 : 2), opts.locale ?? locale ?? hubLocale());
  return { bytesToGb, formatBytes, formatStorage };
}

/** Disk, storage and file sizes: `formatStorage` from GB, `formatBytes` from bytes, `bytesToGb` between them. */
export const { bytesToGb, formatBytes, formatStorage } = storageFormatters(STORAGE_STEP);

const memory = storageFormatters(MEMORY_STEP);
/** A memory size given in GB ("64 GB", "1 TB" for 1,024 GB): formatStorage's wording on the memory step. */
export const formatMemory: (gb: number, opts?: { locale?: string }) => string = memory.formatStorage;
/** A size in bytes on the memory step: memory, a size a person sets in GiB (a virtual machine's disk), and a limit the
 *  Hub sets in 1024s with the size it is compared with (a 24 × 1024 byte limit reads "24 KB", never rounded up). */
export const formatBinaryBytes: (bytes: number) => string = memory.formatBytes;
/** Bytes of memory as GB on the memory step (for a page that reads memory in bytes and shows it with formatMemory). */
export const bytesToMemoryGb: (bytes: number) => number = memory.bytesToGb;

function toDate(d: Date | string | number): Date {
  return d instanceof Date ? d : new Date(d);
}

// The invalid-date policy of every date formatter here: a date that does not read (an unparseable string, NaN)
// shows "—", the same mark as a size that does not read; Intl would throw a RangeError and fail the render.
const NO_DATE = '—';

export function formatDate(d: Date | string | number): string {
  const at = toDate(d);
  return Number.isNaN(at.getTime()) ? NO_DATE : dateFmt().format(at);
}

const dayFmts = new Map<string, Intl.DateTimeFormat>();
function dayFmtOf(locale: string, parts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale} ${JSON.stringify(parts)}`;
  let f = dayFmts.get(key);
  if (!f) dayFmts.set(key, f = new Intl.DateTimeFormat(locale, parts));
  return f;
}
/** The calendar year of a moment, in this device's time zone or the one named. */
const yearOf = (at: Date, timeZone: string | undefined): number =>
  timeZone === undefined ? at.getFullYear() : Number(dayFmtOf('en-US', { timeZone, year: 'numeric', numberingSystem: 'latn', calendar: 'gregory' }).format(at));

/** A date in `parts` (day, month, a weekday or a clock time; never the year), as the language writes them. The year joins by itself
 *  when it is not today's: in January, "Dec 29" alone would read as a day still to come. Every date without a year is written here.
 *  Both years are read in `parts.timeZone`; one that is unknown here throws a RangeError, as Intl does. */
export function formatDay(d: Date | string | number, parts: Intl.DateTimeFormatOptions, { now = Date.now(), locale = hubLocale() }: { now?: number; locale?: string } = {}): string {
  const at = toDate(d);
  if (Number.isNaN(at.getTime())) return NO_DATE;
  const same = yearOf(at, parts.timeZone) === yearOf(new Date(now), parts.timeZone);
  return dayFmtOf(locale, same ? parts : { ...parts, year: 'numeric' }).format(at);
}

const shortDay: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
const shortDayUtc: Intl.DateTimeFormatOptions = { ...shortDay, timeZone: 'UTC' };
const shortMoment = byLocale((l): Intl.DateTimeFormatOptions => ({ ...shortDay, hour: hourDigits(l), minute: '2-digit' }));

/** "Dec 30", and "Feb 5, 2027" in any other year than today's. `utc`: a day the API counts in UTC. */
export function formatShortDate(d: Date | string | number, { utc = false, now = Date.now() }: { utc?: boolean; now?: number } = {}): string {
  return formatDay(d, utc ? shortDayUtc : shortDay, { now });
}

/** "Dec 30, 2:05 PM"; with its year in any other year than today's. */
export function formatShortDateTime(d: Date | string | number, now: number = Date.now()): string {
  return formatDay(d, shortMoment(), { now });
}

/** Elapsed time in the largest whole unit, rounded down. */
export function formatElapsed(seconds: number): string {
  const [unit, scale] = seconds >= 86400 ? ['day', 86400] as const : seconds >= 3600 ? ['hour', 3600] as const : seconds >= 60 ? ['minute', 60] as const : ['second', 1] as const;
  return new Intl.NumberFormat(hubLocale(), { style: 'unit', unit, unitDisplay: 'long' }).format(Math.floor(seconds / scale));
}

export function formatDateTime(d: Date | string | number): string {
  const at = toDate(d);
  return Number.isNaN(at.getTime()) ? NO_DATE : dateTimeFmt().format(at);
}

/** A moment in full, for a card about it: the day of the week, the date, the time to the second and this device's time zone. */
export function formatMoment(d: Date | string | number): string {
  const at = toDate(d);
  return Number.isNaN(at.getTime()) ? NO_DATE : momentFmt().format(at);
}

/** The language's medium date and 24-hour time in UTC, with the zone said ("Dec 1, 2026, 13:30 UTC"), for a moment the
 *  server counts in UTC and its mails name in UTC; "—" for a date that does not read. In a right-to-left language the
 *  date is a first-strong isolate and "UTC" a left-to-right one, so neither is reordered. */
export function formatDateTimeUtc(d: Date | string | number): string {
  const at = toDate(d);
  if (Number.isNaN(at.getTime())) return NO_DATE;
  return hubDir() === 'rtl' ? `\u2068${dateTimeUtcFmt().format(at)}\u2069 \u2066UTC\u2069` : `${dateTimeUtcFmt().format(at)} UTC`;
}

/** A clock time, hours and minutes, in the Hub's language ("09:05", "9:05 AM", "09:05"); "—" for a date that does not read. */
export function formatTime(d: Date | string | number): string {
  const at = toDate(d);
  return Number.isNaN(at.getTime()) ? NO_DATE : timeFmt().format(at);
}

/** How far a moment is from `now`, as the whole Hub counts it: seconds under a minute, minutes under 60, hours under 24, days under 30,
 *  then months of 30 days and years. Always rounded down, so 48 minutes never read as an hour. Null for a date that does not read. */
function spanOf(d: Date | string | number, now: number): { n: number; unit: 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year'; ahead: boolean } | null {
  const at = toDate(d).getTime();
  if (Number.isNaN(at) || !Number.isFinite(now)) return null;
  const s = Math.abs(at - now) / 1000;
  const [unit, size] = s < 60 ? ['second', 1] as const : s < 3600 ? ['minute', 60] as const : s < 86400 ? ['hour', 3600] as const
    : s < 2592000 ? ['day', 86400] as const : s < 31536000 ? ['month', 2592000] as const : ['year', 31536000] as const;
  return { n: Math.floor(s / size), unit, ahead: at > now };
}

/** On a page: "48 minutes ago", "in 2 days", "1 day ago"; "—" for a date that does not read. Never "yesterday": that is a day of the
 *  calendar, and this counts hours. */
export function formatRelative(d: Date | string | number, now: number = Date.now()): string {
  const x = spanOf(d, now);
  if (!x) return NO_DATE;
  return x.n === 0 ? nowFmt().format(0, 'second') : relFmt().format(x.ahead ? x.n : -x.n, x.unit);
}

/** In a list: the same number, short ("48m", "1h", "3d"); "now" under a minute, "—" for a date that does not read. */
export function formatAge(d: Date | string | number, now: number = Date.now()): string {
  const x = spanOf(d, now);
  if (!x) return NO_DATE;
  if (x.unit === 'second') return nowFmt().format(0, 'second');
  // A narrow month is "m", as a minute is. In four languages the narrow unit is another unit's letter (Turkish "3d" is three minutes),
  // an English one, or a letter nobody uses for it.
  const locale = hubLocale(), short = x.unit === 'month' || /^(tr|ja|de|ar)\b/.test(locale);
  return new Intl.NumberFormat(locale, { style: 'unit', unit: x.unit, unitDisplay: short ? 'short' : 'narrow' }).format(x.n);
}

/** The flag of an ISO 3166 alpha-2 country code; '' for anything else. Web: the emoji ("SG" → 🇸🇬); terminal: the
 *  upper-case code ("SG"), see countryFlag.ts / countryFlag.term.ts. */
export { countryFlag } from './countryFlag';

/** A country code from a code or a flag already drawn ("sg", "SG", "🇸🇬" → a code countryFlag reads); anything else as given. */
export const asCode = (code: unknown): unknown => (typeof code === 'string' ? flagCode(code) ?? code : code);

/** A text label with its country's flag in front: the flag, an en space (FLAG_GAP, kit/flag.ts), then the text
 *  ("SG", "Singapore" → "🇸🇬 Singapore"; the terminal gives "SG Singapore"). `code` may also be a flag already drawn
 *  (a row's `flag` field). The text alone when the code has no flag,
 *  the flag alone when there is no text. The one way a page writes a flag into a string (a Select or Combobox option,
 *  a list cell, an accessible name); a rendered flag beside its text is `<CountryFlag code={c}>{text}</CountryFlag>`.
 *  An optional address precedes the whole label, with the same gap on both sides of the flag. */
export function flagged(code: unknown, text: string | null | undefined, address?: string | null): string {
  const flag = flagOf(asCode(code));
  const words = (text ?? '').trim();
  const place = flag && words ? `${flag}${FLAG_GAP}${words}` : flag || words;
  const ip = address?.trim();
  return ip && place ? `${ip}${FLAG_GAP}${place}` : ip || place;
}

/** A flagged label without its flag ("🇸🇬 Singapore" → "Singapore"); any other text as given. A list's typeahead and a
 *  sort compare the words, never the flag. */
export function unflagged(label: string): string {
  const at = label.indexOf(FLAG_GAP);
  return at > 0 && flagCode(label.slice(0, at)) ? label.slice(at + 1) : label;
}
