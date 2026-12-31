// GET /acp/agents and GET /acp/default, parsed at the boundary: the ONE parser of each wire shape, shared by the AI page
// (Settings, New chat), the Bots page and the plan job (job.ts). An answer that is not the shape is unknown (null), never
// "not set up" and never Hoody's own agent. Both delegated agents are kept: Claude Code (`claude`) and Antigravity
// (`antigravity`, with its own top-level `antigravity` member: models, efforts, tier, quota, importable).
import * as agent from '../agent';
import type { Settled } from '../providers/types';

/** Antigravity's agent name in GET /acp/agents, PUT /acp/default and a chat's `delegated_agent`. */
export const AGY = agent.AGY;

/** A plan the Hub signs in to on a computer: Claude's (through Claude Code) or Google's (through Antigravity). */
export type PlanMember = 'claude' | 'antigravity';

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
  /** The program's version as the agent read it; '' when it names none. */
  readonly version: string;
  /** What does not run on that version (`min_version_for`: "bots", "step_limit"), as a newer agent names it; everything else runs. */
  readonly tooOldFor: readonly string[];
  /** Where the program in use is; '' when the agent names no place. */
  readonly path: string;
}
/** A delegated agent's row of GET /acp/agents: the same status row for every agent. */
export type AcpRow = AcpClaude;

/** Antigravity as the answer says it: a row that is not its shape (`unreadable`: unknown, never "not set up"), or its row
 *  with the top-level member (`info` null when that member is missing or not its shape). */
export type AcpAgy = { readonly kind: 'unreadable' } | { readonly kind: 'row'; readonly row: AcpRow; readonly info: agent.AgyInfo | null };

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
  // Only told, never needed: one that is no text is as good as none.
  const version = typeof r.version === 'string' ? r.version : '';
  const path = typeof r.cli_path === 'string' ? r.cli_path : '';
  const tooOldFor = Array.isArray(r.min_version_for) ? r.min_version_for.filter((x): x is string => typeof x === 'string') : [];
  return { installed, enabled, startable, loggedIn, installState, missingLauncher, loginVerified, setupUser, installHint, loginHint, version, tooOldFor, path };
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
  const agy: { antigravity?: AcpAgy } = g.length === 0 ? {} : { antigravity: grow ? { kind: 'row', row: grow, info: agent.agyInfoOf((body as Record<string, unknown>)[AGY]) } : { kind: 'unreadable' } };
  const r = c[0];
  if (!r) return { claude: null, ...agy };
  const claude = rowOf(r);
  return claude ? { claude, ...agy } : null;
}

export type ClaudeState =
  | 'unknown'
  | 'unavailable'
  | 'agent_update'
  | 'check_failed'
  | 'not_installed'
  | 'outdated'
  | 'signed_out'
  | 'sign_in_unknown'
  | 'signed_in';

export interface ClaudeCode {
  state: ClaudeState;
  enabled: boolean;
  /** Selected for new Hub conversations; null when that could not be read. */
  selected: boolean | null;
  startable: boolean;
  inUse: boolean;
  loginVerified: boolean;
  setupUser: string | null;
  installHint: string | null;
  loginHint: string | null;
  /** Its version, null when none can be read. */
  version: string | null;
  /** Too old for a Bot (agent.BOT_CLAUDE), while an ordinary chat runs on it. Claude Code's only. */
  old: boolean;
  /** Where the program in use is, when the agent says it. */
  path?: string;
}

/** Antigravity on the computer: the same reading as Claude Code's (the status row is one shape for both), plus what the
 *  agent knows of it beyond that row (its models, efforts, plan tier and quota; null when not read). */
export interface Antigravity extends ClaudeCode {
  info: agent.AgyInfo | null;
}

/** The fixed commands the Hub ever types into a terminal, offered only when the agent's own hint equals it. */
export const COMMANDS = { install: 'sudo npm install -g @anthropic-ai/claude-code', login: 'claude auth login' } as const;
/** Google's own installer of Antigravity, the one install typed for it, and only when the agent's hint is this line letter for letter.
 *  It installs into the home of the terminal's user and asks for no password. */
export const AGY_INSTALL = 'curl -fsSL https://antigravity.google/cli/install.sh | bash';
/** The install the Hub may type for a plan's missing program, or null: the agent names none, or another one than the Hub's own copy. */
export const installOf = (member: PlanMember, hint: string | null | undefined): string | null => {
  if (member === AGY) return hint === AGY_INSTALL ? AGY_INSTALL : null;
  return hint === COMMANDS.install || hint === UPDATE ? COMMANDS.install : null;
};
/** A Claude Code that its maker's installer put into the user's home: the terminal does not find it by name, so the agent's
 *  hint names its full path. Plain letters, digits and `._-` only, and always this one place in a home. */
const HOME_LOGIN = new RegExp(`^(?:/[A-Za-z0-9_-][A-Za-z0-9._-]*)+/\\.local/bin/${COMMANDS.login}$`);
/** The sign-in command to type for Claude Code: the agent's own hint, when it is the fixed command or the same one with that
 *  path; else null, and nothing is typed. */
export const claudeLoginOf = (hint: string | null | undefined): string | null =>
  typeof hint === 'string' && hint.length < 300 && (hint === COMMANDS.login || HOME_LOGIN.test(hint)) ? hint : null;
/** The same install, asked for by name to bring the newest: typed where an older one is there, only when the agent's hint is the install. */
export const UPDATE = `${COMMANDS.install}@latest`;

const blank = (): ClaudeCode => ({ state: 'unknown', enabled: false, selected: null, startable: false, inUse: false, loginVerified: false, setupUser: null, installHint: null, loginHint: null, version: null, old: false });
const orNull = (s: string): string | null => (s !== '' ? s : null);

/** What the status row says, in one word: the two agents share the rules. */
function stateOf(row: AcpRow): ClaudeState {
  const is = row.installState;
  if (row.missingLauncher || is === 'missing_launcher') return 'agent_update';
  if (is === 'probe_failure') return 'check_failed';
  if (!row.installed || is === 'missing_binary') return 'not_installed';
  // An agent that names what does not run on it: the rest does, so the row reads on (claudeOf's `old` says the Bots part).
  if (is === 'unsupported_version' && row.tooOldFor.length === 0) return 'outdated';
  if (row.loggedIn === 'logged_out') return 'signed_out';
  if (row.loggedIn === 'logged_in') return 'signed_in';
  return 'sign_in_unknown';
}

/** Whether the realm's default names `who`: false when the agent has none (null), null when it could not be read. */
function selectedOf(def: Settled<unknown> | null, who: PlanMember): boolean | null {
  // GET /acp/default, parsed (agent.delegatedOf): an answer that is not its shape is unknown, never Hoody's own agent.
  const sel = def && def.ok ? agent.delegatedOf(def.body) : null;
  return def === null ? false : sel === null ? null : sel === who;
}

function filled(out: ClaudeCode, row: AcpRow): void {
  out.state = stateOf(row);
  out.enabled = row.enabled;
  out.startable = row.startable;
  out.loginVerified = row.loginVerified;
  out.setupUser = orNull(row.setupUser);
  out.installHint = orNull(row.installHint);
  out.loginHint = orNull(row.loginHint);
  out.inUse = out.state === 'signed_in' && out.enabled && out.selected === true && out.startable;
}

/** acp: the settled /acp/agents read; def: the settled /acp/default read, or null when the agent has none. */
export function claudeOf(acp: Settled<unknown> | null, def: Settled<unknown> | null): ClaudeCode {
  const out = blank();
  out.selected = selectedOf(def, 'claude');
  if (!acp || !acp.ok) {
    if (acp && !acp.ok && agent.noClaudeCode(acp.err)) out.state = 'unavailable';
    return out;
  }
  // GET /acp/agents, parsed (parseAcpAgents): an answer that is not its shape is unknown; only a readable list
  // without Claude Code reads unavailable.
  const parsed = parseAcpAgents(acp.body);
  if (!parsed) return out;
  if (!parsed.claude) out.state = 'unavailable';
  else {
    filled(out, parsed.claude);
    out.version = parsed.claude.installed ? agent.claudeVersionOf(parsed.claude.version) : null;
    out.old = agent.tooOldForBot(out.version) || parsed.claude.installState === 'unsupported_version';
    if (parsed.claude.path !== '') out.path = parsed.claude.path;
  }
  return out;
}

/** Antigravity's reading, by Claude Code's rules (one status row shape): acp is the settled /acp/agents read, def the settled
 *  /acp/default read or null when the agent has none. Its own `selected` is the realm default naming 'antigravity'. An
 *  unreadable Antigravity row is unknown, never "not set up"; a readable list without it is unavailable. */
export function agyOf(acp: Settled<unknown> | null, def: Settled<unknown> | null): Antigravity {
  const out: Antigravity = { ...blank(), info: null };
  out.selected = selectedOf(def, AGY);
  if (!acp || !acp.ok) {
    if (acp && !acp.ok && agent.noClaudeCode(acp.err)) out.state = 'unavailable';
    return out;
  }
  const parsed = parseAcpAgents(acp.body);
  if (!parsed) return out;
  if (!parsed.antigravity) out.state = 'unavailable';
  else if (parsed.antigravity.kind === 'row') {
    filled(out, parsed.antigravity.row);
    out.info = parsed.antigravity.info;
  }
  return out;
}

/** One member's reading of a settled GET /acp/agents. */
export const planOf = (acp: Settled<unknown> | null, who: PlanMember): ClaudeCode => (who === AGY ? agyOf(acp, null) : claudeOf(acp, null));

/** Whether a Bot or chat on this plan can answer now: signed in, switched on for the realm, and startable. null: not known
 *  (the read failed, or the sign-in could not be told). */
export function planAnswers(cc: ClaudeCode): boolean | null {
  if (cc.state === 'unknown' || cc.state === 'check_failed') return null;
  if (cc.state === 'sign_in_unknown') return cc.enabled && cc.startable ? null : false;
  return cc.state === 'signed_in' && cc.enabled && cc.startable;
}

/** The reading of a plan whose sign-in was just done here (the plan job is `done`, which only a read of the computer itself makes it),
 *  while the page's own answer still says that nobody is signed in: signed in, on and able to start. Any other reading stays as it is,
 *  so one that the person switches off reads switched off at once. */
export function signedInHere<T extends ClaudeCode>(cc: T): T {
  if (cc.state !== 'signed_out' && cc.state !== 'not_installed') return cc;
  return { ...cc, state: 'signed_in', enabled: true, startable: true, inUse: cc.selected === true };
}
