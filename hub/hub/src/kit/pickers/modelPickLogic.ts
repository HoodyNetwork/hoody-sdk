// The one model list's pure rules: a model's row with what the catalogue says of it, and the favourites and recent picks it
// remembers per account. No React and no words.
//
// Truth rule: a field the agent does not send is unknown (null), never a guess. Readiness is the caller's (the evidence's), never
// re-judged here.
import { agent, plan, providers } from '@core';

type Ready = providers.Ready;
type Obj = Record<string, unknown>;

// ── rows ──────────────────────────────────────────────────────────────────────────────────

/** A thinking level in any caller's vocabulary ('' = the default: the caller's inherit label). */
export type ThinkingLevel = '' | 'off' | 'on' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

/** What a form holds: a model and its level. */
export interface PickDraft {
  /** A spec, or '' (the inherit row). */
  spec: string;
  thinking: ThinkingLevel;
}

type PickSource = 'provider' | 'fusion' | 'claude_code' | 'google_plan';

/** One model as the callers already build it (core agent choices, providers.list rows, the kit's ModelChoice). */
export interface PickBase {
  spec: string;
  label: string;
  providerId: string;
  providerLabel: string;
  ready: Ready;
  source: PickSource;
  recommended?: boolean;
}

/** A model's row: the base plus what the catalogue says about it (null = the agent did not say). */
export interface PickRow extends PickBase {
  /** Input context window in tokens. null: unknown (0 or absent on the wire, or a plan's row). */
  window: number | null;
  /** List price in USD per million tokens, in and out. null: unknown (absent on the wire). 0 is free. */
  priceIn: number | null;
  priceOut: number | null;
  /** Calls tools. null: unknown (no `tool_call` on the wire). */
  tools: boolean | null;
  /** Thinks. null: unknown (no `reasoning` on the wire, or a plan's row). */
  reasoning: boolean | null;
  /** Reads images. null: unknown (no `input_modalities` on the wire, or an empty list). */
  images: boolean | null;
}

/** What a model can do beside answering in words. */
export type ModelAbility = 'thinking' | 'images' | 'tools';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Rows from the caller's base rows and the catalogue's raw answer, one per spec (the first wins). The raw model rows keep every field
 *  the agent sends (core's catalogue() keeps the object), so they are read here, defensively. */
export function pickRows(base: readonly PickBase[], cat: providers.Catalogue | null): PickRow[] {
  const out: PickRow[] = [];
  const seen = new Set<string>();
  for (const b of base) {
    if (!b.spec || seen.has(b.spec)) continue;
    seen.add(b.spec);
    const raw = (plan.planModelOf(b.spec) || agent.claudeModelOf(b.spec) !== null ? null : cat?.bySpec[b.spec] ?? null) as Obj | null;
    const win = num(raw?.context_window);
    const pin = num(raw?.cost_in);
    const pout = num(raw?.cost_out);
    out.push({
      ...b,
      window: win !== null && win > 0 ? win : null,
      priceIn: pin !== null && pin >= 0 ? pin : null,
      priceOut: pout !== null && pout >= 0 ? pout : null,
      tools: typeof raw?.tool_call === 'boolean' ? raw.tool_call : null,
      reasoning: typeof raw?.reasoning === 'boolean' ? raw.reasoning : null,
      images: Array.isArray(raw?.input_modalities) && raw.input_modalities.length > 0 ? raw.input_modalities.includes('image') : null,
    });
  }
  return out;
}

// ── remembered per account (core/prefs ACCOUNT_PREF_KEYS) ─────────────────────────────────

const FAV_MAX = 64;
export const RECENT_MAX = 8;

/** One account preference for the list everywhere: favourites and recent picks. */
export interface ModelPrefs {
  /** Starred specs, newest first. */
  fav: string[];
  /** The last picks anywhere in the Hub, newest first. */
  recent: string[];
  /** The model chosen last to work with (lastModel.ts); null or absent: none yet. */
  last?: LastModel | null;
  /** The defaults the person set on Models & keys, one per computer for its chats and one for its Bots, newest first. */
  made?: readonly MadeDefault[];
}

export interface LastModel {
  spec: string;
  /** When, by this browser's clock. */
  at: number;
  /** How hard it thinks; absent: its own setting. */
  level?: agent.Effort;
  /** As the list called it. */
  name?: string;
}
export interface MadeDefault extends LastModel { computer: string; bot: boolean }
const MADE_MAX = 40;

export const NO_MODEL_PREFS: ModelPrefs = Object.freeze({ fav: [], recent: [] }) as unknown as ModelPrefs;

// A spec as remembered: a short single-line string (catalogue specs, fusion/<slug>, claude-code[/<model>]).
const okSpec = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 260 && !/[\u0000-\u001f\u007f]/.test(s);
const specList = (v: unknown, max: number): string[] => {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const s of v) if (okSpec(s) && !out.includes(s) && out.length < max) out.push(s);
  return out;
};

/** Reads a stored value defensively: anything malformed reads as nothing remembered. */
export function parseModelPrefs(raw: unknown): ModelPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return NO_MODEL_PREFS;
  const o = raw as Obj;
  const recent = specList(o.recent, RECENT_MAX);
  // From before the last choice was kept: the newest pick of the list is it, older than anything chosen or set from now on.
  // Only once: a list written since says itself that there is none (null), so a helper's or a reviewer's pick never becomes it.
  const last = lastOf(o.last) ?? (o.last === undefined && recent[0] !== undefined ? { spec: recent[0], at: 0 } : null);
  const made = Array.isArray(o.made) ? o.made.slice(0, MADE_MAX).flatMap((v: unknown): MadeDefault[] => {
    const m = lastOf(v), on = v as Obj;
    return m && okSpec(on.computer) ? [{ ...m, computer: on.computer, bot: on.bot === true }] : [];
  }) : [];
  return { fav: specList(o.fav, FAV_MAX), recent, ...(last || o.last === null ? { last } : {}), ...(made.length > 0 ? { made } : {}) };
}

function lastOf(v: unknown): LastModel | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Obj;
  if (!okSpec(o.spec) || typeof o.at !== 'number' || !Number.isFinite(o.at)) return null;
  const level = agent.EFFORTS.find((e) => e === o.level);
  return { spec: o.spec, at: o.at, ...(level ? { level } : {}), ...(okSpec(o.name) ? { name: o.name } : {}) };
}
export const withLast = (p: ModelPrefs, last: LastModel): ModelPrefs => (okSpec(last.spec) ? { ...p, last } : p);
export const withMadeDefault = (p: ModelPrefs, made: MadeDefault): ModelPrefs =>
  (okSpec(made.spec) ? { ...p, made: [made, ...(p.made ?? []).filter((m) => m.computer !== made.computer || m.bot !== made.bot)].slice(0, MADE_MAX) } : p);

export function isFavourite(p: ModelPrefs, spec: string): boolean {
  return p.fav.includes(spec);
}

/** Stars or unstars a spec (newest first, at most FAV_MAX: the oldest star drops). */
export function toggleFavourite(p: ModelPrefs, spec: string): ModelPrefs {
  if (!okSpec(spec)) return p;
  return p.fav.includes(spec) ? { ...p, fav: p.fav.filter((s) => s !== spec) } : { ...p, fav: [spec, ...p.fav].slice(0, FAV_MAX) };
}

/** A pick anywhere in the Hub: first in the recent list (the inherit row, spec '', is not a model and is skipped). */
export function pickedRecently(p: ModelPrefs, spec: string): ModelPrefs {
  if (!okSpec(spec)) return p;
  if (p.recent[0] === spec) return p;
  return { ...p, last: p.last ?? null, recent: [spec, ...p.recent.filter((s) => s !== spec)].slice(0, RECENT_MAX) };
}
