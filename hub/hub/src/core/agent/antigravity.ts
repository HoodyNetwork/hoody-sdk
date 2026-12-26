// Antigravity on a computer, read from GET /acp/agents: the answer's top-level `antigravity` member (its models, efforts,
// plan tier, quota and whether an existing sign-in can be copied in). The one parser of that member: the AI page
// (pages/ai/acp.ts) and the Bots page read it here. Its status row (`report.agents` name `antigravity`) is the same row shape
// as Claude Code's and is read by each page's row reader. Nothing here lists Antigravity models: they come from the agent.

import { acpRows } from './claude';

/** Antigravity's agent name in GET /acp/agents, PUT /acp/default and a chat's or a Bot's `delegated_agent`. */
export const AGY = 'antigravity';

/** One model Antigravity offers on the computer (its own catalogue, read from the CLI). */
export interface AgyModel {
  readonly id: string;
  readonly label: string;
}
/** One quota line of Antigravity's plan: what is left of a pool in a window, and when it resets. */
export interface AgyQuota {
  readonly pool: string;
  readonly window: 'weekly' | 'five_hour';
  readonly remainingPct: number;
  /** When the window resets, as epoch milliseconds. */
  readonly resetsAt: number;
}
/** The answer's top-level `antigravity` member: what the computer's agent knows of Antigravity beyond its status row.
 *  `models` and `quota` are null while the agent has not read them yet (never "none"). */
export interface AgyInfo {
  readonly models: readonly AgyModel[] | null;
  readonly efforts: readonly AgyEffort[];
  readonly tier: string | null;
  readonly quota: readonly AgyQuota[] | null;
  /** An Antigravity sign-in already on the computer can be copied in (the Antigravity CLI's login with --import). */
  readonly importable: boolean;
}
/** Antigravity's efforts, in the order its sessions take them. */
export const AGY_EFFORTS = ['low', 'medium', 'high', 'xhigh'] as const;
export type AgyEffort = (typeof AGY_EFFORTS)[number];

/** A model id as Antigravity's catalogue names it (the agent's own grammar for a bare id). */
const AGY_ID = /^[a-z0-9][a-z0-9._-]{0,127}$/;
/** The gateway publishes up to 200 models; the Hub keeps as many. */
const MAX_AGY_MODELS = 200;
const MAX_QUOTA = 16;
/** A label as shown: control and direction characters removed, whitespace folded, at most `max` characters. */
function label(v: unknown, max = 80): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The top-level `antigravity` member, parsed: null when it is missing or not its shape (every field typed: `models` and
 *  `quota` a list or null, `efforts` a list, `tier` a string or null, `importable` a boolean). A model with an id outside
 *  the agent's grammar, a repeated id, an effort Antigravity does not take, or a quota line with an unknown window, a
 *  share outside 0-100 or a reset that is not a time is dropped, never guessed. */
export function agyInfoOf(raw: unknown): AgyInfo | null {
  if (!isObj(raw)) return null;
  if (typeof raw.importable !== 'boolean' || !Array.isArray(raw.efforts)) return null;
  if (raw.models !== null && !Array.isArray(raw.models)) return null;
  if (raw.quota !== null && !Array.isArray(raw.quota)) return null;
  if (raw.tier !== null && typeof raw.tier !== 'string') return null;
  let models: AgyModel[] | null = null;
  if (Array.isArray(raw.models)) {
    models = [];
    const seen = new Set<string>();
    for (const m of raw.models as unknown[]) {
      if (!isObj(m) || typeof m.id !== 'string' || !AGY_ID.test(m.id) || seen.has(m.id) || models.length >= MAX_AGY_MODELS) continue;
      seen.add(m.id);
      models.push({ id: m.id, label: label(m.display_name) || m.id });
    }
  }
  const said = new Set((raw.efforts as unknown[]).filter((e): e is string => typeof e === 'string'));
  const efforts = AGY_EFFORTS.filter((e) => said.has(e));
  let quota: AgyQuota[] | null = null;
  if (Array.isArray(raw.quota)) {
    quota = [];
    for (const q of raw.quota as unknown[]) {
      if (!isObj(q) || quota.length >= MAX_QUOTA) continue;
      const pool = label(q.pool, 40);
      const window = q.window === 'weekly' || q.window === 'five_hour' ? q.window : null;
      const pct = q.remaining_pct;
      const at = typeof q.resets_at === 'string' ? Date.parse(q.resets_at) : NaN;
      if (!pool || !window || typeof pct !== 'number' || !Number.isInteger(pct) || pct < 0 || pct > 100 || !Number.isFinite(at)) continue;
      quota.push({ pool, window, remainingPct: pct, resetsAt: at });
    }
  }
  const tier = typeof raw.tier === 'string' ? label(raw.tier, 40) || null : null;
  return { models, efforts, tier, quota, importable: raw.importable };
}

/** Antigravity on a computer as a model chooser reads it (the Bots page's Runs on and Helpers): whether it can run there, by
 *  Claude Code's rule (claudeSetOf: on and startable is ready; listed but off or not set up is setup; not installed and not
 *  ready is absent), and the models and efforts the agent lists for it. */
export interface AgySet {
  state: 'ready' | 'setup' | 'unknown' | 'absent';
  /** null while the agent has not read Antigravity's catalogue (never "none"). */
  models: readonly AgyModel[] | null;
  efforts: readonly AgyEffort[];
}

/** A GET /acp/agents answer read for Antigravity (see AgySet). An answer that is not the agent's success shape (acpRows) is
 *  unknown, never "not installed". */
export function agyHereOf(raw: unknown): AgySet {
  const rows = acpRows(raw);
  if (!rows) return { state: 'unknown', models: null, efforts: [] };
  const found = rows.filter((r) => r.name === AGY);
  if (found.length === 0) return { state: 'absent', models: null, efforts: [] };
  const row = found[0]!;
  if (found.length > 1 || typeof row.installed !== 'boolean') return { state: 'unknown', models: null, efforts: [] };
  const info = agyInfoOf(isObj(raw) ? raw[AGY] : undefined);
  const set = { models: info?.models ?? null, efforts: info?.efforts ?? [] };
  const state = row.enabled === true && row.startable === true ? 'ready' : row.installed === false ? 'absent' : 'setup';
  return { state, ...set };
}

/** Google's plan beside Claude's in one model list: agyHereOf with the sign-in the row says. A signed-out one is never
 *  `ready` (a launch may be tried, and it fails), as claudeSetOf. */
export interface GoogleSet {
  state: AgySet['state'];
  login?: 'in' | 'out';
  /** Empty while the agent has not read them: the plan is one row under its plain name then. */
  models: Array<{ id: string; label: string }>;
  /** The thinking levels its models take, where the agent names any. */
  efforts?: readonly AgyEffort[];
  /** With `absent`: the agent knows the plan and its program is not on the computer yet (else the agent itself is too old for it). */
  missing?: true;
}
export function googleSetOf(raw: unknown): GoogleSet {
  const here = agyHereOf(raw);
  const row = acpRows(raw)?.find((r) => r.name === AGY);
  if (here.state === 'absent' && row) return { state: 'absent', models: [], missing: true };
  const said = row?.logged_in;
  const login = said === 'logged_in' ? 'in' : said === 'logged_out' ? 'out' : null;
  return {
    state: here.state === 'ready' && login === 'out' ? 'setup' : here.state,
    ...(login ? { login } : {}),
    models: (here.models ?? []).map((m) => ({ id: m.id, label: m.label })),
    ...(here.efforts.length > 0 ? { efforts: here.efforts } : {}),
  };
}
