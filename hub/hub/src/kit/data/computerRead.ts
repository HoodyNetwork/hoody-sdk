// A read only. The page owns the action and target. Neither a failed send nor an unknown
// outcome belongs here. A 404 alone proves neither an old service nor a stopped computer.
import { edgeSays, type EdgeSays, type ErrorInfo, type Reach } from '@core';
import { agentLogin, type AgentLoginSays } from '../agent';

export type ReadReason = 'stopped' | 'starting' | 'attention' | 'address' | 'signedOut' | 'signInUnsure' | 'hoodyAway' | 'signIn' | 'realm' | 'chooseRealm'
  | 'locked' | 'rulesPending' | 'password' | 'refused' | 'access' | 'permission' | 'paused' | 'update' | 'timeout' | 'unreachable' | 'service' | 'rate' | 'unknown';

/** The page's own diagnosis words for a reason it can say more precisely (Tunnels' access settings, Programs' old
 *  version): one sentence per reason, used instead of the kit's sentence for a failure with that reason; the grouping still
 *  follows the reason. Given beside the failures (ComputerReads `words`, the readFailed pane state), never inside one, so the
 *  anatomy explain rule measures them as the page's text (one reason shows at a time: the longest sentence counts). */
export type ReadWords = Partial<Record<ReadReason, string>>;

/** Who answered the refusal: the Hoody API ('hoody', base and realm routes) or the computer's address ('program', agent and
 *  kit routes: the proxy, whose code says so, or the program behind it). Null when not known. */
export type ReadSource = 'hoody' | 'program' | null;

export interface ComputerReadFailure {
  id: string;
  /** Omit for the inventory itself or when the surrounding page already names the target. */
  name?: string;
  /** An inventory read cannot tell whether any one computer is online. */
  inventory?: boolean;
  error?: unknown;
  /** A known state or a page-specific diagnosis, e.g. an explicit service capability check. */
  reason?: ReadReason;
  /** Page context where the generic reason alone would be ambiguous. */
  context?: string;
  /** Last complete answer still visible beneath this error. */
  previous?: number;
  /** Additional recovery, such as the computer's own Start or Open action. Never retried in bulk. */
  /** `autoFocus`: the page's first focus when the notice is the whole state (a state whose one way out is this action). */
  action?: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; autoFocus?: boolean };
  /** For `reason: 'update'` of a program on the computer: its restart (RestartLine) stands behind the words. Without a
   *  computer of its own: the top bar's. */
  restart?: { computer?: { id: string; name?: string }; onReady?: () => unknown };
  retry?: () => unknown;
  busy?: boolean;
  /** Stable time of the rejection, when the query exposes it. */
  at?: number;
}

type Facts = Pick<ErrorInfo, 'code' | 'status' | 'outcome' | 'perm' | 'loginCause'>;

const ACCESS_CODES: readonly string[] = ['FORBIDDEN', 'forbidden', 'PERMISSION_DENIED', 'INSUFFICIENT_PERMISSIONS', 'ACCESS_FORBIDDEN', 'COMPUTER_ACCESS_SUSPENDED'];

/** The reason behind each answer of the proxy (core edgeCodes.ts). A paused computer is not "stopped" ('paused' here is the
 *  Hoody service's own pause): its state stands in Computers. */
const EDGE: Readonly<Record<EdgeSays, ReadReason>> = {
  stopped: 'stopped', paused: 'attention', starting: 'starting', settingUp: 'starting', rulesPending: 'rulesPending',
  noAnswer: 'unreachable', slow: 'timeout', password: 'password', locked: 'locked',
};

const LOGIN: Readonly<Record<AgentLoginSays, ReadReason>> = { signedOut: 'signedOut', unsure: 'signInUnsure', away: 'hoodyAway' };

/** Use only checked error facts. reachOf must see the original rejection, before its facts are copied. `source` says
 *  who refused: a 401 is "sign in again" only from the Hoody API (core handles the Hoody session's own 401 before a
 *  page sees it, so any other 401 is the computer's access rule asking for a password). Access rules that keep the Hub out
 *  ('locked') are known by the proxy's own code and by nothing else: a 403 without it is the program's own refusal
 *  ('refused'), which no access rule can change. */
export function readReason(info: Facts, reach: Reach, source: ReadSource = null): ReadReason {
  const { code, status, outcome, perm } = info;
  if (outcome !== 'failed' && outcome !== 'not_sent') return 'unknown';
  if (code === 'TOKEN_LACKS' || (code === 'INSUFFICIENT_PERMISSIONS' && perm)) return 'permission';
  if (code === 'NO_AGENT_URL' || code === 'NO_KIT_URL') return 'address';
  if (code === 'AGENT_REALM_REQUIRED') return 'chooseRealm';
  if (outcome === 'not_sent') return 'unknown';
  if (code === 'COMPUTER_LOGIN') return 'password';
  // The proxy answered in the computer's place: its code says which case it is, whatever the status.
  const says = edgeSays(code);
  if (says) return EDGE[says];
  // The agent on its own Hoody login: gone, not known (an older agent names no cause), or Hoody could not be asked about it.
  const login = agentLogin(info);
  if (login) return LOGIN[login];
  if (code === 'daemon_paused') return 'paused';
  if (code === 'needs_update' || status === 426) return 'update';
  if (code === 'REALM_SCOPE_FORBIDDEN' || code === 'realm_not_allowed' || code === 'realm_blocked') return 'realm';
  if (status === 401) return source === 'hoody' ? 'signIn' : 'password';
  if (status === 403 || (code !== null && ACCESS_CODES.includes(code))) return source === 'program' ? 'refused' : 'access';
  if (status === 429 || code === 'RATE_LIMITED' || code === 'rate_limited' || code === 'TOO_MANY_REQUESTS') return 'rate';
  if (status === 408 || status === 504 || code === 'GATEWAY_TIMEOUT' || code === 'REQUEST_TIMEOUT'
    || code === 'UPSTREAM_TIMEOUT' || code === 'COMPUTER_HOST_TIMEOUT' || (code === 'TIMEOUT' && reach === 'unreachable')) return 'timeout';
  if (reach === 'unreachable') return 'unreachable';
  if (status === 502 || status === 503 || code === 'SERVICE_UNAVAILABLE' || code === 'SERVICE_STOPPING'
    || code === 'DAEMON_PROGRAM_NOT_RUNNING' || code === 'COMPUTER_HOST_UNAVAILABLE' || code === 'HOST_UNAVAILABLE'
    || code === 'SERVER_UNAVAILABLE' || code === 'platform_starting') return 'service';
  return 'unknown';
}

export function groupReads<T extends { reason: ReadReason }>(rows: readonly T[]): Map<ReadReason, T[]> {
  const groups = new Map<ReadReason, T[]>();
  for (const row of rows) {
    const group = groups.get(row.reason);
    if (group) group.push(row);
    else groups.set(row.reason, [row]);
  }
  return groups;
}
