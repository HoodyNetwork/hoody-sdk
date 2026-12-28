// The Claude plan in a model chooser: whether "Use your Claude plan" is offered beside Anthropic's API key.
//
// Contract:
//   - The plan is Claude Code's own sign-in (an agent backend), never one of Anthropic's credential methods, so the
//     provider catalogue cannot say it. The one evidence is GET /acp/agents on the computer, in the realm its caller names.
//   - planOffered(read) is the AI page's connect drawer's rule (pages/ai/parts/Connect.tsx `planOffered`), pure, on the
//     same reading of the wire as that page's parser (core agent.acpRows and agent.noClaudeCode, the one place both
//     read it): offered unless the agent says it has no Claude Code: a 404 whose code is `unknown_agent`, or an answer
//     in the report's shape whose list holds no `claude` row. Any other failure, and an answer that is not the report's shape, still
//     offer it: the plan's setup step (the AI page's) shows what the read says. A 404 of another kind (a realm the agent's
//     login does not serve, a missing route) is a failed read, never "no Claude Code".
//   - useClaudePlan(target, realm) is that read for a caller that has none of its own (the AI page passes its own
//     reading instead): false with no computer or no realm (nothing is asked: no realm, no Claude Code state), false
//     until the read answers (the chooser's step shows the plan when it arrives, as it does a late sign-in way), false for
//     a read that was never sent. One read per computer, realm, account and realm generation; a late answer of an
//     earlier one, or of a context that ended, changes nothing.
import { agent, alive, capture, providers, useCore, type Ctx, type Target } from '@core';
import type { Member, Memberships } from './Memberships';
import { usePlanJob, usePlanView, type PlanSaw } from './PlanSignIn';
import { useEffect, useState } from 'react';

type Settled = providers.Settled<unknown>;

/** The settled GET /acp/agents read: is the Claude plan offered (see the contract). */
export function planOffered(r: Settled): boolean {
  if (!r.ok) return !agent.noClaudeCode(r.err);
  const rows = agent.acpRows(r.body);
  return rows === null || rows.some((a) => a.name === 'claude');
}

/** The read of one computer in one realm ('global' or a realm id), bound to the context it began in. Tests pass their own. */
export type PlanRead = (target: Target, ctx: Ctx, realm: string) => Promise<Settled>;

const defaultRead: PlanRead = (target, ctx, realm) => providers.call(agent.agentRoutes.acp, { target, ctx, realm });

type Report = Pick<Memberships, Member>;

/** Both always have a state, so neither card is ever missing from a list: still being read, not read, or an agent without it. */
const READING: Report = { claude: 'checking', antigravity: 'checking' };
const UNREAD: Report = { claude: 'unknown', antigravity: 'unknown' };
const NONE: Report = { claude: 'unavailable', antigravity: 'unavailable' };

function accountReport(answer: Settled): Report {
  if (!answer.ok) return planOffered(answer) ? UNREAD : NONE;
  const rows = agent.acpRows(answer.body);
  if (rows === null) return UNREAD;
  const state = (name: Member): Report['claude'] => {
    const row = rows.find((a) => a.name === name);
    if (!row) return 'unavailable';
    // Claude's program not there yet is one step for a person: signing in (it is made ready on the way).
    if (row.logged_in === 'logged_out' ? row.installed === true : name === 'claude' && row.installed === false) return 'signedOut';
    const set = name === 'antigravity' ? agent.agyHereOf(answer.body) : agent.claudeSetOf(answer);
    if (set.state === 'ready' && row.logged_in === 'logged_in') return 'signedIn';
    return set.state === 'unknown' || set.state === 'ready' ? 'unknown' : 'setup';
  };
  return { claude: state('claude'), antigravity: state('antigravity') };
}

/** Determine whether this computer offers the account sign-in path. */
export function useClaudePlan(target: Target | null, realm: string | null, o: { accounts: true; read?: PlanRead }): Report;
/** Return whether the selected computer supports plan sign-in. */
export function useClaudePlan(target: Target | null, realm: string | null, o?: { read?: PlanRead }): boolean;
/** Read the selected computer once for the current target and realm. */
export function useClaudePlan(target: Target | null, realm: string | null, o: { read?: PlanRead; accounts?: true } = {}): boolean | Report {
  const snap = useCore();
  const key = target && realm ? `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}|${snap.account}|${snap.gen}` : '';
  const [got, setGot] = useState<{ key: string; offered: boolean; accounts: Report; from: number } | null>(null);
  const read = o.read ?? defaultRead;
  useEffect(() => {
    if (!target || !realm || !key) return;
    let live = true;
    const ctx = capture(target);
    const from = Date.now();
    void read(target, ctx, realm).then((r) => {
      if (!live || !alive(ctx)) return;
      // Never sent (refused before it left, or its context ended): nothing was asked, so nothing is offered.
      const asked = r.ok || (r.err.kind !== 'not_sent' && r.err.kind !== 'stale');
      setGot({ key, offered: asked && planOffered(r), accounts: asked ? accountReport(r) : UNREAD, from });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the read's identity (computer, realm, account, generation)
  }, [key]);
  // A sign-in that was just done here: the cards stay signed in, whatever a read says that does not know of it yet.
  const shown = got?.key === key ? got : null;
  const at = o.accounts && realm !== null ? target : null;
  const saw = (id: Member): PlanSaw | null => {
    const is = shown?.accounts[id];
    return shown === null || is === undefined ? null : { from: shown.from, can: is === 'signedIn' ? true : is === 'signedOut' || is === 'setup' ? false : null };
  };
  const claude = usePlanView(usePlanJob('claude', at, realm ?? ''), saw('claude'))?.at === 'done';
  const google = usePlanView(usePlanJob('antigravity', at, realm ?? ''), saw('antigravity'))?.at === 'done';
  if (o.accounts) {
    if (!key) return {};
    if (shown === null) return READING;
    const now = (is: Report[Member], done: boolean): Report[Member] => (done && (is === 'signedOut' || is === 'setup') ? 'signedIn' : is);
    return { claude: now(shown.accounts.claude, claude), antigravity: now(shown.accounts.antigravity, google) };
  }
  return got !== null && got.key === key && got.offered;
}
