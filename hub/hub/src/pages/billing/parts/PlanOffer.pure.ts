// What a shared plan's offer says, worked out once for the web card (PlanOffer.tsx) and the terminal's lines
// (PlanOffer.term.tsx): every figure, limit and name comes from the plan the API sent, so the two never differ.
import { unisolateShown, type IconName, type PlanCardProps } from '@kit';
import { hubLocale } from '@kit/pure';
import type { ReactNode } from 'react';
import type { PlanCard } from '../logic';
import type { MailPlanLimits } from '../mail-plans';
import { aiMultiple } from '../plans-compare-logic';
import type { PlanRegion } from '../plans-regions';
import { localCountryName } from '../servers/parts/words';
import { say, type T } from './Bits.pure';

/** The email a purchase includes: its limits, undefined while they are read or when the read failed (said as a dash). */
export interface IncludedEmail {
  limits: MailPlanLimits | undefined;
}

export interface PlanOfferProps {
  t: T;
  plan: PlanCard;
  purpose: string;
  pick?: string;
  reason?: string;
  owned: string | null;
  warning?: string;
  price: NonNullable<PlanCardProps['price']>;
  action?: ReactNode;
  actionNote?: string;
  layers: number;
  /** The locations with room for this plan now (buying only); null hides the row. */
  places?: readonly PlanRegion[] | null;
  /** The email the plan includes, said just before its Free AI line. */
  email?: IncludedEmail;
}

/** One figure of the hardware strip: the number, its unit, its label, and "up to" before the network's. */
export interface OfferFigure {
  id: 'cores' | 'ram' | 'disk' | 'net';
  label: string;
  prefix: string;
  figure: string;
  unit: string;
}

/** One of the plan's own limits as a line: Bot URLs, custom URLs, snapshots. */
export interface OfferLimit {
  id: 'boturls' | 'aliases' | 'snapshots';
  icon: IconName;
  text: string;
}

export interface OfferFacts {
  title: string;
  /** The recommendation or the kind of server, with what the account owns of it. */
  eyebrow: string;
  figures: OfferFigure[];
  /** "Up to 12 computers"; null when the API left the number out. */
  computers: string | null;
  /** "Included Hoody AI"; null for a plan with no AI allowance named. */
  ai: string | null;
  limits: OfferLimit[];
}

const FIGURES = [
  ['cores', 'spec.cores'],
  ['ram', 'spec.ram'],
  ['disk', 'spec.disk'],
  ['net', 'spec.net'],
] as const;

const LIMITS = [
  { id: 'boturls', icon: 'bot', key: 'story.bots' },
  { id: 'aliases', icon: 'link', key: 'story.urls' },
  { id: 'snapshots', icon: 'camera', key: 'story.snaps' },
] as const;

/** The number a row of the plan carries; null when the API left it out, or for 0. */
function countOf(plan: PlanCard, id: string): number | null {
  const r = plan.rows.find((v) => v.id === id);
  const n = r && typeof r.value === 'string' ? Number(r.value.replace(/[^0-9.]/g, '')) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function offerFacts(t: T, plan: PlanCard, { pick, owned }: Pick<PlanOfferProps, 'pick' | 'owned'>): OfferFacts {
  const lead = pick ?? (plan.label || t('story.shared'));
  return {
    title: plan.title || t('buy.kicker'),
    eyebrow: owned ? t('story.eyebrowOwned', { lead, owned }) : lead,
    // The hardware: a value the API left out is left out. The network is "up to": shared plans never guarantee it.
    figures: FIGURES.flatMap(([id, label]) => {
      const r = plan.rows.find((v) => v.id === id);
      if (!r) return [];
      // Number and unit are drawn apart, so the marks that hold them in order inside a right-to-left sentence go first. The
      // kit takes them only from the units it knows, and "Mbit/s" is none of them.
      const text = unisolateShown(typeof r.value === 'string' ? r.value : say(t, r.value)).replace(/^\u2066(.*)\u2069$/, '$1');
      const m = /^([\d.,]+)\s*(.*)$/.exec(text);
      return [{ id, label: t(label), prefix: id === 'net' ? t('spec.upToPrefix') : '', figure: m ? m[1]! : text, unit: m ? m[2]! : '' }];
    }),
    computers: plan.computers !== null ? t('story.capacity', { count: plan.computers }) : null,
    ai: aiMultiple(plan.tier, plan.mult) !== null ? t('ai.included') : null,
    // The plan's own limits as plain lines: Bot links, custom URLs (sites and domains), snapshots.
    limits: LIMITS.flatMap(({ id, icon, key }) => {
      const n = countOf(plan, id);
      return n === null ? [] : [{ id, icon, text: t(key, { count: n }) }];
    }),
  };
}

/** The figures as words, one per figure: "3 vCPU", "6 GB memory", "75 GB disk", "Network up to 50 Mbit/s". */
export function figureWords(t: T, figures: readonly OfferFigure[]): string[] {
  return figures.map((f) => {
    const value = [f.prefix, f.figure, f.unit].filter(Boolean).join(' ');
    if (f.id === 'cores') return `${value} ${f.label}`;
    if (f.id === 'ram') return t('story.ram', { value });
    if (f.id === 'disk') return t('story.disk', { value });
    return `${f.label} ${value}`;
  });
}

export interface OfferPlaces {
  /** One entry per country, in the list's order: its code and the names of its places. */
  countries: { code: string; names: string }[];
  /** "Available in …", every place by name. */
  label: string;
  /** "Available in …", each country once, in the Hub's language: a place without one by its own name. */
  inCountries: string;
  /** "3 locations". */
  count: string;
}

/** Names as the Hub's language lists them ("Germany, Finland", "ドイツ、フィンランド"). */
const listed = (names: readonly string[]): string => new Intl.ListFormat(hubLocale(), { style: 'narrow', type: 'conjunction' }).format(names);

/** Where a plan can run, by country. */
export function offerPlaces(t: T, places: readonly PlanRegion[]): OfferPlaces {
  const byCountry = new Map<string, string[]>();
  for (const p of places) byCountry.set(p.country, [...(byCountry.get(p.country) ?? []), p.name]);
  return {
    countries: [...byCountry].map(([code, names]) => ({ code, names: names.join(', ') })),
    label: t('story.placesIn', { list: places.map((p) => p.name).join(', ') }),
    inCountries: t('story.placesIn', { list: listed([...new Set(places.map((p) => (p.country ? localCountryName(p.country) : p.name)))]) }),
    count: t('story.places', { count: places.length }),
  };
}

/** The places every offer has alike, for a line that says them once; null when they differ, or one has none or is not
 *  read. */
export function sharedPlaces(all: readonly (readonly PlanRegion[] | null | undefined)[]): readonly PlanRegion[] | null {
  const ids = (places: readonly PlanRegion[]): string => JSON.stringify(places.map((p) => p.id).sort());
  const first = all[0];
  return first?.length && all.every((p) => !!p && ids(p) === ids(first)) ? first : null;
}

/** The widest the terminal draws an offer, in cells: on a wider screen a plan's price and button still stand near its
 *  name, and every offer (Bare metal too) ends at the same edge. */
export const OFFER_CELLS = 100;

/** The billing note two or more offers all say alike ("Paid monthly from your wallet", "Changes node-42 in place"), for a
 *  place that says it once under them; null when they differ or one has none. A note with an amount in it is never
 *  shared: it is its own plan's, also when two plans happen to cost the same. Nor is one that is not plain text. */
export function sharedNote(notes: readonly ReactNode[]): string | null {
  const first = notes[0];
  return typeof first === 'string' && first !== '' && notes.length > 1 && !first.includes('$') && notes.every((n) => n === first) ? first : null;
}
