// The words around a number, shared by the web's and the terminal's NumberField: its unit in the right plural ("1 day",
// "30 days"), and the sentence under a number outside the limits. A number a person typed is never brought inside the
// limits for them: it stays as typed, this sentence stands under it, and the page's button waits (`numberFits`).
import { byLocale, hubLocale } from '../lang';
import { useStrings } from '../strings';
import strings from './NumberField.strings.en.json';

/** A unit whose word follows the number: "1 day", "30 days". */
export type NumberMeasure = 'day' | 'hour' | 'minute' | 'second';

type UnitWords = Record<NumberMeasure, Intl.NumberFormat>;
let unitWords: (() => UnitWords) | undefined;

/** The word of a unit beside this number, in the language in use; the plural while there is no number. */
export function measureWord(measure: NumberMeasure, n: number): string {
  // Made on first use: a kit module runs nothing at load.
  unitWords ??= byLocale((locale) => {
    // Chinese has a one-character word that the Hub's texts use (秒); its long form is another one (秒钟).
    const of = (unit: NumberMeasure) => new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: locale.startsWith('zh') ? 'short' : 'long' });
    return { day: of('day'), hour: of('hour'), minute: of('minute'), second: of('second') };
  });
  // Without a number: the word after a usual one (NaN would take a form of its own in some languages).
  const parts = unitWords()[measure].formatToParts(Number.isFinite(n) ? n : 10);
  return parts.filter((p) => p.type === 'unit').map((p) => p.value).join('').trim();
}

const WHOLE: Intl.NumberFormatOptions = { maximumFractionDigits: 0 };
/** How a field writes its number, and so what goes in: without a format of its own only whole numbers, unless its step has decimals. */
export const numberFormat = (own: Intl.NumberFormatOptions | undefined, step: number | undefined): Intl.NumberFormatOptions | undefined => own ?? (step === undefined || Number.isInteger(step) ? WHOLE : undefined);

/** Whether a typed text is exactly how its number is written: "5" is, "05" and "1.0" are not. */
export const isWritten = (text: string, n: number): boolean => text === (Number.isNaN(n) ? '' : String(n));

/** Whether a number is inside the limits. An empty field (NaN) is: whether it may be empty is the page's to say. */
export const numberFits = (n: number, min?: number, max?: number): boolean => Number.isNaN(n) || ((min === undefined || n >= min) && (max === undefined || n <= max));

export interface Limits {
  value: number;
  min?: number;
  max?: number;
  formatOptions?: Intl.NumberFormatOptions;
  /** The number is being typed: one below the least may still grow into the limits (the 1 of 15). */
  typing?: boolean;
  /** An empty field gets the sentence too: for the reason beside a button that waits for the number. */
  needed?: boolean;
}

/** The sentence under a number outside the limits, or undefined. A page takes it as the reason its button waits. */
export function useLimitsError({ value, min, max, formatOptions, typing = false, needed = false }: Limits): string | undefined {
  const t = useStrings(strings);
  if (Number.isNaN(value) ? !needed : numberFits(value, min, max)) return undefined;
  if (typing && min !== undefined && value < min) return undefined;
  const shown = new Intl.NumberFormat(hubLocale(), formatOptions);
  if (min !== undefined && max !== undefined) return t('number.between', { min: shown.format(min), max: shown.format(max) });
  return min !== undefined ? t('number.least', { min: shown.format(min) }) : t('number.most', { max: shown.format(max ?? 0) });
}
