// Messaging with other Bots works only on an agent that knows its owner, and an agent learns that from its sign-in to the
// account. Without one it answers `owner_unknown`, which waiting never changes. This file reads the agent's own sign-in
// status, and signs the agent in on the owner's press (the same sign-in the AI panel uses: core's signInAgent, which makes
// the key, sends it and proves it; nothing of it is kept, shown or logged here).
//
// signInAgent works only for the computer the Hub shows. A Bot's page can belong to another one, so the press shows that
// computer first; the question before the press says so.
import { agentLoginOf, agentSignInRoutes, alive, api, capture, chooseComputer, noteAgentStatus, signInAgent, signInUnsure, type AgentLogin, type Ctx, type SignInResult } from '@core';
import { computerTarget } from './data';
import { getBotMessaging, type BotMessagingState, type BotPeerTransport, type BotRef } from './peers.sdk';

/**
 * Why messaging was not turned on before anything was sent for it. The sign-in's own results (refused, not allowed, not
 * confirmed), and: `moved` the Hub showed another computer meanwhile; `late` signed in, but messaging was still not ready
 * after the wait; `unread` the agent's status could not be read; `notAsked` the agent is not signed in, and the question
 * the owner answered did not say that the press signs it in.
 */
export type SignInStop =
  | Extract<SignInResult, { kind: 'refused' | 'notAllowed' | 'unknown' }>
  | { kind: 'moved' | 'late' | 'unread' | 'notAsked' };

/** Where turning messaging on stands before its own request: signing the agent in, waiting until it knows its owner
 *  (`signedIn`: this press signed it in), or stopped there. */
export type PeerSignIn = { phase: 'signingIn' } | { phase: 'readying'; signedIn?: true } | { phase: 'stopped'; why: SignInStop };

const isSignedIn = (raw: unknown): boolean => {
  const s = raw as { auth_active?: unknown; last_error?: { credential_rejected?: unknown } | null } | null;
  return typeof s === 'object' && s !== null && s.auth_active === true && s.last_error?.credential_rejected !== true;
};

/** What the agent on this computer says about its sign-in, for the account of `ctx`. Null when it gave no answer to go by:
 *  nothing is claimed then. */
export async function readAgentLogin(ctx: Ctx, computerId: string): Promise<AgentLogin | null> {
  const target = computerTarget(computerId);
  if (!target.container.server_name) return null;
  const note = noteAgentStatus(ctx, target);
  try {
    const raw = await api(agentSignInRoutes.status, { ctx, target });
    note(raw);
    const login = agentLoginOf(raw, ctx.account);
    return login === 'identity' && !isSignedIn(raw) ? null : login;
  } catch {
    return null;
  }
}

/**
 * Brings the agent of `bot` to where it knows its owner, then answers with the Bot's messaging as it is. Signs the agent in
 * only with `consent` (the question before the press said so). `phase` hears where it stands; null means it stopped, and the
 * last phase says why. Nothing about messaging is changed here.
 */
export async function untilOwnerKnown(ctx: Ctx, t: BotPeerTransport, bot: BotRef, o: { consent: boolean; pollMs: number; waitMs: number; phase: (p: PeerSignIn) => void }): Promise<BotMessagingState | null> {
  const stop = (why: SignInStop): null => {
    o.phase({ phase: 'stopped', why });
    return null;
  };
  const login = await readAgentLogin(ctx, bot.computerId);
  if (login === null) return stop({ kind: 'unread' });
  if (login === 'account') return stop({ kind: 'notAllowed', reason: 'otherAccount' });
  const signsIn = login === 'login';
  if (signsIn) {
    if (!o.consent) return stop({ kind: 'notAsked' });
    o.phase({ phase: 'signingIn' });
    const target = computerTarget(bot.computerId);
    if (capture().target?.container.id !== bot.computerId) {
      chooseComputer({ id: target.container.id, project_id: target.project.id, ...(target.container.server_name !== undefined ? { server_name: target.container.server_name } : {}) });
    }
    const r = await signInAgent(ctx, target);
    if (r.kind === 'stale') return stop({ kind: signInUnsure(ctx, target) ? 'unknown' : 'moved' });
    if (r.kind !== 'signedIn') return stop(r);
  }
  o.phase({ phase: 'readying', ...(signsIn ? { signedIn: true } : {}) });
  const until = Date.now() + o.waitMs;
  for (;;) {
    // One lost read does not end the wait: the agent may be busy taking the sign-in in.
    const m = await getBotMessaging(t, bot).catch(() => null);
    if (m !== null && m.unavailable !== 'owner_unknown') return m;
    if (!alive(ctx)) return stop({ kind: 'moved' });
    if (Date.now() >= until) return stop({ kind: 'late' });
    await new Promise((r) => setTimeout(r, o.pollMs));
  }
}
