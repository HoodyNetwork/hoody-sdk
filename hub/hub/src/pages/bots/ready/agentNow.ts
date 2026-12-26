// Whether the agent on a computer is signed in, read anew at each press of Add and Go on. A Bot whose agent is signed out
// only rests: it cannot be found when read, but its id is taken, so a call in that time could delete its programs. The
// page's own Bots read is not enough for this: a failed read keeps the older answer (data.ts readFailure), so an agent
// that was signed out since still looks fine there.
import { agentSignInRoutes, api, botsListRoute, capture, fixtureModeActive, isRecord } from '@core';
import { agentLogin } from '@kit';
import { computerTarget } from '../data';
import { readySample } from './sampleSeam';

/** unread: no answer to go by came, so nobody knows (asking again may help). unsure: the agent refused for its own sign-in, and an
 *  older one does not say whether it is signed out (kit agentLogin). */
export type AgentNow = 'ready' | 'signedOut' | 'unsure' | 'unread';

/** What a refused read says of the agent's sign-in. Hoody not asked ('away') is no answer to go by. */
function refusalOf(e: unknown): AgentNow {
  const says = agentLogin(e);
  return says === 'signedOut' || says === 'unsure' ? says : 'unread';
}

/** What the agent's own status says, whichever account it names: a signed-out agent may still name another one. */
function statusOf(raw: unknown): AgentNow {
  if (!isRecord(raw) || typeof raw.auth_active !== 'boolean') return 'unread';
  const rejected = isRecord(raw.last_error) && raw.last_error.credential_rejected === true;
  return raw.auth_active && !rejected ? 'ready' : 'signedOut';
}

/** Two reads sent now, never from the cache: the Bots of the computer, which a signed-out agent refuses, and the agent's
 *  own sign-in status. ready only when both answered and neither says signed out. Never rejects. */
export async function agentNow(computerId: string): Promise<AgentNow> {
  if (fixtureModeActive()) return readySample().agent();
  const target = computerTarget(computerId);
  if (!target.container.server_name) return 'unread';
  const ctx = capture(target);
  const said = await Promise.all([
    api(botsListRoute, { ctx, target, query: { limit: 100 } }).then(
      (raw): AgentNow => (isRecord(raw) && Array.isArray(raw.items) ? 'ready' : 'unread'),
      refusalOf,
    ),
    api(agentSignInRoutes.status, { ctx, target }).then(statusOf, (): AgentNow => 'unread'),
  ]);
  // The status names a sign-in that is gone, whatever the Bots' refusal could say of it.
  return (['signedOut', 'unsure', 'unread'] as const).find((x) => said.includes(x)) ?? 'ready';
}
