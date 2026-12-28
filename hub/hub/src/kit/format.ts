// Numbers and dates through Intl in the language in use (kit/lang.ts hubLocale). Money is never formatted here:
// core/commerce owns money rules and its own formatting.
import { onBrowserPage } from '../core/browserPage';
import { byLocale, hubDir, hubLocale } from './lang';
import { countryFlag as flagOf } from './countryFlag';
import { FLAG_GAP, flagCode } from './flag';
import { shownInOrder } from './strings';

const numberFmt = byLocale((l) => new Intl.NumberFormat(l));
const compactFmt = byLocale((l) => new Intl.NumberFormat(l, { notation: 'compact', maximumFractionDigits: 1 }));
const dateFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium' }));
const dateTimeFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short' }));
const dateTimeUtcFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23', timeZone: 'UTC' }));
const momentFmt = byLocale((l) => new Intl.DateTimeFormat(l, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }));
const timeFmt = byLocale((l) => new Intl.DateTimeFormat(l, { hour: '2-digit', minute: '2-digit' }));
const relFmt = byLocale((l) => new Intl.RelativeTimeFormat(l, { numeric: 'auto' }));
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
    return shownInOrder(`${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(rounded)}${unitSpace()}${units[i]}`);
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

/** "3 minutes ago", "in 2 days", "yesterday"; "—" for a date that does not read. */
export function formatRelative(d: Date | string | number, now: number = Date.now()): string {
  const at = toDate(d).getTime();
  if (Number.isNaN(at) || !Number.isFinite(now)) return NO_DATE;
  const diff = (at - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return relFmt().format(Math.round(diff), 'second');
  if (abs < 2700) return relFmt().format(Math.round(diff / 60), 'minute');
  if (abs < 79200) return relFmt().format(Math.round(diff / 3600), 'hour');
  if (abs < 2592000) return relFmt().format(Math.round(diff / 86400), 'day');
  if (abs < 31536000) return relFmt().format(Math.round(diff / 2592000), 'month');
  return relFmt().format(Math.round(diff / 31536000), 'year');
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
