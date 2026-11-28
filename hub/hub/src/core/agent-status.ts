// agent-status.ts: the one parser of an agent's login status (GET /api/v1/agent/status) for a Hub account. Core's sign-in
// (agentLoginOf, agent-signin.ts) and Ask's readiness (ask/logic.ts) both read it, so the two never disagree on whether
// a status is ready, signed out, another account's or unknown.
//
// The unknown-outcome rule (unknown is never "none"): a status that is not a plain object (an array, a string, null), or whose
// verdict fields are unreadable (auth_active not a boolean, account_id neither a string nor absent), is 'identity':
// it proves neither a sign-out nor another account, so nothing offers a sign-in on it. In order:
//   - account_id naming another account: 'account' (rejected says its login was refused).
//   - auth_active false: 'login' (a sign-in is offered; renew false).
//   - a rejected login: 'login' with renew true only when it names this account, else 'identity'.
//   - signed in: 'ready' only with this account named, no identity_unavailable, an owner fingerprint and a known
//     restriction ('none', or 'realms' with at least one valid realm id); anything else 'identity'.
import { isRealmId } from './realm-id';
import { isRecord } from './shape';

export type AgentStatusLogin =
  | { readonly login: 'identity' }
  | { readonly login: 'account'; readonly rejected: boolean }
  | { readonly login: 'login'; readonly renew: boolean }
  | { readonly login: 'ready'; readonly owner: string; readonly restricted: boolean; readonly realmIds: readonly string[] };

const UNKNOWN: AgentStatusLogin = Object.freeze({ login: 'identity' });

/** What an agent status says for `account` (see the contract above). */
export function parseAgentStatus(status: unknown, account: unknown): AgentStatusLogin {
  if (!isRecord(status) || typeof account !== 'string' || !account) return UNKNOWN;
  if (typeof status.auth_active !== 'boolean' || (status.account_id != null && typeof status.account_id !== 'string')) return UNKNOWN;
  const acct = status.account_id == null ? '' : status.account_id;
  const rejected = isRecord(status.last_error) && status.last_error.credential_rejected === true;
  // Another account first: a signed-out agent that still names another account is never offered a sign-in it would
  // refuse (agent_login_conflict).
  if (acct && acct !== account) return { login: 'account', rejected };
  if (!status.auth_active) return { login: 'login', renew: false };
  // A rejected login proves this account signed out only when it names this account.
  if (rejected) return acct ? { login: 'login', renew: true } : UNKNOWN;
  if (!acct || status.identity_unavailable === true || typeof status.owner_fingerprint !== 'string' || !status.owner_fingerprint) return UNKNOWN;
  if (status.restriction !== 'none' && status.restriction !== 'realms') return UNKNOWN;
  const restricted = status.restriction === 'realms';
  const realmIds = restricted && Array.isArray(status.realm_ids) ? (status.realm_ids as unknown[]).filter(isRealmId) : [];
  // A realm-limited login names its realms: without one valid realm id it proves nothing.
  if (restricted && !realmIds.length) return UNKNOWN;
  return { login: 'ready', owner: status.owner_fingerprint, restricted, realmIds };
}
