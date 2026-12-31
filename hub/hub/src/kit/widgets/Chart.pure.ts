// The reckoning behind the kit Chart (web and terminal): which points there are, the axis with its round steps, which
// labels fit, where a line breaks. Every place is counted from the reading start, so right to left is a mirror and
// nothing here knows about it. Pure.
import { formatDay, formatShortDate, formatShortDateTime } from '../format';
import { byLocale, hubLocale } from '../lang';
import type { AxisUnit } from './figures.pure';

export const CHART_SERIES_MAX = 3;
export const CHART_POINTS_MAX = 500;
/** Beyond this a number is no figure anybody draws, and the spans between two of them leave the number range. */
const HUGE = 1e200;

export interface ChartSeries {
  id: string;
  /** What the line counts ("Orders"). */
  name: string;
  /** One value per point; null where none is known (the line breaks there, never a 0). */
  values: readonly (number | null)[];
}

export interface ChartData {
  /** Points along the axis. */
  n: number;
  series: readonly { id: string; name: string; values: readonly (number | null)[] }[];
  /** Epoch milliseconds, ascending, when every point has a time. */
  times: readonly number[] | null;
  /** The points' own words, when they have words and no times. */
  labels: readonly string[] | null;
  /** Points left out at the start because there were too many. */
  cut: number;
}

/** The points as they are drawn: at most three series, the latest 500 points, in the order of their times. */
export function chartData(series: readonly ChartSeries[], times?: readonly number[], labels?: readonly string[]): ChartData {
  const used = series.slice(0, CHART_SERIES_MAX);
  const all = Math.max(0, ...used.map((s) => s.values.length));
  const timed = times !== undefined && all > 0 && times.length >= all && times.slice(0, all).every((t) => Number.isFinite(t) && !Number.isNaN(new Date(t).getTime()));
  let order = Array.from({ length: all }, (_, i) => i);
  if (timed) order = order.sort((a, b) => times[a]! - times[b]! || a - b);
  const cut = Math.max(0, all - CHART_POINTS_MAX);
  order = order.slice(cut);
  const read = (v: number | null | undefined) => (typeof v === 'number' && Math.abs(v) < HUGE ? v : null);
  return {
    n: order.length,
    series: used.map((s) => ({ id: s.id, name: s.name, values: order.map((i) => read(s.values[i])) })),
    times: timed ? order.map((i) => times[i]!) : null,
    labels: !timed && labels !== undefined && labels.length > 0 ? order.map((i) => labels[i] ?? '') : null,
    cut,
  };
}

export interface Reach {
  low: number;
  high: number;
  last: number;
}
/** The lowest, highest and latest known value; null when none is known. */
export function reachOf(values: readonly (number | null)[]): Reach | null {
  let low = Infinity;
  let high = -Infinity;
  let last: number | null = null;
  for (const v of values) {
    if (v === null) continue;
    if (v < low) low = v;
    if (v > high) high = v;
    last = v;
  }
  return last === null ? null : { low, high, last };
}

export interface Scale {
  from: number;
  to: number;
  step: number;
  ticks: readonly number[];
}

const STEPS = [1, 2, 2.5, 5, 10];
/** The next round step at or above `raw` (1, 2, 2.5 or 5 times a power of ten). */
function roundStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw));
  const found = STEPS.find((s) => s * power >= raw * (1 - 1e-9)) ?? 10;
  return found * power;
}

/** The value axis for what is drawn: round steps, about `want` of them. Bars always start at 0, and so does a line,
 *  unless its values lie close together far from 0 (a temperature, a price), where 0 would press them flat. */
export function scaleOf(low: number, high: number, bars: boolean, want: number): Scale {
  const near = !bars && low * high > 0 && high - low < 0.25 * Math.max(Math.abs(low), Math.abs(high)) && high > low;
  let lo = near ? low : Math.min(0, low);
  let hi = near ? high : Math.max(0, high);
  if (lo === hi) hi = lo + 1;
  const whole = Number.isInteger(low) && Number.isInteger(high);
  let step = roundStep((hi - lo) / Math.max(1, want));
  if (whole && step < 1) step = 1;
  const first = Math.floor(lo / step + 1e-9);
  const end = Math.ceil(hi / step - 1e-9);
  // Counted in steps, so no tick carries the dust of adding fractions up; with fewer digits kept, ticks close together far from 0
  // would be the same number.
  const ticks: number[] = [];
  for (let i = first; i <= end && ticks.length < 24; i++) ticks.push(i === 0 ? 0 : Number((i * step).toPrecision(15)));
  lo = ticks[0]!;
  hi = ticks[ticks.length - 1]!;
  return { from: lo, to: hi, step, ticks };
}

/** The most decimals every browser writes. */
const DECIMALS_MAX = 20;
const tickFormats = new Map<string, Intl.NumberFormat>();
function tickFormat(notation: 'standard' | 'compact' | 'scientific', digits: number): Intl.NumberFormat {
  const key = `${hubLocale()} ${notation} ${digits}`;
  let f = tickFormats.get(key);
  if (!f) tickFormats.set(key, (f = new Intl.NumberFormat(hubLocale(), { notation, maximumFractionDigits: Math.min(DECIMALS_MAX, digits) })));
  return f;
}
/** The axis numbers, one style for the whole axis: in full under 10,000, else shortened; as many decimals as the step has.
 *  `more`: how many decimals more than that. */
export function tickWords(scale: Scale, more = 0): string[] {
  const size = Math.max(Math.abs(scale.from), Math.abs(scale.to));
  // Powers of ten only where the numbers themselves are huge or tiny: a tiny step between ordinary ones needs its decimals.
  if (size >= 1e15 || (scale.step < 1e-6 && size < 1e-3)) return scale.ticks.map((v) => (v === 0 ? tickFormat('compact', 3).format(0) : tickFormat('scientific', 2 + more).format(v)));
  if (size >= 10_000) return scale.ticks.map((v) => tickFormat('compact', 3 + more).format(v));
  const digits = Math.min(8, Math.max(0, Math.ceil(-Math.log10(scale.step) - 1e-9) + (/^25/.test(scale.step.toExponential().replace('.', '')) ? 1 : 0)));
  return scale.ticks.map((v) => tickFormat('standard', digits + more).format(v));
}

/** Two neighbours that read the same; a minus before a 0 (with the direction marks some languages put beside it) tells nothing apart. */
function readTwice(words: readonly string[]): boolean {
  const bare = words.map((x) => x.replace(/[-\u2212\u061c\u200e\u200f]/g, ''));
  return bare.some((x, i) => i > 0 && x === bare[i - 1]);
}
/** The axis as it is read: its numbers with their unit. Where two neighbours would read the same ("1.25M" twice, for values close
 *  together far from 0) the whole axis says as many digits more as tell them apart, and one on top, which writes a step of 2.5 whole. */
export function scaleWords(scale: Scale, unit: Pick<AxisUnit, 'words'>): string[] {
  const say = (more: number): string[] => tickWords(scale, more).map((d, i) => unit.words(d, scale.ticks[i]!, more));
  const short = say(0);
  if (!readTwice(short)) return short;
  for (let more = 1; more < DECIMALS_MAX - 1; more++) if (!readTwice(say(more))) return say(more + 1);
  return short;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const clock = byLocale((l) => new Intl.DateTimeFormat(l, { timeStyle: 'short' }));
const monthYear = byLocale((l) => new Intl.DateTimeFormat(l, { month: 'short', year: 'numeric' }));
const FULL_DAY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
const fullDate = byLocale((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric' }));

/** Whether every point is a whole day (midnight here or in UTC): then no clock time is shown. */
function wholeDays(times: readonly number[]): boolean {
  return times.every((t) => t % DAY === 0) || times.every((t) => { const d = new Date(t); return d.getHours() === 0 && d.getMinutes() === 0; });
}

/** The words under the axis, one per point, and the longer words of the read-out. A day that came as UTC midnight is
 *  written as that day, whatever zone the reader is in; one of another year than today's has its year. */
export function pointWords(data: ChartData, entry: (n: number) => string, now: number = Date.now()): { axis: string[]; full: string[] } {
  const { times, labels, n } = data;
  if (times && n > 0) {
    const span = times[n - 1]! - times[0]!;
    const days = n > 1 && wholeDays(times);
    // The one-off shift that makes a UTC midnight fall on its own day here.
    const at = days && times.every((t) => t % DAY === 0) ? times.map((t) => { const d = new Date(t); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(); }) : times;
    const plain = (f: Intl.DateTimeFormat) => (t: number) => f.format(t);
    const axis = !days && span <= 36 * HOUR ? plain(clock()) : span <= 400 * DAY ? (t: number) => formatShortDate(t, { now }) : plain(monthYear());
    const full = span > 300 * DAY ? plain(fullDate()) : days ? (t: number) => formatDay(t, FULL_DAY, { now }) : (t: number) => formatShortDateTime(t, now);
    return { axis: at.map((t) => axis(t)), full: at.map((t) => full(t)) };
  }
  if (labels) return { axis: [...labels], full: labels.map((l, i) => l || entry(i + 1)) };
  const numbers = Array.from({ length: n }, (_, i) => entry(i + 1));
  return { axis: [], full: numbers };
}

/** Where each point stands from the reading start, 0 to `width`: bars in the middle of their slot, a line by its time. */
export function placesOf(data: ChartData, width: number, bars: boolean): number[] {
  const { n, times } = data;
  if (n === 0) return [];
  if (bars) return Array.from({ length: n }, (_, i) => ((i + 0.5) * width) / n);
  if (n === 1) return [width / 2];
  const span = times ? times[n - 1]! - times[0]! : 0;
  if (times && span > 0) return times.map((t) => ((t - times[0]!) / span) * width);
  return Array.from({ length: n }, (_, i) => (i * width) / (n - 1));
}

export interface AxisLabel {
  key: number;
  text: string;
  /** From the reading start. */
  start: number;
  width: number;
  /** Longer than a label may be: it ends in an ellipsis. */
  cut: boolean;
}
/** The labels under the axis that fit without touching: the same words twice in a row count once, then every one, every
 *  second, every third. A label stays inside the plot. All of them may stand closer, half of `gap` apart: a week with every
 *  day named is read faster than one with every second. */
export function axisLabels(words: readonly string[], places: readonly number[], width: number, wide: (text: string) => number, most: number, gap: number): AxisLabel[] {
  const all: AxisLabel[] = [];
  words.forEach((text, i) => {
    if (text === '' || text === words[i - 1]) return;
    const long = Math.ceil(wide(text));
    const w = Math.min(most, long);
    all.push({ key: i, text, width: w, cut: long > most, start: Math.max(0, Math.min(width - w, places[i]! - w / 2)) });
  });
  for (let every = 1; every < all.length; every++) {
    const some = all.filter((_, i) => i % every === 0);
    const apart = every === 1 ? gap / 2 : gap;
    if (some.every((l, i) => i === 0 || l.start >= some[i - 1]!.start + some[i - 1]!.width + apart)) return some;
  }
  return all.slice(0, 1);
}

const f1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** The runs of known values: a line is drawn over each, and never across a gap. */
export function runsOf(values: readonly (number | null)[]): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    const open = out[out.length - 1];
    if (open && open.to === i - 1) open.to = i;
    else out.push({ from: i, to: i });
  });
  return out;
}

/** One SVG path over the runs of two points and more. */
export function linePath(values: readonly (number | null)[], places: readonly number[], y: (v: number) => number): string {
  return runsOf(values)
    .filter((r) => r.to > r.from)
    .map((r) => values.slice(r.from, r.to + 1).map((v, k) => `${k === 0 ? 'M' : 'L'}${f1(places[r.from + k]!)} ${f1(y(v!))}`).join(''))
    .join('');
}

/** The same runs closed down to the zero line, for the light wash under a single line. */
export function areaPath(values: readonly (number | null)[], places: readonly number[], y: (v: number) => number, zero: number): string {
  return runsOf(values)
    .filter((r) => r.to > r.from)
    .map((r) => `M${f1(places[r.from]!)} ${f1(zero)}${values.slice(r.from, r.to + 1).map((v, k) => `L${f1(places[r.from + k]!)} ${f1(y(v!))}`).join('')}L${f1(places[r.to]!)} ${f1(zero)}Z`)
    .join('');
}

const BAR_MAX = 24;
const BAR_GAP = 2;
/** The width of one bar with `s` of them side by side in a slot; null when bars that thin could not be told apart (the
 *  chart then draws lines). */
export function barWidth(slot: number, s: number): number | null {
  const room = slot * 0.72 - BAR_GAP * (s - 1);
  const w = Math.min(BAR_MAX, Math.floor(room / s));
  return w >= 2 ? w : null;
}
/** The offset of bar `k` of `s` from the middle of its slot. */
export const barOffset = (k: number, s: number, w: number): number => k * (w + BAR_GAP) - (s * w + (s - 1) * BAR_GAP) / 2;

/** The point nearest to `at`. */
export function nearest(places: readonly number[], at: number): number {
  let best = 0;
  places.forEach((p, i) => { if (Math.abs(p - at) < Math.abs(places[best]! - at)) best = i; });
  return best;
}
