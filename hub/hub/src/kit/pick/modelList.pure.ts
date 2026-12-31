// The rules of the one model list (ModelPick) that are not drawing: whose a model is, which entries are the same model, what stands in
// the short list, and in what order all of them stand.
//   - Every model stands there once. A family's bare name, without a version, is no model of its own: it always means the newest version, so it is
//     folded into that version's row, which offers it as "Always the newest".
//   - Newest first, by the one ranking the Hub has (core providers rank). Versions are only compared inside one provider.
import { plan, providers } from '@core';
import type { ModelChoice } from '../pickers/modelPickerLogic';

export type ModelMaker = 'claude' | 'openai' | 'google';
/** The four that always stand on top. */
export type MakerTile = 'hoody' | ModelMaker;

const HOODY = 'hoody-ai';

/** Which of the three a model belongs to, if any. */
export function makerOf(m: Pick<ModelChoice, 'providerId' | 'source'>): ModelMaker | undefined {
  const id = m.providerId.toLowerCase();
  if (m.source === 'claude_code' || id === 'claude' || id === 'anthropic') return 'claude';
  if (id === 'openai' || id === 'chatgpt' || id === 'codex') return 'openai';
  return id === 'google' || id === 'gemini' || id === 'antigravity' || id === 'google_plan' ? 'google' : undefined;
}

export const tileOf = (m: Pick<ModelChoice, 'providerId' | 'source'>): MakerTile | undefined => makerOf(m) ?? (m.providerId === HOODY && m.source !== 'fusion' ? 'hoody' : undefined);

const ALIAS = /^[a-z]+$/;
/** A family's bare name among Claude's own ids ("opus"); null for a version, the plan's default, and every other model. */
const aliasOf = (spec: string): string | null => {
  const p = plan.planModelOf(spec);
  return p?.member === 'claude' && ALIAS.test(p.model) ? p.model : null;
};

export interface Folded<T> {
  /** Each model once. */
  models: T[];
  /** The bare name's spec, by the spec of the version it means now. */
  newest: ReadonlyMap<string, string>;
  /** The row that stands for a spec: its own, or the version a bare name means. */
  rowOf: (spec: string) => string;
}

export function foldModels<T extends ModelChoice>(models: readonly T[]): Folded<T> {
  const once = new Map<string, T>();
  for (const m of models) if (!once.has(m.spec)) once.set(m.spec, m);
  const claude = [...once.values()].filter((m) => plan.planModelOf(m.spec)?.member === 'claude').map((m) => ({ id: plan.planModelOf(m.spec)!.model, label: m.label }));
  const newest = new Map<string, string>();
  const stands = new Map<string, string>();
  for (const spec of [...once.keys()]) {
    const p = plan.planModelOf(spec);
    // The plan's own default says nothing where its models are named: the model it starts on stands there.
    if (p?.member !== 'claude' || !(aliasOf(spec) || (p.model === '' && claude.length > 1))) continue;
    const to = plan.planPick(spec, claude.filter((c) => c.id !== ''));
    if (to === spec || !once.has(to)) continue;
    stands.set(spec, to);
    if (aliasOf(spec)) newest.set(to, spec);
    once.delete(spec);
  }
  return { models: [...once.values()], newest, rowOf: (spec) => stands.get(spec) ?? spec };
}

/** What the ranking reads of a model, where the list knows it. */
export interface Ranked extends ModelChoice {
  priceIn?: number | null | undefined;
  priceOut?: number | null | undefined;
  tools?: boolean | null | undefined;
  disabledReason?: string | undefined;
}

const rank = <T extends Ranked>(rows: readonly T[], lead?: number): T[] =>
  ((r) => (lead === undefined ? providers.rankModels(r) : providers.leadModels(r, lead)))(rows.map((row) => ({ spec: row.spec, display_name: row.label, cost_in: row.priceIn ?? null, cost_out: row.priceOut ?? null, ...(row.tools === false ? { tool_call: false } : {}), row }))).map((r) => r.row);

/** Newest first; the recommended one before all others of its provider. */
export const newestFirst = <T extends Ranked>(rows: readonly T[]): T[] => rank(rows).sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended));

const TILE_AT: Readonly<Record<MakerTile, number>> = { hoody: 0, claude: 1, openai: 2, google: 3 };

/** All models in the order of the full list: Hoody, the three, the other connected ones by name, then what isn't connected yet (Grok's
 *  own maker first: many resellers list its models too). */
export function orderAll<T extends Ranked>(models: readonly T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const m of models) {
    const key = tileOf(m) ?? (m.source === 'fusion' ? 'fusion' : m.providerId);
    const g = groups.get(key);
    if (g) g.push(m);
    else groups.set(key, [m]);
  }
  const seat = ([key, rows]: [string, T[]]): number => (key in TILE_AT ? TILE_AT[key as MakerTile] : key === 'fusion' ? 8 : rows.some((m) => m.ready === 'ready') ? 5 : rows.some((m) => m.ready === 'unknown') ? 6 : key === 'xai' ? 7 : 9);
  return [...groups].sort((a, b) => seat(a) - seat(b) || (a[1][0]?.providerLabel ?? '').localeCompare(b[1][0]?.providerLabel ?? '', 'en', { sensitivity: 'base' })).flatMap(([, rows]) => byWay(rows).flatMap(newestFirst));
}

/** A maker's models by the way they come: the person's own plan first, then the key. Their versions are never mixed. */
function byWay<T extends Ranked>(rows: readonly T[]): T[][] {
  const own = rows.filter(ofPlan);
  return own.length === 0 || own.length === rows.length ? [[...rows]] : [own, rows.filter((m) => !ofPlan(m))];
}
const ofPlan = (m: Ranked): boolean => plan.planModelOf(m.spec) !== null;

/** The short list's length without what is chosen and what was used: enough for every provider, never a wall. */
const NEWEST = 8;
const USED = 3;
const STARRED = 4;

/** Google's key lists its small open models beside Gemini: the short list leads with Gemini. */
function gemini<T extends Ranked>(key: string, rows: T[]): T[] {
  const own = key === 'google' ? rows.filter((m) => /gemini/i.test(m.label)) : [];
  return own.length ? own : rows;
}

export interface ShortList { used: string[]; newest: string[] }

/** First the chosen one, the last used ones and the favorites, then the newest of each family of every provider that answers here. */
export function shortList<T extends Ranked>(models: readonly T[], o: { value: string | undefined; recent: readonly string[]; favorites: readonly string[]; answers: (m: T) => boolean }): ShortList {
  const at = new Map(models.map((m) => [m.spec, m]));
  const known = (specs: readonly string[], max: number) => specs.filter((x) => x !== o.value && at.has(x) && o.answers(at.get(x)!)).slice(0, max);
  const used = [...new Set([...(o.value !== undefined && at.has(o.value) ? [o.value] : []), ...known(o.recent, USED), ...known(o.favorites, STARRED)])];
  const makers = new Map<string, T[]>();
  for (const m of models) {
    if (!o.answers(m) || m.source === 'fusion') continue;
    const key = tileOf(m) ?? m.providerId;
    makers.set(key, [...(makers.get(key) ?? []), m]);
  }
  const alone = [...makers.keys()].every((k) => k === 'hoody');
  const lead = (key: string, max: number): T[] => {
    // Nothing but Hoody answers: the newest of each of the three stands there with its way in.
    if (alone && key !== 'hoody') return rank(gemini(key, byWay(models.filter((m) => tileOf(m) === key && !m.disabledReason))[0] ?? []), 1);
    const rows = gemini(key, byWay(makers.get(key) ?? [])[0] ?? []);
    return key === 'hoody' ? newestFirst(rows).slice(0, 1) : rank(rows, max);
  };
  const others = [...makers.keys()].filter((k) => !(k in TILE_AT)).sort();
  const newest = [...lead('hoody', 1), ...lead('claude', 4), ...lead('openai', 2), ...lead('google', 2), ...others.flatMap((k) => lead(k, 1))];
  const first = newest.map((m) => m.spec).filter((x) => !used.includes(x)).slice(0, NEWEST);
  return { used, newest: first };
}

/** "1M", "200K"; '' where it isn't known. */
export const contextOf = (tokens: number | null | undefined): string => (!tokens ? '' : tokens >= 1_000_000 ? `${Math.round(tokens / 100_000) / 10}M` : `${Math.round(tokens / 1000)}K`);
