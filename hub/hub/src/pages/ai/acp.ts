// GET /acp/agents and GET /acp/default, parsed at the boundary: the ONE parser of each wire shape, shared by Settings
// (claudeOf, agyOf, the setup watch, the enable read-back) and New chat. An answer that is not the shape is unknown
// (null), never "not set up" and never Hoody's own agent. Both delegated agents are kept: Claude Code (`claude`) and
// Antigravity (`antigravity`, with its own top-level `antigravity` member: models, efforts, tier, quota, importable).
import { agent } from '@core';

/** Antigravity's agent name in GET /acp/agents, PUT /acp/default and a chat's `delegated_agent`. */
export const AGY = agent.AGY;

/** Claude Code's row of GET /acp/agents, parsed: every field claudeOf reads, typed as the agent's status row.
 *  Fields the agent sends `omitempty` are false or '' when absent. */
export interface AcpClaude {
  readonly installed: boolean;
  readonly enabled: boolean;
  readonly startable: boolean;
  readonly loggedIn: 'unknown' | 'logged_in' | 'logged_out' | 'error';
  readonly installState: '' | 'ok' | 'missing_binary' | 'missing_launcher' | 'unsupported_version' | 'probe_failure';
  readonly missingLauncher: boolean;
  readonly loginVerified: boolean;
  readonly setupUser: string;
  readonly installHint: string;
  readonly loginHint: string;
}
/** A delegated agent's row of GET /acp/agents: the same status row for every agent. */
export type AcpRow = AcpClaude;

/** Antigravity's own member of the answer, as core reads it (core/agent/antigravity.ts: the one parser, the Bots page's too). */
export type AgyModel = agent.AgyModel;
export type AgyQuota = agent.AgyQuota;
export type AgyInfo = agent.AgyInfo;
export type AgyEffort = agent.AgyEffort;
export const AGY_EFFORTS = agent.AGY_EFFORTS;

/** Antigravity as the answer says it: a row that is not its shape (`unreadable`: unknown, never "not set up"), or its row
 *  with the top-level member (`info` null when that member is missing or not its shape). */
export type AcpAgy = { readonly kind: 'unreadable' } | { readonly kind: 'row'; readonly row: AcpRow; readonly info: AgyInfo | null };

/** The parsed answer: Claude Code's row, or null when the agent lists no Claude Code; and Antigravity's, absent (the key
 *  left out) when the agent lists no Antigravity. */
export interface AcpAgents {
  readonly claude: AcpClaude | null;
  readonly antigravity?: AcpAgy;
}

const LOGGED_IN: readonly AcpClaude['loggedIn'][] = ['unknown', 'logged_in', 'logged_out', 'error'];
const INSTALL_STATES: readonly AcpClaude['installState'][] = ['', 'ok', 'missing_binary', 'missing_launcher', 'unsupported_version', 'probe_failure'];

/** One status row, every field the classifiers read, typed; null when it is not the shape or contradicts itself (a missing
 *  launcher on an installed agent; a verified sign-in that is not signed in). Fields sent `omitempty` read false or ''. */
function rowOf(r: Record<string, unknown>): AcpRow | null {
  const bool = (k: string, omitempty: boolean): boolean | null => (r[k] === undefined && omitempty ? false : typeof r[k] === 'boolean' ? (r[k] as boolean) : null);
  const text = (k: string): string | null => (r[k] === undefined ? '' : typeof r[k] === 'string' ? (r[k] as string) : null);
  const installed = bool('installed', false);
  const startable = bool('startable', false);
  const enabled = bool('enabled', true);
  const missingLauncher = bool('missing_launcher', true);
  const loginVerified = bool('login_verified', true);
  const loggedIn = LOGGED_IN.find((v) => v === r.logged_in);
  const installState = INSTALL_STATES.find((v) => v === text('install_state'));
  const setupUser = text('setup_user');
  const installHint = text('install_hint');
  const loginHint = text('login_hint');
  if (installed === null || startable === null || enabled === null || missingLauncher === null || loginVerified === null) return null;
  if (loggedIn === undefined || installState === undefined || setupUser === null || installHint === null || loginHint === null) return null;
  if ((missingLauncher && installed) || (loginVerified && loggedIn !== 'logged_in')) return null;
  return { installed, enabled, startable, loggedIn, installState, missingLauncher, loginVerified, setupUser, installHint, loginHint };
}

/** The ONE parser of GET /acp/agents ({status: 'ok', report:{agents:[…]}}): the success envelope (status 'ok'), exactly
 *  `report.agents`, every row named, at most one Claude Code row, and every field of it claudeOf reads, typed. null
 *  (unknown, never "not set up") for anything else: another or no status (an error envelope's list proves nothing, not
 *  even an empty one), no list, a second list (`items`) beside it, a wrong type or value, or a row that contradicts itself
 *  (a missing launcher on an installed agent; a verified sign-in that is not signed in). Antigravity's row is read by the
 *  same rule, but on its own: a second or unreadable Antigravity row makes only Antigravity unknown, so Claude Code's
 *  reading never depends on it. */
export function parseAcpAgents(body: unknown): AcpAgents | null {
  // The envelope and the named rows are core's one reading (agent.acpRows), the model choosers' too.
  const agents = agent.acpRows(body);
  if (!agents) return null;
  const c = agents.filter((r) => r.name === 'claude');
  if (c.length > 1) return null;
  const g = agents.filter((r) => r.name === AGY);
  const grow = g.length === 1 ? rowOf(g[0]!) : null;
  const agy: { antigravity?: AcpAgy } = g.length === 0 ? {} : { antigravity: grow ? { kind: 'row', row: grow, info: agyInfoOf((body as Record<string, unknown>)[AGY]) } : { kind: 'unreadable' } };
  const r = c[0];
  if (!r) return { claude: null, ...agy };
  const claude = rowOf(r);
  return claude ? { claude, ...agy } : null;
}

/** The top-level `antigravity` member, parsed (core's one reading). */
export const agyInfoOf = agent.agyInfoOf;

/** The only body claudeOf is handed: rebuilt from the parsed value field by field (never the raw answer), so the
 *  classifier cannot read a row or field the parser did not. Its envelope is the success one the parser checked. */
export function acpWire(p: AcpAgents): { status: 'ok'; report: { agents: Record<string, unknown>[] } } {
  const c = p.claude;
  if (!c) return { status: 'ok', report: { agents: [] } };
  const row: Record<string, unknown> = { name: 'claude', installed: c.installed, enabled: c.enabled, startable: c.startable, logged_in: c.loggedIn, missing_launcher: c.missingLauncher, login_verified: c.loginVerified };
  if (c.installState !== '') row.install_state = c.installState;
  if (c.setupUser !== '') row.setup_user = c.setupUser;
  if (c.installHint !== '') row.install_hint = c.installHint;
  if (c.loginHint !== '') row.login_hint = c.loginHint;
  return { status: 'ok', report: { agents: [row] } };
}

/** GET /acp/default's {delegated_agent}, decoded by core's one decoder (core/agent/claude.ts delegatedOf, which the dock reads too). */
export const delegatedOf = agent.delegatedOf;
