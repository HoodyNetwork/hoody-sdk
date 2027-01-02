// Words for market values: strings go through t(), the formatting rules stay in logic.ts.
import { type Translate } from '@kit';
import { hubLocale } from '@kit/pure';

/** The longest text a kit InfoTip takes (INFO_TIP_MAX): a longer tip is left out, and the cell shows its words alone. */
const TIP_MAX = 200;
const fits = (tip: string): string => (tip.length <= TIP_MAX ? tip : '');
import { listingRules } from '@core';
import { type Delivery, type Term, money } from '../logic';
import type strings from '../strings.en.json';

export type T = Translate<typeof strings>;

/** A country's name in English, falling back to its code (core's, shared with the listing facts): for the search only, a
 *  person reads localCountryName. */
export const countryName = listingRules.countryName;

/** A list row's Delivery cell: "Instant" for the stock rail (no asterisk: the row says what the delivery is; the full
 *  promise stays in the inspector and the footnote over the list), else the same words as deliveryText. */
export function deliveryCell(t: T, d: Delivery): string {
  return d.k === 'now' ? t('delivery.instant') : deliveryText(t, d);
}

/** A country's name in the Hub's language ("Kanada" in German), falling back to its code; '' for no code. */
export function localCountryName(code: string): string {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return c;
  try {
    return new Intl.DisplayNames([hubLocale()], { type: 'region' }).of(c) ?? c;
  } catch {
    return c;
  }
}

/** The Location cell's tip: the city and the country ("Beauharnois, Canada"); '' when the row lacks either or the city is
 *  the country ("Singapore"): the cell then already says all it knows. */
export function placeTip(t: T, l: { city: string; country: string }): string {
  const city = l.city.trim();
  const country = localCountryName(l.country);
  return city && country && city !== country ? fits(t('tip.place', { city, country })) : '';
}

/** The Processor cell's tip: the CPU benchmark score when the listing has one ("Geekbench multi-core: 46,000"), then
 *  the cores and threads ("16 cores · 32 threads"). Only what the listing says: no score means none is shown, and
 *  '' when it says neither. */
export function cpuTip(t: T, facts: listingRules.FactsInput): string {
  const all = listingRules.listingFacts(facts);
  const score = all.find((f) => f.key === 'score');
  const value = score && typeof score.value === 'string' ? score.value : '';
  const cores = listingRules.coresLine(facts);
  if (value && cores) return fits(t('tip.cpu', { bench: score!.label, score: value, cores }));
  if (value) return fits(t('tip.cpu.score', { bench: score!.label, score: value }));
  return cores ? fits(t('tip.cpu.cores', { cores })) : '';
}

export function deliveryText(t: T, d: Delivery): string {
  switch (d.k) {
    case 'now':
      // The stock rail's delivery: instant, with the promise the footnote explains (core's one wording).
      return listingRules.instantPromise.label;
    case 'hours':
      return t('delivery.hours', { n: d.n });
    case 'days':
      return t('delivery.days', { n: d.n });
    default:
      return t('delivery.unknown');
  }
}

/** A row's price: its cheapest first payment and the term it buys ("$27.99 for 7 days"). It is a one-time payment (setup
 *  included, renewals differ), never a rate, and a short term never reads as the toolbar's "from … /month". */
export const priceText = (t: T, term: Pick<Term, 'totalCents' | 'days'> | null): string =>
  (term === null ? t('price.none') : t('price.term', { amount: money(term.totalCents), count: term.days }));

/** In the comparison table, whose price header names the common term (`headerDays`, "From · 30 days"): the quiet words
 *  before the amount when the row's term is another ("7 days ·", MarkCell `lead`); none on the header's term. */
export const priceLead = (t: T, term: Pick<Term, 'days'>, headerDays: number | null): string | undefined =>
  (term.days === headerDays ? undefined : t('price.termLead', { count: term.days }));

/** What the table's price cell shows, as one string: the amount alone on the header's term, else "7 days · $12.90".
 *  The column is measured by it (the term is drawn smaller, so measuring it in the amount's type leaves it room); a
 *  screen reader hears priceText instead. */
export const priceShown = (t: T, term: Pick<Term, 'totalCents' | 'days'>, headerDays: number | null): string => {
  const lead = priceLead(t, term, headerDays);
  return lead === undefined ? money(term.totalCents) : `${lead} ${money(term.totalCents)}`;
};

/** "in 3 days", "2 days late", "any moment": the promised date in relative words (the absolute date goes in a tooltip). */
export function readyText(t: T, readyBy: number | null, now: number): { text: string; late: boolean } {
  if (readyBy === null) return { text: t('res.dash'), late: false };
  const diff = readyBy - now;
  const late = diff < 0;
  const hours = Math.round(Math.abs(diff) / 3600000);
  if (hours < 1) return { text: late ? t('res.late.hours', { count: 1 }) : t('res.soon'), late };
  if (hours < 48) return { text: late ? t('res.late.hours', { count: hours }) : t('res.in.hours', { count: hours }), late };
  const days = Math.round(hours / 24);
  return { text: late ? t('res.late.days', { count: days }) : t('res.in.days', { count: days }), late };
}
