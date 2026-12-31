// A figure in the Hub's language: a dashboard tile's number, a chart's axis and its read-out. Pure.
// - Its form says what it is: a plain number with a word after it ("42 orders"), a percentage, a size in bytes, money, or
//   a length of time in seconds.
// - A figure too long for a tile is shortened ("12.4M"); figureInFull always gives every digit.
// - Something that is not a finite number is never drawn as 0: the caller says what is missing.
import { byLocale, hubLocale } from '../lang';
import { formatBinaryBytes, formatBytes } from '../format';
import { shownInOrder } from '../strings';

/** `bytes` counts in thousands (disks, files), `memory` in 1024s, as the Hub's own pages do. */
export type FigureKind = 'number' | 'percent' | 'bytes' | 'memory' | 'money' | 'seconds';
export interface FigureForm {
  as: FigureKind;
  /** The word after a plain number ("orders"); for money the currency's three letters ("EUR"). "" for none. */
  unit: string;
  /** A plain number that is this many or more: "99+", "99+ orders". */
  atLeast?: true;
}
/** The form of a value nothing is said about. */
export const PLAIN_FIGURE: FigureForm = { as: 'number', unit: '' };

/** From here on a figure is shortened: 10,000,000 is the first with more than seven digits. */
const SHORTEN_FROM = 1e7;
/** Past this a compact number is digits again ("1,000,000T"): powers of ten read better. */
const POWERS_FROM = 1e15;

const plain = byLocale((l) => new Intl.NumberFormat(l, { maximumFractionDigits: 2 }));
const small = byLocale((l) => new Intl.NumberFormat(l, { maximumSignificantDigits: 3 }));
const compact = byLocale((l) => new Intl.NumberFormat(l, { notation: 'compact', maximumFractionDigits: 2 }));
const powers = byLocale((l) => new Intl.NumberFormat(l, { notation: 'scientific', maximumFractionDigits: 2 }));
const percent = byLocale((l) => new Intl.NumberFormat(l, { style: 'percent', maximumFractionDigits: 1 }));
const compactPercent = byLocale((l) => new Intl.NumberFormat(l, { style: 'percent', notation: 'compact', maximumFractionDigits: 1 }));

const money = new Map<string, Intl.NumberFormat | null>();
/** Money in `code`; null when the three letters are no currency (Intl would draw any three as one). */
function moneyFormat(code: string, short: boolean): Intl.NumberFormat | null {
  const locale = hubLocale();
  const key = `${locale} ${code} ${short}`;
  const had = money.get(key);
  if (had !== undefined) return had;
  let made: Intl.NumberFormat | null = null;
  if (/^[A-Z]{3}$/.test(code) && Intl.supportedValuesOf('currency').includes(code)) {
    made = new Intl.NumberFormat(locale, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol', ...(short ? { notation: 'compact', maximumFractionDigits: 2 } : {}) });
  }
  money.set(key, made);
  return made;
}

const TIME_UNITS = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]] as const;
type TimeUnit = (typeof TIME_UNITS)[number][0] | 'millisecond';
const lengths = new Map<string, Intl.NumberFormat>();
export function timeUnitFormat(unit: TimeUnit, digits = 1): Intl.NumberFormat {
  const key = `${hubLocale()} ${unit} ${digits}`;
  let f = lengths.get(key);
  if (!f) lengths.set(key, (f = new Intl.NumberFormat(hubLocale(), { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: digits })));
  return f;
}
/** "2 days 3 hr", "4 min 10 sec", "0.8 sec", "120 ms": the two largest units of it. */
function lengthOfTime(n: number): string {
  const size = Math.abs(n);
  const sign = n < 0 ? '\u2212' : '';
  if (size > 0 && size < 0.95) return sign + timeUnitFormat('millisecond').format(Math.round(size * 1e4) / 10);
  if (size < 60) return sign + timeUnitFormat('second').format(Math.round(size * 10) / 10);
  const i = TIME_UNITS.findIndex(([, s]) => size >= s);
  const [unit, one] = TIME_UNITS[i]!;
  const [next, part] = TIME_UNITS[i + 1]!;
  let whole = Math.floor(size / one);
  let rest = Math.round((size - whole * one) / part);
  if (rest * part >= one) { whole += 1; rest = 0; }
  return sign + timeUnitFormat(unit).format(whole) + (rest > 0 ? ` ${timeUnitFormat(next).format(rest)}` : '');
}

/** A finite number and nothing else: digits in a text count ("42", "59.90"); an empty text, true or a list do not. */
export function figureOf(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string' || !/^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const withUnit = (digits: string, unit: string): string => shownInOrder(unit ? `${digits}\u00a0${unit}` : digits);

function digitsOf(n: number, short: boolean): string {
  const size = Math.abs(n);
  if (short && size >= POWERS_FROM) return powers().format(n);
  if (short && size >= SHORTEN_FROM) return compact().format(n);
  return size > 0 && size < 1 ? small().format(n) : plain().format(n);
}

function draw(n: number, { as, unit, atLeast }: FigureForm, short: boolean): string {
  const size = Math.abs(n);
  switch (as) {
    case 'percent':
      return shownInOrder((short && size >= SHORTEN_FROM ? compactPercent() : percent()).format(n / 100));
    case 'bytes':
    case 'memory':
      return (n < 0 ? '\u2212' : '') + (as === 'bytes' ? formatBytes : formatBinaryBytes)(size);
    case 'seconds':
      return shownInOrder(lengthOfTime(n));
    case 'money': {
      const f = size < POWERS_FROM ? moneyFormat(unit, short && size >= SHORTEN_FROM) : null;
      return f ? shownInOrder(f.format(n)) : withUnit(digitsOf(n, short), unit);
    }
    default:
      return withUnit(digitsOf(n, short) + (atLeast ? '+' : ''), unit);
  }
}

/** The figure as a tile draws it, shortened when it is very long. */
export const figure = (n: number, form: FigureForm = PLAIN_FIGURE): string => draw(n, form, true);
/** Every digit of it: for a screen reader, a table and the pointer. */
export const figureInFull = (n: number, form: FigureForm = PLAIN_FIGURE): string => draw(n, form, false);

const NARROW = /[\s.,:;'’|!ijltfrI()[\]-]/;
const BROAD = /[mwMW%@—…]|[\u1100-\u11ff\u2e80-\ud7ff\uf900-\ufaff\uff00-\uffef]/;
/** About how wide a short text stands in bold letters, in em. Reckoned for a wide face: the Hub's own is a little
 *  narrower, but until it is there, or where a look names another, the text must still fit. */
export function emOf(text: string): number {
  let em = 0;
  for (const c of text) em += BROAD.test(c) ? 1.05 : NARROW.test(c) ? 0.42 : 0.72;
  return Math.round(em * 100) / 100;
}

/** The unit an axis counts in, so that its steps are round in the words it shows: 1,500,000,000 bytes are 1.5 GB. */
export interface AxisUnit {
  /** One step of the axis unit in the value's own unit. */
  one: number;
  /** A tick's digits with what belongs after them. `more`: how many decimals more than usual, where the unit writes the tick itself. */
  words: (digits: string, tick: number, more?: number) => string;
}
const BYTES = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
const tickPercents = new Map<string, Intl.NumberFormat>();
function tickPercent(digits: number): Intl.NumberFormat {
  const key = `${hubLocale()} ${digits}`;
  let f = tickPercents.get(key);
  if (!f) tickPercents.set(key, (f = new Intl.NumberFormat(hubLocale(), { style: 'percent', maximumFractionDigits: digits })));
  return f;
}
export function axisUnit(form: FigureForm, most: number): AxisUnit {
  if (form.as === 'bytes' || form.as === 'memory') {
    const step = form.as === 'bytes' ? 1000 : 1024;
    const i = most >= 1 ? Math.min(BYTES.length - 1, Math.floor(Math.log(most) / Math.log(step) + 1e-9)) : 0;
    return { one: step ** i, words: (d) => withUnit(d, BYTES[i]!) };
  }
  if (form.as === 'seconds') {
    const [unit, one] = TIME_UNITS.find(([, s]) => most >= 2 * s) ?? (most > 0 && most < 1 ? (['millisecond', 0.001] as const) : (['second', 1] as const));
    return { one, words: (_, tick, more = 0) => shownInOrder(timeUnitFormat(unit, 1 + more).format(tick)) };
  }
  if (form.as === 'percent') return { one: 1, words: (_, tick, more = 0) => shownInOrder(tickPercent(1 + more).format(tick / 100)) };
  return { one: 1, words: (d) => d };
}
