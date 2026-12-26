// agent-signin.ts: signs a computer's agent in to the account the Hub shows, then proves it. The sign-in is POST /hoody/auth/bootstrap with core's boot token; the
// proof is the agent's own status (GET /hoody/auth/status).
//
// Contract, in plain words:
//   - agentLoginOf(status, account): what a status answer says for this account. 'ready': signed in as it, with its
//     identity and realm restriction known. 'login': signed out, or this account's login was rejected (a Hub sign-out
//     revokes the key; a rejected login that names no account is 'identity', as Ask's readiness reads it).
//     'account': signed in to another account. 'identity': no identity or restriction yet, or no answer to read
//     (not a plain object, auth_active not a boolean, account_id neither a string nor absent). Pages read this
//     projection, never their own; it is parseAgentStatus (agent-status.ts), the parser Ask's readiness reads too.
//   - signInOffered(ctx): the Hub may offer the sign-in: a live account session whose account is known. Never in a
//     shared-access (token) session.
//   - signInAgent(ctx, target): one sign-in, then the proof. It resolves, never rejects:
//       {kind: 'signedIn'}            a status read after the sign-in says 'ready';
//       {kind: 'unknown'}             it may have gone through (a lost answer, a 5xx, a sign-in already running on
//                                     the agent, or a 2xx) and no status read proved 'ready' within PROOF_TRIES reads;
//       {kind: 'refused', reason}     nothing was changed: 'key' (the Hub could not make the key, or the agent refused
//                                     it as unusable), 'cancelled' (the 2FA code prompt for the key was cancelled),
//                                     'busy' (an earlier sign-in's key work is still finishing: nothing was asked),
//                                     'disabled' (the agent refuses sign-in from the Hub: 404), 'notThisBox' (it could
//                                     not prove the computer is the account's), 'computerLogin' (a login set on the
//                                     computer that it never replaces), 'liveLogin' (replaceAgentLogin only: the
//                                     other account's sign-in on the agent still works, and a working sign-in is
//                                     never replaced from the Hub), 'refused' (any other refusal, or never sent);
//                                     'ownerUnread' (the platform did not say whose computer this is: no key
//                                     was made, nothing was sent; it may be tried again);
//       {kind: 'notAllowed', reason}  'shared' (a token session), 'otherAccount' (the agent's answer, or a status read,
//                                     names another account), 'admin' (an administrator's key), 'notOwner' (the
//                                     platform says the computer is another account's: no key was made);
//       {kind: 'stale'}               the context died (account or realm changed), or the Hub showed another
//                                     computer than `target` at any moment since the call began (going back to it
//                                     does not revive the call): show nothing. Checked before the key is asked for,
//                                     by the key's mint (agentBootToken still), at every send (the bootstrap and each
//                                     status read) and after each answer.
//     'signedIn' comes only from a status read, every refused/notAllowed only from a refusal code, a status read or
//     a refusal made before anything was sent. Never "signed in" or "could not" without one of them.
//   - replaceAgentLogin(ctx, target): the same sign-in, asking the agent to replace a sign-in of ANOTHER account that
//     Hoody no longer accepts (the body's replace_dead_login). Only for an agent whose /version lists the capability
//     REPLACE_DEAD_LOGIN_CAP: the caller checks it (agentReplaceOffer). The agent decides the replace: it asks Hoody
//     itself whether the computer is this account's own and whether the stored sign-in is refused. Results
//     as signInAgent's, plus: 'liveLogin'; 'workRunning' (chats started under the other sign-in are still open on the
//     agent, which never lets them continue under this account: restarting the computer ends them); {notAllowed, 'notOwner'} and {refused, 'ownerUnread'}, which signInAgent gives too: before a key is made, for a
//     plain sign-in and a replace alike,
//     the platform is asked whose computer the target is (agentComputerOwner), and nothing is made or sent unless it
//     says this account's (the key is the account's own: it never goes to another owner's computer); {refused,
//     'notChecked'}: the agent answered that it could not check the stored sign-in and changed nothing (its 503 with
//     platform_unavailable), so it may be tried again. After a replace went out with any other 5xx or no answer, a
//     status read still showing the other account proves nothing (the replace may land after it): unknown, held.
//     One call per computer at a time and the same hold as signInAgent (a sign-in and a replace share both).
//   - renewAgentLogin(ctx, target): a person's press on an agent that is signed in as this account already: a key with the
//     rights a new sign-in gets now (agentBootToken current) takes the place of the stored one. agentRenewOffer says whether
//     a place may show it: only a stored sign-in of this account with no realm limit, on the account's own computer. The key
//     is not limited to a realm, so a limited sign-in is never renewed: the status is read again after the key came and
//     before it is sent. Whatever the agent refuses leaves the old sign-in working (it checks the new key before it
//     touches the old one). 'renewed' comes only from the agent's own 2xx, never from a status read: before and after a
//     renewal the status looks the same. No answer is 'unknown', without a hold: a second press sends the same key again.
//   - checkAgentLogin(ctx, target, o?): one status read only (Check again): the projection, 'unread' when no answer came,
//     'stale' as above (from the call's own start). The status route keeps the agent transport's own timeout; the proof bounds each of its reads
//     to PROOF_READ_MS with its own signal (a read cut there is 'unread').
//   - One sign-in per computer at a time: a call while one runs for the same computer and account shares its result and
//     sends nothing more.
//   - An unknown sign-in holds its computer: for the same account and computer, every
//     later call answers {kind: 'unknown'} and sends nothing, whatever place asks (a remount, a second list of the same
//     computer, the Ask dock), across computer and realm switches. So does one whose bootstrap went out (or may have:
//     answered, or pending) and that then ended stale because the Hub left the computer or the context ended while it
//     ran: its caller shows nothing, but the sign-in may have landed. Held only while the account is
//     the one that sent it. Only a status read that started after the unknown came ends it (checkAgentLogin, or a read
//     a place sends itself and notes with noteAgentStatus, as the Ask dock does): one that says 'ready', or a readable
//     'login' or 'account' answer to a read started UNSURE_HOLD_MS or more after the unknown came ('identity', an
//     unreadable or incomplete status, never ends it; the sign-in had its time to land; a late one is
//     single-flight on the agent, bootstrap_in_progress). Dropped with the account (a bump keepsChanges does not keep, as changes.ts drops its locks) and by resetAgentSignIn. Memory only: the web
//     keeps no record of the send (directChange has no gate there); a reload starts over. signInUnsure tells a place
//     to show the held outcome; subscribeSignInUnsure tells it when that may have changed.
//   - The key lives in memory for its one request: never stored, logged, shown or resolved to the caller. The route is
//     declared secret (its token body key), so a refusal is rebuilt from safe fields and keeps only the listed codes.
//     The key's mint may ask for a 2FA code (agentBootToken codePrompt): the caller is a person's press.
import { api, outcomeOf, type HubError } from './api';
import { agentBootToken } from './boot-token';
import { keepsChanges } from './changes';
import { alive, capture, onBump, subscribe, target as shownTarget, tokenSession, type Ctx, type Target } from './ctx';
import { versionRoute } from './kit-io';
import { defineRoute } from './routes';
import { directChange } from './live-gate';
import { parseAgentStatus } from './agent-status';
import { isRecord } from './shape';

/** Status reads after the sign-in before it is unknown, and the wait before each (a fresh install may not report its
 *  identity at once). */
export const PROOF_TRIES = 3;
/** How long an unknown sign-in holds its computer against a status read that does not say 'ready' (see the contract). */
export const UNSURE_HOLD_MS = 60_000;
export const PROOF_GAP_MS = 2000;
export const PROOF_READ_MS = 15000;

const REFUSAL_CODES = [
  'login_not_for_this_box', 'credential_present', 'agent_login_conflict', 'admin_login_refused',
  'token_rejected', 'login_grant_insufficient', 'login_expiring', 'login_changed', 'agent_login_live', 'agent_work_running', 'platform_unavailable',
] as const;

/** The /version capability of an agent that takes replace_dead_login (replaceAgentLogin). */
export const REPLACE_DEAD_LOGIN_CAP = 'replace_dead_login';

/** One project, and one computer, by id on the base host. Core reads them for agentComputerOwner; pages that read the same
 *  endpoints use these routes. */
export const projectReadRoute = defineRoute({ method: 'GET', path: '/projects/:pid', scope: 'base' });
export const computerReadRoute = defineRoute({ method: 'GET', path: '/computers/:id', scope: 'base' });

export const agentSignInRoutes = Object.freeze({
  status: defineRoute({ method: 'GET', path: '/hoody/auth/status', scope: 'agent', realm: 'none' }),
  bootstrap: defineRoute<unknown, { token: string; replace_dead_login?: true }>({
    method: 'POST', path: '/hoody/auth/bootstrap', scope: 'agent', realm: 'none', body: ['token', 'replace_dead_login'],
    secret: ['token'], codes: REFUSAL_CODES, unknownCodes: ['bootstrap_in_progress'],
  }),
});

export type AgentLogin = 'ready' | 'login' | 'account' | 'identity';
export type SignInResult =
  | { kind: 'signedIn' }
  | { kind: 'unknown' }
  | { kind: 'refused'; reason: 'key' | 'cancelled' | 'busy' | 'disabled' | 'notThisBox' | 'computerLogin' | 'liveLogin' | 'workRunning' | 'notChecked' | 'ownerUnread' | 'refused' }
  | { kind: 'notAllowed'; reason: 'shared' | 'otherAccount' | 'admin' | 'notOwner' }
  | { kind: 'stale' };


/** What a status answer says for `account` (see the contract): the one status parser Ask's readiness reads too. */
export function agentLoginOf(status: unknown, account: unknown): AgentLogin {
  return parseAgentStatus(status, account).login;
}

const tid = (t: Target | null | undefined): string => `${t?.project?.id ?? ''}\u0000${t?.container?.id ?? ''}`;
/** The Hub still shows `t`'s computer: computer.ts changes the target without a new generation, so alive() alone
 *  cannot tell. */
const shows = (t: Target): boolean => tid(shownTarget()) === tid(t);

// A call's hold on its computer: left once the Hub shows any other computer, for good (every core change is seen as it
// happens, so a switch away and back is seen too).
interface Pin { readonly t: Target; left: boolean; drop(): void }
function pin(t: Target): Pin {
  const p: Pin = { t, left: !shows(t), drop: () => {} };
  p.drop = subscribe(() => { if (!shows(t)) p.left = true; });
  return p;
}
const holds = (p: Pin): boolean => !p.left && shows(p.t);
const live = (ctx: Ctx, p: Pin): boolean => alive(ctx) && holds(p);

/** Calls onLeave whenever core shows another computer than `computerId` (container id), as it happens: before React renders the
 *  move, so a page's own continuation can end even on away-and-back between two renders. Returns the unsubscribe. */
export function watchComputer(computerId: string, onLeave: () => void): () => void {
  return subscribe(() => { if ((shownTarget()?.container?.id ?? '') !== computerId) onLeave(); });
}

/** A shared-access (token) session: never offered a sign-in or a replace. */
export function signInShared(): boolean { return tokenSession(); }

/** Checks whether the current agent offers sign-in. */
export function signInOffered(ctx: Ctx): boolean {
  return alive(ctx) && !!ctx.account && !tokenSession();
}

/** Whose computer the target is, by the platform's own records: 'mine' only when the project read by id names this project and
 *  this account as its owner AND the computer read by id names this computer in this project. 'other': an answer that names
 *  another owner, project or computer. 'unread': a read that did not answer or did not say. A replace is never offered, and no
 *  sign-in key is made or sent for one, without 'mine': the key is the account's, and the computer it goes to must be its own. */
export type AgentOwner = 'mine' | 'other' | 'unread' | 'stale';
/** Reads the agent's computer owner for this target. */
export async function agentComputerOwner(ctx: Ctx, target: Target): Promise<AgentOwner> {
  const p = pin(target);
  try { return await ownerPinned(ctx, p); } finally { p.drop(); }
}
async function ownerPinned(ctx: Ctx, p: Pin): Promise<AgentOwner> {
  const pid = p.t?.project?.id ?? '';
  const cid = p.t?.container?.id ?? '';
  if (!live(ctx, p) || !ctx.account) return 'stale';
  if (!pid || !cid) return 'unread';
  let proj: unknown; let comp: unknown;
  try {
    [proj, comp] = await Promise.all([
      api(projectReadRoute, { ctx, params: { pid }, still: () => holds(p) }),
      api(computerReadRoute, { ctx, params: { id: cid }, still: () => holds(p) }),
    ]);
  } catch {
    return live(ctx, p) ? 'unread' : 'stale';
  }
  if (!live(ctx, p)) return 'stale';
  const pd = isRecord(proj) && isRecord(proj.data) ? proj.data : null;
  const cd = isRecord(comp) && isRecord(comp.data) ? comp.data : null;
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');
  if (!pd || !cd || !str(pd.id) || !str(pd.user_id) || !str(cd.id) || !str(cd.project_id)) return 'unread';
  return pd.id === pid && pd.user_id === ctx.account && cd.id === cid && cd.project_id === pid ? 'mine' : 'other';
}

/** May a place offer replaceAgentLogin for this computer now: this session may sign agents in, the agent lists the
 *  capability as available, its status shows a stored sign-in of another account, and the platform says the computer is this
 *  account's (agentComputerOwner). Reads only, nothing sent; any read that does not answer, or a dead context, is false (the
 *  place keeps its plain refusal). The agent still decides. */
export async function agentReplaceOffer(ctx: Ctx, target: Target): Promise<boolean> {
  if (!signInOffered(ctx)) return false;
  const p = pin(target);
  try {
    if (!live(ctx, p)) return false;
    const [v, st] = await Promise.all([
      api(versionRoute, { ctx, target: p.t, still: () => holds(p) }),
      api(agentSignInRoutes.status, { ctx, target: p.t, still: () => holds(p) }),
    ]);
    if (!live(ctx, p)) return false;
    const caps = isRecord(v) && Array.isArray(v.capabilities) ? (v.capabilities as unknown[]) : [];
    const cap = caps.some((c) => isRecord(c) && c.name === REPLACE_DEAD_LOGIN_CAP && c.supported === true && c.available === true);
    if (!(cap && isRecord(st) && st.source === 'stored' && agentLoginOf(st, ctx.account) === 'account')) return false;
    return (await ownerPinned(ctx, p)) === 'mine';
  } catch {
    return false;
  } finally { p.drop(); }
}

/** This account's own stored sign-in, with no realm limit: the only one a renewal may replace. */
const renewable = (status: unknown, account: unknown): boolean => {
  const a = parseAgentStatus(status, account);
  return a.login === 'ready' && !a.restricted && isRecord(status) && status.source === 'stored';
};

/** May a place offer renewAgentLogin for this computer now (see the contract). Reads only; any read that does not answer,
 *  or a dead context, is false. */
export async function agentRenewOffer(ctx: Ctx, target: Target): Promise<boolean> {
  if (!signInOffered(ctx)) return false;
  const p = pin(target);
  try {
    if (!live(ctx, p)) return false;
    const st = await api(agentSignInRoutes.status, { ctx, target: p.t, still: () => holds(p) });
    if (!live(ctx, p) || !renewable(st, ctx.account)) return false;
    return (await ownerPinned(ctx, p)) === 'mine';
  } catch {
    return false;
  } finally { p.drop(); }
}

/** What a renewal came to. 'changed': the agent's sign-in is no longer one a renewal may replace; nothing was sent. */
export type RenewResult =
  | { kind: 'renewed' }
  | { kind: 'unknown' }
  | { kind: 'refused'; reason: Extract<SignInResult, { kind: 'refused' }>['reason'] | 'changed' }
  | Extract<SignInResult, { kind: 'notAllowed' | 'stale' }>;

const renewing = new Map<string, Promise<RenewResult>>();
/** Renews the sign-in of the selected computer's agent (see the contract). Two presses share one renewal. */
export function renewAgentLogin(ctx: Ctx, target: Target): Promise<RenewResult> {
  const k = targetKey(ctx, target);
  const was = renewing.get(k);
  if (was) return was;
  // A sign-in of the same computer is under way, or may have landed: that one is settled first.
  if (running.has(k) || unsure.has(k)) return Promise.resolve<RenewResult>({ kind: 'refused', reason: 'busy' });
  const pinned = pin(target);
  const p = renewPinned(ctx, pinned).finally(() => { pinned.drop(); if (renewing.get(k) === p) renewing.delete(k); });
  renewing.set(k, p);
  return p;
}

async function renewPinned(ctx: Ctx, p: Pin): Promise<RenewResult> {
  const key = await keyFor(ctx, p, true);
  if (typeof key !== 'string') return key;
  let token = key;
  try {
    let st: unknown;
    try { st = await api(agentSignInRoutes.status, { ctx, target: p.t, still: () => holds(p) }); } catch { st = null; }
    if (!live(ctx, p)) return { kind: 'stale' };
    if (!renewable(st, ctx.account)) return { kind: 'refused', reason: 'changed' };
    await sendKey(ctx, p, { token });
    return live(ctx, p) ? { kind: 'renewed' } : { kind: 'stale' };
  } catch (e) {
    const o = outcomeOf(e, true);
    if (o === 'stale' || !live(ctx, p)) return { kind: 'stale' };
    if (o === 'pending') return { kind: 'unknown' };
    return o === 'not_sent' ? { kind: 'refused', reason: 'refused' } : refusalOf(e as HubError);
  } finally { token = ''; }
}

/** One status read (Check again): the projection for ctx's account, 'unread' when no answer came, 'stale' when the
 *  context died. */
export async function checkAgentLogin(ctx: Ctx, target: Target): Promise<AgentLogin | 'unread' | 'stale'> {
  const p = pin(target);
  const started = mark();
  try {
    const r = await readStatus(ctx, p);
    if (r !== 'stale' && r !== 'unread') proved(targetKey(ctx, target), r, started);
    return r;
  } finally { p.drop(); }
}

async function readStatus(ctx: Ctx, p: Pin, signal?: AbortSignal): Promise<AgentLogin | 'unread' | 'stale'> {
  if (!live(ctx, p)) return 'stale';
  try {
    const b = await api(agentSignInRoutes.status, { ctx, target: p.t, still: () => holds(p), signal });
    return live(ctx, p) ? agentLoginOf(b, ctx.account) : 'stale';
  } catch {
    return live(ctx, p) ? 'unread' : 'stale';
  }
}

const running = new Map<string, Promise<SignInResult>>();
const targetKey = (ctx: Ctx, t: Target): string => `${String(ctx.account)}\u0000${t?.project?.id ?? ''}\u0000${t?.container?.id ?? ''}`;

// When a status read started, or an unknown came: the time (for the UNSURE_HOLD_MS rule) and its place in one order of
// both. Two of them in the same millisecond still have an order: the place says which came first.
interface Mark { readonly at: number; readonly seq: number }
let seq = 0;
const mark = (): Mark => ({ at: Date.now(), seq: ++seq });

// The unknown sign-ins still holding their computer: the key (account, project, computer) and when the unknown came.
const unsure = new Map<string, Mark>();
const unsureFns = new Set<() => void>();
function unsureChanged(): void {
  for (const f of [...unsureFns]) {
    try { f(); } catch { /* the listener's own */ }
  }
}
// The account ended (sign-out, another account, a fresh boot): its holds go with it, as changes.ts drops its locks.
onBump((reason) => { if (!keepsChanges(reason) && unsure.size > 0) { unsure.clear(); unsureChanged(); } });

/** A status read ends the hold of its computer: at once when it says ready; a readable signed-out ('login') or
 *  other-account answer only when the read started UNSURE_HOLD_MS or more after the unknown came; 'identity' (no
 *  answer to read, or one that proves nothing) never. A read that started before the unknown came (even in the same
 *  millisecond) says nothing about it. */
function proved(k: string, r: AgentLogin, started: Mark): void {
  const held = unsure.get(k);
  if (held === undefined || started.seq < held.seq) return;
  if (r === 'ready' || ((r === 'login' || r === 'account') && started.at - held.at >= UNSURE_HOLD_MS)) { unsure.delete(k); unsureChanged(); }
}

/** A status read a place sends itself (GET /hoody/auth/status through its own route) counts for the hold as Check again's
 *  does. Call it as the read starts, then call what it returns with the answer's body; a read that got no answer is not
 *  noted. */
export function noteAgentStatus(ctx: Ctx, target: Target): (status: unknown) => void {
  const k = targetKey(ctx, target);
  const started = mark();
  return (status) => { if (alive(ctx)) proved(k, agentLoginOf(status, ctx.account), started); };
}

/** The account that sent a sign-in is still the Hub's (a computer or realm switch keeps it; sign-out or another account
 *  does not). */
const sameAccount = (ctx: Ctx): boolean => !!ctx.account && capture().account === ctx.account;

/** True while a sign-in of ctx's account on `target`'s computer may have landed (unknown, or stale after its bootstrap went
 *  out) and no status read has ended its hold. */
export function signInUnsure(ctx: Ctx, target: Target): boolean {
  return unsure.has(targetKey(ctx, target));
}

/** Calls `fn` whenever signInUnsure may answer otherwise. Returns the unsubscribe. */
export function subscribeSignInUnsure(fn: () => void): () => void {
  unsureFns.add(fn);
  return () => { unsureFns.delete(fn); };
}

/** Starts agent sign-in for the selected computer. */
export function signInAgent(ctx: Ctx, target: Target): Promise<SignInResult> {
  return signInOnce(ctx, target, false);
}

/** signInAgent, asking the agent to replace another account's sign-in that Hoody no longer accepts (see the contract). */
export function replaceAgentLogin(ctx: Ctx, target: Target): Promise<SignInResult> {
  return signInOnce(ctx, target, true);
}

function signInOnce(ctx: Ctx, target: Target, replace: boolean): Promise<SignInResult> {
  const k = targetKey(ctx, target);
  const was = running.get(k);
  if (was) return was;
  // Held: nothing is sent. A call for a computer the Hub no longer shows, or from a dead context, is stale as signIn
  // would answer it.
  if (unsure.has(k)) return Promise.resolve<SignInResult>(alive(ctx) && shows(target) ? { kind: 'unknown' } : { kind: 'stale' });
  const sent: Sent = { v: false };
  const p = signIn(ctx, target, sent, replace).then((r) => {
    // Unknown, or stale after the bootstrap went out: it may have landed (see the contract).
    if ((r.kind === 'unknown' || (r.kind === 'stale' && sent.v)) && sameAccount(ctx)) { unsure.set(k, mark()); unsureChanged(); }
    return r;
  }).finally(() => { if (running.get(k) === p) running.delete(k); });
  running.set(k, p);
  return p;
}

let proofGap = PROOF_GAP_MS;
let proofRead = PROOF_READ_MS;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const codeOf = (e: unknown): string => (isRecord(e) && typeof e.code === 'string' ? e.code : '');

/** Set once the bootstrap went out (answered, or pending: it may have). */
type Sent = { v: boolean };

async function signIn(ctx: Ctx, target: Target, sent: Sent, replace: boolean): Promise<SignInResult> {
  const p = pin(target);
  try { return await signInPinned(ctx, p, sent, replace); } finally { p.drop(); }
}

/** The key for one send to p's computer, or why there is none (nothing was sent). `current`: only one with the rights a new
 *  sign-in gets now (a renewal). */
async function keyFor(ctx: Ctx, p: Pin, current: boolean): Promise<string | Extract<SignInResult, { kind: 'refused' | 'notAllowed' | 'stale' }>> {
  if (!live(ctx, p) || !ctx.account) return { kind: 'stale' };
  if (tokenSession()) return { kind: 'notAllowed', reason: 'shared' };
  // A sign-in key goes only to a computer the platform says is this account's, for a plain sign-in and a replace alike:
  // checked here, before a key is made, so no place can send the account's key to someone else's computer. Nothing was
  // made or sent on either answer.
  const own = await ownerPinned(ctx, p);
  if (own === 'stale') return { kind: 'stale' };
  if (own === 'other') return { kind: 'notAllowed', reason: 'notOwner' };
  if (own === 'unread') return { kind: 'refused', reason: 'ownerUnread' };
  try {
    const token = await agentBootToken(ctx, { codePrompt: true, still: () => holds(p), ...(current ? { current } : {}) });
    // The key came back for a computer the Hub no longer shows: dropped unsent.
    return live(ctx, p) ? token : { kind: 'stale' };
  } catch (e) {
    const c = codeOf(e);
    if (c === 'STALE' || !live(ctx, p)) return { kind: 'stale' };
    if (c === 'NOT_ALLOWED') return { kind: 'notAllowed', reason: 'shared' };
    return { kind: 'refused', reason: c === 'CANCELLED' ? 'cancelled' : c === 'BUSY' ? 'busy' : 'key' };
  }
}

/** Hands the key to p's agent, once. */
function sendKey(ctx: Ctx, p: Pin, body: { token: string; replace_dead_login?: true }): Promise<unknown> {
  const target = p.t;
  return directChange('agent-bootstrap', { project: target.project.id, computer: target.container.id }, (bind) => api(agentSignInRoutes.bootstrap, { ctx, target, body, recovers: true, still: () => holds(p), ...(bind ? { bind } : {}) }));
}

async function signInPinned(ctx: Ctx, p: Pin, sent: Sent, replace: boolean): Promise<SignInResult> {
  const key = await keyFor(ctx, p, false);
  if (typeof key !== 'string') return key;
  let token = key;
  try {
    // Answered (installed or renewed) or under way: either way only the status says whether it took.
    await sendKey(ctx, p, replace ? { token, replace_dead_login: true } : { token });
    sent.v = true;
  } catch (e) {
    const o = outcomeOf(e, true);
    // A replace the agent answered with its own "could not check the stored sign-in" (503 with that code) changed nothing:
    // the agent says so before it touches anything. Any other 5xx, or no answer, may have landed (below).
    if (replace && o === 'pending' && (e as HubError)?.status === 503 && codeOf(e) === 'platform_unavailable') return { kind: 'refused', reason: 'notChecked' };
    if (o === 'pending') sent.v = true;
    if (o === 'stale' || !live(ctx, p)) return { kind: 'stale' };
    if (o === 'not_sent') return { kind: 'refused', reason: 'refused' };
    if (o !== 'pending') return refusalOf(e as HubError);
  } finally { token = ''; }
  if (!live(ctx, p)) return { kind: 'stale' };
  return prove(ctx, p, replace);
}

function refusalOf(e: HubError): Extract<SignInResult, { kind: 'refused' | 'notAllowed' }> {
  if (e && e.status === 404) return { kind: 'refused', reason: 'disabled' };
  switch (codeOf(e)) {
    case 'agent_login_conflict': return { kind: 'notAllowed', reason: 'otherAccount' };
    case 'admin_login_refused': return { kind: 'notAllowed', reason: 'admin' };
    case 'login_not_for_this_box': return { kind: 'refused', reason: 'notThisBox' };
    case 'credential_present': return { kind: 'refused', reason: 'computerLogin' };
    case 'agent_login_live': return { kind: 'refused', reason: 'liveLogin' };
    case 'agent_work_running': return { kind: 'refused', reason: 'workRunning' };
    case 'token_rejected': case 'login_grant_insufficient': case 'login_expiring': case 'login_changed':
      return { kind: 'refused', reason: 'key' };
    default: return { kind: 'refused', reason: 'refused' };
  }
}

// The proof: up to PROOF_TRIES status reads. 'ready' proves it; another account is a fact the read shows; anything else
// (signed out, no identity yet, no answer) after the last read is unknown: the sign-in may still finish.
// After a replace, a read that still shows the other account proves nothing: the replace may be waiting on the agent and land
// after it. Only 'ready' ends it; otherwise it is unknown and held, never offered again as "not replaced".
async function prove(ctx: Ctx, p: Pin, replace = false): Promise<SignInResult> {
  for (let i = 0; i < PROOF_TRIES; i++) {
    if (i > 0) await wait(proofGap);
    const ac = new AbortController();
    const cut = setTimeout(() => ac.abort(), proofRead);
    let r: AgentLogin | 'unread' | 'stale';
    try { r = await readStatus(ctx, p, ac.signal); } finally { clearTimeout(cut); }
    if (r === 'stale') return { kind: 'stale' };
    if (r === 'ready') return { kind: 'signedIn' };
    if (r === 'account' && !replace) return { kind: 'notAllowed', reason: 'otherAccount' };
  }
  return { kind: 'unknown' };
}

/** The sign-in proofs and holds forgotten and the proof timings set (session disposal, dispose.ts; tests). */
export function resetAgentSignIn(gapMs = PROOF_GAP_MS, readMs = PROOF_READ_MS): void {
  running.clear();
  renewing.clear();
  if (unsure.size > 0) { unsure.clear(); unsureChanged(); }
  proofGap = gapMs; proofRead = readMs;
}
