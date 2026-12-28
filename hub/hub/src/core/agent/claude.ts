// Claude Code on a computer, read from GET /acp/agents: whether it can run (the claude row of `report.agents`), and
// the models and efforts the agent accepts for it (the answer's `claude_code`, the set its model routes validate
// with). Nothing here lists Claude models. An agent without the field offers Claude's default only, with no effort.
import { obj, rows } from '../providers/catalogue';
import type { Obj, Settled } from '../providers/types';
import { CLAUDE, EFFORTS, type ClaudeSet, type Effort } from './types';

// A model id as the agent's Claude Code routes take it (claude-opus-5-5, sonnet, claude-sonnet-4-5[1m]).
const ID_RE = /^[a-z0-9][a-z0-9._[\]-]{0,99}$/i;
const MAX_MODELS = 64;

/** A label as shown: control characters removed, whitespace folded, at most 80 characters; '' when nothing is left. */
function label(s: unknown): string {
  if (typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function setOf(raw: unknown): Pick<ClaudeSet, 'models' | 'efforts'> {
  const out: Pick<ClaudeSet, 'models' | 'efforts'> = { models: [], efforts: [] };
  if (!obj(raw)) return out;
  const seen = new Set<string>();
  const add = (id: unknown, name: unknown, efforts?: unknown) => {
    if (typeof id !== 'string' || !ID_RE.test(id) || seen.has(id.toLowerCase()) || out.models.length >= MAX_MODELS) return;
    seen.add(id.toLowerCase());
    out.models.push({ id, label: label(name) || id, ...(Array.isArray(efforts) ? { efforts: levelsIn(efforts) } : {}) });
  };
  for (const m of Array.isArray(raw.models) ? raw.models : []) {
    if (typeof m === 'string') add(m, m);
    else if (obj(m)) add(m.id, m.label ?? m.display_name, m.efforts);
  }
  // An alias ("opus") stands in `aliases` as a plain word; its levels, where the agent says them, in `alias_models`.
  const aliasLevels = new Map((Array.isArray(raw.alias_models) ? raw.alias_models : []).filter(obj).map((a) => [a.id, a.efforts] as const));
  for (const a of Array.isArray(raw.aliases) ? raw.aliases : []) add(a, a, aliasLevels.get(a));
  out.efforts = levelsIn(raw.efforts);
  return out;
}

/** The levels a list from the agent names: only those the session's effort route takes, in its order. */
export function levelsIn(raw: unknown): Effort[] {
  const said = Array.isArray(raw) ? (raw as readonly unknown[]) : [];
  return EFFORTS.filter((e: Effort) => said.includes(e));
}

/** What claudeLevels reads of a ClaudeSet. */
export interface ClaudeLevels {
  readonly models: readonly { readonly id: string; readonly efforts?: readonly Effort[] }[];
  readonly efforts: readonly Effort[];
}

/** The levels one of Claude's models takes ('' = Claude's default): its own where the agent says them ([] = none), else the plan's list. */
export function claudeLevels(set: ClaudeLevels | null | undefined, model: string): Effort[] {
  const id = model.toLowerCase();
  return [...((id === '' ? undefined : set?.models.find((m) => m.id.toLowerCase() === id)?.efforts) ?? set?.efforts ?? [])];
}

const LEVEL_FIELDS: readonly unknown[] = ['effort', 'worker_thinking', 'worker_delegated_effort'];
/**
 * The agent's refusal of a thinking level the model does not have: the levels it takes ([] = none), null where the answer names none of
 * them; undefined for any other answer. A chat answers 400 `unsupported_setting` and Claude's stored model `bad_request`, both with the
 * levels; a Bot answers `bad_request` with the field alone.
 */
export function refusedLevel(code: string | undefined, details: { readonly field?: unknown; readonly efforts?: unknown } | null | undefined): readonly Effort[] | null | undefined {
  if (code !== 'unsupported_setting' && code !== 'bad_request') return undefined;
  if (Array.isArray(details?.efforts)) return levelsIn(details.efforts);
  return LEVEL_FIELDS.includes(details?.field) ? null : undefined;
}

/** The settled GET /acp/agents read as a ClaudeSet. A failed read is 'unknown' with Claude's default only, unless the agent says it has no Claude Code (`noClaudeCode`). */
const isRow = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * GET /acp/agents' envelope, read once for every reader (the AI page's parser pages/ai/acp.ts, the model choosers' Claude
 * plan offer kit/pickers/claudePlan.ts): the success envelope (status 'ok'), exactly `report.agents` (no second list
 * `items` beside it), every row an object with a name. null for anything else: unreadable, which is never "no Claude Code".
 */
export function acpRows(body: unknown): Record<string, unknown>[] | null {
  if (!isRow(body) || body.status !== 'ok' || !isRow(body.report) || 'items' in body.report || !Array.isArray(body.report.agents)) return null;
  const rows: unknown[] = body.report.agents;
  return rows.every((r) => isRow(r) && typeof r.name === 'string' && r.name !== '') ? (rows as Record<string, unknown>[]) : null;
}

/** A failed GET /acp/agents by which the agent itself says it has no Claude Code: 404 with its own code `unknown_agent`
 *  (any letter case). Another 404 (a realm the agent's login does not serve, a missing route) is a failed read. */
export function noClaudeCode(err: { status: number; code: string }): boolean {
  return err.status === 404 && err.code.toLowerCase() === 'unknown_agent';
}

/** The first Claude Code a Bot can run on: the agent stops it at the Bot's step limit and compacts for it only from here on (the
 *  agent's own floor). Below it every turn of a Bot is refused before it starts; an ordinary chat runs. */
export const BOT_CLAUDE = [2, 1, 306] as const;

/** The version a claude row names ("2.1.220"), or null when it names none that can be read: that is never "too old". */
export function claudeVersionOf(v: unknown): string | null {
  const m = typeof v === 'string' ? /^v?(\d{1,6}\.\d{1,6}\.\d{1,6})(?![\d.])/.exec(v.trim()) : null;
  return m ? m[1]! : null;
}

/** Whether a Bot cannot run on this version (claudeVersionOf's). */
export function tooOldForBot(version: string | null): boolean {
  if (version === null) return false;
  const v = version.split('.').map(Number);
  const i = BOT_CLAUDE.findIndex((n, at) => v[at] !== n);
  return i >= 0 && v[i]! < BOT_CLAUDE[i]!;
}

/** Codes of a turn that was refused, before anything of it ran, because Claude Code there is too old for it (a Bot's, or a chat's whose
 *  agent has a step limit): an update cures it. The first is a newer agent's one word for it (also its answer when a Bot is made on such
 *  a one, or moved to it); the others are older agents'. */
const CLAUDE_OLD: ReadonlySet<string> = new Set(['delegated_version_unsupported', 'step_limit_unavailable', 'owned_compaction_unavailable', 'prompt_replace_unavailable']);
export const claudeTooOld = (code: string | undefined): boolean => code !== undefined && CLAUDE_OLD.has(code);

/** The set as a Bot can use it: on a Claude Code too old for one the plan is not ready, like one that is only not switched on. */
export const claudeForBot = (set: ClaudeSet): ClaudeSet => (set.old && set.state === 'ready' ? { ...set, state: 'setup' } : set);

/** Reads the Claude setup state from the agent response. `ready` means it can answer: on, startable, and not signed out (a
 *  signed-out row can still read startable: a launch may be tried, and it fails). A row the agent lists and calls not
 *  installed is `setup`: choosing Claude installs it. */
export function claudeSetOf(r: Settled<unknown> | null): ClaudeSet {
  if (!r || !r.ok) {
    // Only the agent's own word that it has no Claude Code; another 404 (a realm its login does not serve, a missing route) is unknown.
    if (r && !r.ok && noClaudeCode(r.err)) return { state: 'absent', models: [], efforts: [] };
    return { state: 'unknown', models: [], efforts: [] };
  }
  const report = obj(r.body) ? r.body.report : null;
  const row = rows<Obj>(report, 'agents').find((a) => obj(a) && a.name === 'claude');
  if (!row) return { state: 'absent', models: [], efforts: [] };
  const set = setOf(obj(r.body) ? r.body.claude_code : null);
  const state = row.enabled === true && row.startable === true && row.logged_in !== 'logged_out' ? 'ready' : typeof row.enabled === 'boolean' || typeof row.installed === 'boolean' ? 'setup' : 'unknown';
  const version = row.installed === false ? null : claudeVersionOf(row.version);
  const old = tooOldForBot(version) || row.install_state === 'unsupported_version';
  return {
    state, ...(row.logged_in === 'logged_in' ? { login: 'in' as const } : row.logged_in === 'logged_out' ? { login: 'out' as const } : {}),
    ...(version !== null ? { version } : {}), ...(old ? { old: true as const } : {}), ...set,
  };
}

/** The picker spec of a Claude Code model ('' = Claude's default). */
export function claudeSpec(model: string): string {
  return model ? `${CLAUDE}/${model}` : CLAUDE;
}

/** The Claude Code model a picker spec names: '' for Claude's default, null when the spec is not a Claude Code pick. */
export function claudeModelOf(spec: string): string | null {
  if (spec === CLAUDE) return '';
  if (!spec.startsWith(CLAUDE + '/')) return null;
  const m = spec.slice(CLAUDE.length + 1);
  return ID_RE.test(m) ? m : null;
}

/** GET /acp/default's {delegated_agent}: 'claude' (Claude Code), 'antigravity' (Antigravity), '' (Hoody's own agent is the
 *  default), or null when the answer is not that shape (missing, another type or an unknown value): unreadable, never read as
 *  Hoody's own. The ONE decoder of the field: Settings and New chat (pages/ai/acp.ts) and the dock's create options
 *  (ask/engine.ts dockOpts) read it here. */
export function delegatedOf(body: unknown): 'claude' | 'antigravity' | '' | null {
  if (!obj(body)) return null;
  const v = body.delegated_agent;
  return v === 'claude' || v === 'antigravity' || v === '' ? v : null;
}
