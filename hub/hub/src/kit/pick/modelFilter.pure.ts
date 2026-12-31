// What the full model list can be narrowed to: what a model can do, whether it answers now, how much it reads at once, its price, whose it is.
//   - What a computer didn't say of a model is unknown: such a model fits no filter that asks for it.
//   - A choice that no model of the list has is not offered.
import type { ModelAbility } from '../pickers/modelPickLogic';

/** A list up to this long is read faster than a filter is set. */
export const FILTER_FROM = 12;
const ABILITIES = ['thinking', 'images', 'tools'] as const satisfies readonly ModelAbility[];
export const WINDOWS = [128_000, 200_000, 1_000_000] as const;
export const PRICES = ['free', 'lt1', '1to5', 'gt5'] as const;
export type PriceBand = (typeof PRICES)[number];

export interface ModelFilter {
  ready?: 'ready' | 'setup' | undefined;
  can: readonly ModelAbility[];
  /** At least this many tokens. */
  window?: (typeof WINDOWS)[number] | undefined;
  price?: PriceBand | undefined;
  /** Any of these providers; none: all. */
  from: readonly string[];
}
export const NO_FILTER: ModelFilter = { can: [], from: [] };

/** A model as the filters see it. */
export interface Filtered {
  /** Undefined: neither (its limit is used up, or nobody checked it). */
  ready: 'ready' | 'setup' | undefined;
  can: readonly ModelAbility[];
  window?: number | null | undefined;
  priceIn?: number | null | undefined;
  from: { id: string; name: string };
}

export const filterCount = (f: ModelFilter): number => (f.ready ? 1 : 0) + f.can.length + (f.window ? 1 : 0) + (f.price ? 1 : 0) + f.from.length;

/** By the list price of what is read. */
export const priceBandOf = (price: number | null | undefined): PriceBand | undefined =>
  (price === null || price === undefined ? undefined : price === 0 ? 'free' : price < 1 ? 'lt1' : price <= 5 ? '1to5' : 'gt5');

export const fits = (m: Filtered, f: ModelFilter): boolean =>
  (!f.ready || m.ready === f.ready)
  && f.can.every((a) => m.can.includes(a))
  && (!f.window || (m.window ?? 0) >= f.window)
  && (!f.price || priceBandOf(m.priceIn) === f.price)
  && (f.from.length === 0 || f.from.includes(m.from.id));

export interface FilterOffer {
  ready: ReadonlyArray<'ready' | 'setup'>;
  can: readonly ModelAbility[];
  windows: ReadonlyArray<(typeof WINDOWS)[number]>;
  prices: readonly PriceBand[];
  from: ReadonlyArray<{ id: string; name: string }>;
}

/** The choices that lead somewhere, the providers in the order of the list. One that is on stays, so that it can be taken off. */
export function offerOf(models: readonly Filtered[], on: ModelFilter = NO_FILTER): FilterOffer {
  // Some places know no provider's name: then its id says whose a model is, and one with neither is not offered.
  const from = new Map<string, string>();
  for (const m of models) if (!from.get(m.from.id) && (m.from.name || m.from.id)) from.set(m.from.id, m.from.name);
  for (const id of on.from) if (!from.has(id)) from.set(id, '');
  const has = (f: Partial<ModelFilter>) => models.some((m) => fits(m, { ...NO_FILTER, ...f }));
  return {
    ready: (['ready', 'setup'] as const).filter((ready) => on.ready === ready || has({ ready })),
    can: ABILITIES.filter((a) => on.can.includes(a) || has({ can: [a] })),
    windows: WINDOWS.filter((window) => on.window === window || has({ window })),
    prices: PRICES.filter((price) => on.price === price || has({ price })),
    from: from.size > 1 || on.from.length ? [...from].map(([id, name]) => ({ id, name: name || id })) : [],
  };
}

/** On, or off again where it was on. */
export const toggled = <T>(list: readonly T[], one: T): T[] => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);
