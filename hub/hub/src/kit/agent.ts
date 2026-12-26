// Shared readings of a computer's agent refusals, for every page that reads the agent (Schedules, Bots, the Feed, the AI page).
//
// agentLogin(e): what a refusal says about the agent's own Hoody login, null when it says nothing about it.
//   'signedOut'  Hoody refused that login (409 hoody_auth_expired, or 503 restriction_unknown with the cause login_refused): only a
//                new sign-in helps. Pages say "the agent on this computer is signed out" and offer to sign it in.
//   'unsure'     restriction_unknown without a cause: an older agent. It can't tell which realms its login may use, which in
//                practice means that login is gone, but nobody knows. Pages never say "signed out" as a fact; they offer both, to
//                sign in and to ask again.
//   'away'       restriction_unknown with the cause platform_unavailable: Hoody could not be asked. Asking again helps; no page
//                starts or offers a sign-in for it.
// agentSignedOut(e): a sign-in is what to offer ('signedOut' or 'unsure').
import { loginCauseOf } from '@core/pure';

export type AgentLoginSays = 'signedOut' | 'unsure' | 'away';

export function agentLogin(e: unknown): AgentLoginSays | null {
  const code = e && typeof e === 'object' ? (e as { code?: unknown }).code : null;
  if (code === 'hoody_auth_expired') return 'signedOut';
  if (code !== 'restriction_unknown') return null;
  const cause = loginCauseOf(e);
  return cause === 'login_refused' ? 'signedOut' : cause === 'platform_unavailable' ? 'away' : 'unsure';
}

export function agentSignedOut(e: unknown): boolean {
  const says = agentLogin(e);
  return says === 'signedOut' || says === 'unsure';
}
