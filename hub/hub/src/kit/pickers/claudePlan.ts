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

export function useClaudePlan(target: Target | null, realm: string | null, o: { read?: PlanRead } = {}): boolean {
  const snap = useCore();
  const key = target && realm ? `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}|${snap.account}|${snap.gen}` : '';
  const [got, setGot] = useState<{ key: string; offered: boolean } | null>(null);
  const read = o.read ?? defaultRead;
  useEffect(() => {
    if (!target || !realm || !key) return;
    let live = true;
    const ctx = capture(target);
    void read(target, ctx, realm).then((r) => {
      if (!live || !alive(ctx)) return;
      // Never sent (refused before it left, or its context ended): nothing was asked, so nothing is offered.
      const asked = r.ok || (r.err.kind !== 'not_sent' && r.err.kind !== 'stale');
      setGot({ key, offered: asked && planOffered(r) });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the read's identity (computer, realm, account, generation)
  }, [key]);
  return got !== null && got.key === key && got.offered;
}
