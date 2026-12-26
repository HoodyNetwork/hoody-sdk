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
  const add = (id: unknown, name: unknown) => {
    if (typeof id !== 'string' || !ID_RE.test(id) || seen.has(id.toLowerCase()) || out.models.length >= MAX_MODELS) return;
    seen.add(id.toLowerCase());
    out.models.push({ id, label: label(name) || id });
  };
  for (const m of Array.isArray(raw.models) ? raw.models : []) {
    if (typeof m === 'string') add(m, m);
    else if (obj(m)) add(m.id, m.label ?? m.display_name);
  }
  for (const a of Array.isArray(raw.aliases) ? raw.aliases : []) add(a, a);
  // Only levels the session's effort route takes, in its order.
  const said = new Set((Array.isArray(raw.efforts) ? raw.efforts : []).filter((e): e is string => typeof e === 'string'));
  out.efforts = EFFORTS.filter((e: Effort) => said.has(e));
  return out;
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
  return { state, ...(row.logged_in === 'logged_in' ? { login: 'in' as const } : row.logged_in === 'logged_out' ? { login: 'out' as const } : {}), ...set };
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
