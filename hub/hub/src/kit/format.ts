// Numbers and dates through Intl in the language in use (kit/lang.ts hubLocale). Money is never formatted here:
// core/commerce owns money rules and its own formatting.
import { byLocale, hubLocale } from './lang';

const numberFmt = byLocale((l) => new Intl.NumberFormat(l));
const compactFmt = byLocale((l) => new Intl.NumberFormat(l, { notation: 'compact', maximumFractionDigits: 1 }));
const dateFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium' }));
const dateTimeFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short' }));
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
 * The storage unit policy: how many of one unit make the next (bytes → KB → MB → GB → TB → PB) for every storage
 * size the Hub shows, from GB or from bytes. Binary for now; a decimal choice is this one number (1000). No page
 * steps or converts sizes itself: it uses formatStorage, formatBytes and bytesToGb.
 */
const STORAGE_STEP = 1024;
const STORAGE_UNITS = ['GB', 'TB', 'PB'] as const;
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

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
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(rounded)} ${units[i]}`;
  }
}

/** The storage formatters for one step (the exported ones use STORAGE_STEP; tests read the other policy through this). */
export function storageFormatters(step: number, locale?: string) {
  /** Bytes as GB under this policy (for a page that reads sizes in bytes and shows them with formatStorage). */
  const bytesToGb = (bytes: number): number => bytes / step ** 3;
  /** A size in bytes, B to PB: whole bytes, then one decimal under 10 of a unit. Not a finite size of 0 or more: "—". */
  const formatBytes = (bytes: number): string =>
    scaleSize(bytes, step, BYTE_UNITS, (i, v) => (i > 0 && Math.round(v * 10) / 10 < 10 ? 1 : 0), locale ?? hubLocale());
  /**
   * A disk or memory size given in GB, in steps of the policy: under one step in GB (at most one decimal), then TB
   * and PB (at most two decimals). Trailing zeros drop ("1 TB", "1.5 TB", never "1.0 TB"); a size that rounds up to a
   * whole step reads in the next unit. Numbers follow the locale (the UI's unless one is given). Not a finite size of
   * 0 or more: "—".
   */
  const formatStorage = (gb: number, opts: { locale?: string } = {}): string =>
    scaleSize(gb, step, STORAGE_UNITS, (i) => (i === 0 ? 1 : 2), opts.locale ?? locale ?? hubLocale());
  return { bytesToGb, formatBytes, formatStorage };
}

export const { bytesToGb, formatBytes, formatStorage } = storageFormatters(STORAGE_STEP);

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
