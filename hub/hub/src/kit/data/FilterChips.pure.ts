// Filter chips, pure: the chip and option shapes, a chip's value text and the count of filters on (shared by the web
// FilterChips and its terminal sibling; FilterChips.tsx re-exports them).
import type { ReactElement } from 'react';
import type { PixelSignName } from '../PixelSign';
import type { useStrings } from '../strings';
import type chipStrings from './FilterChips.strings.en.json';
import { type FilterKind, type FilterValue, parseFilter } from './DataTableViewLogic';

/** One choice of a single or multi filter. */
export interface FilterOption {
  value: string;
  label: string;
  /** How many rows have it (shown muted at the end of the option). */
  count?: number;
  /** A small decorative picture before the label (a computer's `ComputerMark`), in the option row and in the chip while
   *  the option is its value. A picture only, never text: its place is hidden from assistive technology, so the label
   *  alone stays the option's name and the chip's name. */
  mark?: ReactElement;
  /** One short line under the label in the chip's menu that says what the option keeps (resolved string). With it, the
   *  option's accessible description is this line, then its count. A segmented display shows no line. */
  description?: string;
  /** Its state sign, where the choice is a state: ok works, soon starts by itself, needs waits for the person, bad failed, off stands. */
  tone?: FilterTone;
  /** Its own colour (a project's `#RRGGBB`), drawn as a small square. */
  color?: string;
  /** Its country, as two letters: before the first fact, or before the name where there is none. */
  flag?: string;
  /** Short facts under the name (the city, the plan). They stand apart by room, never by dots. */
  facts?: readonly string[];
  /** Other words people search it by (a country's English name), never shown. */
  says?: string;
}

/** The states a choice can carry a sign for. */
export type FilterTone = 'ok' | 'soon' | 'wait' | 'needs' | 'bad' | 'off';

/** One filter of a toolbar: its name, choices, current value in URL form and how to change it. */
export interface FilterChip {
  id: string;
  /** Chip name, e.g. "State" (resolved string). */
  label: string;
  options: readonly FilterOption[];
  /** Current value in URL form; undefined = any. */
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Default 'single'. */
  kind?: FilterKind;
  /** Single filters only: a segmented control on wide toolbars. */
  display?: 'chip' | 'segmented';
  /** Localized label for the unfiltered choice of an optional single filter. Defaults to “Any”. */
  anyLabel?: string;
  /** One short line under that choice in the chip's menu: what picking a value opens up ("Pick one mailbox to see its
   *  +tags."). A resolved string; the segmented display shows no line. */
  anyDescription?: string;
  /** Always has a value (an Unread | Archive switch): no "Any", no ×, not counted, not cleared. */
  required?: boolean;
  /** Range filters: bounds, step and how a number reads. */
  range?: { min?: number; max?: number; step?: number; format?: (n: number) => string };
  /** Parsed value (useDataView passes it; derived from `value` otherwise). */
  filter?: FilterValue;
  /** The sign of this kind in the filter window; without one it goes by the id (FilterFace.tsx). */
  sign?: PixelSignName;
  /** The marks of its choices are drawings (a server's machine): the window gives them more room. */
  art?: boolean;
}

/** The chip strings' translate function. */
export type ChipT = ReturnType<typeof useStrings<typeof chipStrings>>;

/** The chip's value, parsed. */
export function parsed(f: FilterChip): FilterValue | undefined {
  return f.filter ?? parseFilter(f.kind ?? 'single', f.value);
}

/** The chip's value text: "Running", "Running +1", "2–8 GB", "≥ 2". */
export function chipValueText(f: FilterChip, t: ChipT): string | undefined {
  const v = parsed(f);
  if (!v) return undefined;
  const label = (id: string) => f.options.find((o) => o.value === id)?.label ?? id;
  if (v.kind === 'single') return label(v.value);
  if (v.kind === 'multi') {
    const [first, ...rest] = v.values;
    if (first === undefined) return undefined;
    return rest.length > 0 ? t('chip.more', { first: label(first), count: rest.length }) : label(first);
  }
  const fmt = f.range?.format ?? String;
  if (v.min !== undefined && v.max !== undefined) return t('chip.between', { min: fmt(v.min), max: fmt(v.max) });
  if (v.min !== undefined) return t('chip.atLeast', { min: fmt(v.min) });
  if (v.max !== undefined) return t('chip.atMost', { max: fmt(v.max) });
  return undefined;
}

/** How many filters are set; a required filter always has a value and is not counted. */
export function activeCount(filters: readonly FilterChip[]): number {
  return filters.filter((f) => !f.required && parsed(f) !== undefined).length;
}

/** What the required filters are set to, for the folded Filters button ("Inbox"): a required filter always has a value and
 *  is not counted, so a toolbar folded to one button would show no chosen value at all. */
export function requiredValues(filters: readonly FilterChip[], t: ChipT): string[] {
  return filters.flatMap((f) => (f.required ? [chipValueText(f, t) ?? ''] : [])).filter((x) => x !== '');
}

/** A single-choice filter drawn as a segmented control on wide toolbars. */
export const isSegmentedFilter = (f: FilterChip): boolean => f.display === 'segmented' && (f.kind ?? 'single') === 'single';

/** The options the segmented control draws and the terminal measures, in the same order. */
export function filterSegments(f: FilterChip, defaultLabel: string) {
  const choices = f.options.map(({ value, label, count }) => ({ id: value, label, count }));
  return f.required ? choices : [{ id: '__any', label: f.anyLabel ?? defaultLabel }, ...choices];
}

/** The first filter control of a group or toolbar: a chip, a segmented control's radio or the folded Filters button. */
export const FILTER_CONTROL = '[data-chip] button, [role="radio"], [data-filters-trigger]';

/** The bounds a range filter's two number boxes take (ViewFilter `range`). */
export interface RangeBounds {
  min?: number;
  max?: number;
  step?: number;
}

const stepDigits = (step: number): number => {
  const t = String(step);
  const e = t.indexOf('e-');
  if (e >= 0) return Number(t.slice(e + 2));
  const dot = t.indexOf('.');
  return dot >= 0 ? t.length - dot - 1 : 0;
};
// react-aria's roundToStepPrecision: only a fractional grid rounds (a float remainder), to one digit past the finer of
// the step's and the grid origin's (a minimum of 0.004 on a 0.1 step keeps its thousandths: rounding it at the step's
// precision would move the minimum itself, below or above the bounds).
const toStepPrecision = (n: number, step: number, base = 0): number => {
  const d = Math.max(stepDigits(step), Number.isFinite(base) ? stepDigits(base) : 0);
  if (d === 0) return n;
  const pow = 10 ** (d + 1);
  return Math.round(n * pow) / pow;
};

/** The last value on the step grid (from `base`) that is not above `hi`, after the grid's precision rounding: the
 *  quotient is floored as it is (a rounded quotient could step past `hi`), and a float quotient just under a whole step
 *  takes that step only when it stays at or below `hi`. With a minimum (`lo`, the grid origin), never below it: a range
 *  narrower than one step holds only the minimum. */
function lastStepAtOrBelow(hi: number, base: number, step: number, lo: number | undefined): number {
  const k = Math.floor((hi - base) / step);
  for (const n of [k + 1, k, k - 1]) {
    const v = toStepPrecision(base + n * step, step, base);
    if (v <= hi && (lo === undefined || v >= lo)) return v;
  }
  return lo ?? base;
}

/** One end of a range filter as it is committed, on the web and in the terminal alike: empty or not a number is no end
 *  (open), anything else is snapped to the step (from `min`, or 0) and kept inside the bounds, the rule of the web's
 *  NumberField (react-aria clamps and snaps the typed value when it commits). */
export function rangeEnd(value: number | string | undefined, bounds?: RangeBounds): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return undefined;
  const lo = bounds?.min !== undefined && Number.isFinite(bounds.min) ? bounds.min : undefined;
  const hi = bounds?.max !== undefined && Number.isFinite(bounds.max) ? bounds.max : undefined;
  const step = bounds?.step !== undefined && Number.isFinite(bounds.step) && bounds.step > 0 ? bounds.step : undefined;
  // A missing bound is no bound (never the typed value, which would undo the other clamp).
  if (step === undefined) return Math.min(hi ?? Number.POSITIVE_INFINITY, Math.max(lo ?? Number.NEGATIVE_INFINITY, n));
  const base = lo ?? 0;
  const rem = (n - base) % step;
  let v = toStepPrecision(Math.abs(rem) * 2 >= step ? n + Math.sign(rem) * (step - Math.abs(rem)) : n - rem, step, base);
  if (lo !== undefined && v < lo) v = lo;
  if (hi !== undefined && v > hi) v = lastStepAtOrBelow(hi, base, step, lo);
  return toStepPrecision(v, step, base);
}
