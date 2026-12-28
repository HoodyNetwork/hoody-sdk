// The way on in the dock under a turn that stopped on the person's own plan (its sign-in ended, it is not on here, its program is too
// old for this chat): the AI page's own part (pages/ai/parts/PlanEnded.tsx), over the dock's chat. Which plan the chat runs on is asked
// of the agent once such a line shows, and never before.
import { agent, plan } from '@core';
import type { ConvSnapshot, SignInTurn } from '@kit';
import { signInKeyOf } from '@kit/agent/source';
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { targetOf, type AskEngine } from './engine';

/** The panel loads without the AI page's parts: this one comes when a turn stopped on a plan. */
const PlanEnded = lazy(() => import('../pages/ai/parts/PlanEnded').then((m) => ({ default: m.PlanEnded })));

/** What the agent said of one chat. `on`: the plan it runs on and its model's name, null for none (or when it could not be read). */
interface Said { chat: string; on: { member: plan.PlanMember; model: string } | null }

/** SessionView's `signIn` for the dock's chat: undefined while no turn stopped on a plan, and for a chat on no plan (the turn keeps its
 *  own Retry). Until the agent has said which, nothing is drawn: a Retry before the sign-in would fail the same way. */
export function useDockSignIn(eng: AskEngine | null, sid: string, snap: ConvSnapshot, onFill: (text: string) => void, onward: ReactNode): ((turn: SignInTurn) => ReactNode) | undefined {
  const stopped = eng !== null && sid !== '' && signInKeyOf(snap.blocks) !== null;
  const slot = eng?.slot;
  const project = slot?.project ?? '', computer = slot?.computer ?? '', server = slot?.server;
  // As the dock's own sign-in under a Not sent message has it (ModelChoice PlanRow): one job for both.
  const realm = eng?.realmUsed || slot?.realm || '';
  const target = useMemo(() => targetOf(project, computer, server), [project, computer, server]);
  const chat = `${project}|${computer}|${realm}|${sid}`;
  const [said, setSaid] = useState<Said | null>(null);
  useEffect(() => {
    if (!stopped || !eng) return undefined;
    let live = true;
    const tell = (on: Said['on']) => { if (live) setSaid({ chat, on }); };
    void agent.readLive(agent.liveApi(target, realm), sid).then(async (r) => {
      const on = r.stale ? undefined : r.live?.fixed.backend;
      if (on === 'claude_code') return tell({ member: 'claude', model: plan.planModelName(r.live?.model ?? plan.planSpec('claude', '')) });
      if (on !== 'antigravity') return tell(null);
      const spec = r.live?.agyModel ?? plan.planSpec('antigravity', '');
      const id = plan.planModelOf(spec)?.model;
      const models = await eng.plans().then((p) => p.agy.info?.models, () => undefined);
      return tell({ member: 'antigravity', model: plan.planModelName(spec, models?.find((m) => m.id === id)?.label ?? '') });
    }).catch(() => tell(null));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chat` names the target, the realm and the chat
  }, [eng, chat, stopped]);
  if (!stopped) return undefined;
  if (said?.chat !== chat) return () => null;
  const { on } = said;
  if (on === null) return undefined;
  return (turn) => (
    <Suspense fallback={null}>
      <PlanEnded member={on.member} target={target} realm={realm} computer={slot?.name ?? ''} model={on.model} turn={turn} onFill={onFill} onward={onward} />
    </Suspense>
  );
}
