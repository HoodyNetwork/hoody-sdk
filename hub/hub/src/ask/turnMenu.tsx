// The Ask column's menu on a finished reply: the kit's one TurnMenu with this engine's Fork item (a keyed create that branches from the turn,
// engine.fork). The kit's tables decide whether Fork is offered (forkGate, the same one the activated source uses);
// the engine decides what it came to. The new chat is opened ONLY for an `opened` outcome, through the AI tab's chat link.
import { useEffect, useMemo, useRef, useState } from 'react';
import { can, continueOnHoodyItems, forkGate, forkItems, turnMenuOf, type CapFacts, type ForkHost, type ForkOutcome, type TurnItems } from '@kit';
import type { TurnMenu } from '@kit/agent/SessionView';
import { forkOutcome } from './active';
import type { AskEngine, Snapshot } from './engine';
import { forkViews, useForkFaq } from './forkBand';
import * as C from './conv';
import { useOpenChat, useShowForks } from './links';
import { ON_HOODY_CAP } from './fork';
import { capOn, failureKey } from './logic';
import { factsOf } from './source';

/** The facts the table judges: this conversation, writable, with the journal the engine reports (Fork needs no more). */
function factsFor(eng: AskEngine, snap: Snapshot): CapFacts {
  const journal = eng.activation().journal;
  return { ...factsOf(snap), mode: 'active', prereq: { journal, recovery: journal, attachment: true, approver: 'notNeeded' } };
}

/** This conversation as the kit's fork items need it: the engine forks, checks and lists; the new chat opens on the AI tab. */
function useForkHost(eng: AskEngine, snap: Snapshot): ForkHost {
  const open = useOpenChat();
  const showForks = useShowForks();
  const faq = useForkFaq();
  const live = useRef({ snap, open, showForks, faq });
  live.current = { snap, open, showForks, faq };
  return useMemo(() => ({
    source: () => ({
      can: (a) => can(a, factsFor(eng, live.current.snap)),
      fork: async (o): Promise<ForkOutcome> => forkGate(factsFor(eng, live.current.snap)) ?? forkOutcome(await eng.fork(o ? { turn: o.turn, ...(o.pin !== undefined ? { pin: o.pin } : {}) } : null)),
      continueOnHoody: async (): Promise<ForkOutcome> => forkGate(factsFor(eng, live.current.snap)) ?? forkOutcome(await eng.fork(null, 'llm')),
      checkFork: async (k1): Promise<ForkOutcome> => forkOutcome(await eng.checkFork(k1)),
      forks: () => forkViews(eng),
    }),
    open: (sid) => { const ref = eng.chatRefOf(sid); return ref ? live.current.open({ ...ref, id: eng.slot.computer }) : false; },
    showForks: () => { live.current.showForks(); },
    get faq() { return live.current.faq; },
  }), [eng]);
}

/** Provides the actions available on a finished Ask turn. */
export function useAskTurnMenu(eng: AskEngine, snap: Snapshot): TurnMenu {
  const host = useForkHost(eng, snap);
  return useMemo(() => turnMenuOf(forkItems(host)), [host]);
}

/** The newest turn met its model's limit: nothing was sent after the failure that says so (as the kit's limitKeyOf). */
function metLimit(snap: Snapshot): boolean {
  const last = C.blocks(snap.conv, 0).findLast((b) => b.k === 'user' || b.k === 'error' || (b.k === 'outcome' && b.state === 'failed'));
  return !!last && (last.k === 'error' || last.k === 'outcome') && failureKey(last.code) === 'ask.rateLimited';
}

/** Continue on Hoody for a conversation whose newest turn met its model's limit; undefined while it did not, on an agent that does not name
 *  the feature, and for a conversation that already runs on a Hoody model (asked of the agent once such a line shows). */
export function useAskContinue(eng: AskEngine, snap: Snapshot): (() => TurnItems) | undefined {
  const limited = capOn(snap.version, ON_HOODY_CAP) && metLimit(snap);
  const host = useForkHost(eng, snap);
  // One engine shows one conversation after another: the answer counts for the one it was asked about.
  const rec = eng.record, chat = rec?.s ? `${rec.r}|${rec.s}` : '';
  const [other, setOther] = useState<{ eng: AskEngine; chat: string } | null>(null);
  useEffect(() => {
    if (!limited || !chat) return;
    let on = true;
    void eng.onOtherPlan().then((yes) => { if (on) setOther(yes ? { eng, chat } : null); });
    return () => { on = false; };
  }, [eng, chat, limited]);
  const use = useMemo(() => continueOnHoodyItems(host), [host]);
  return limited && other !== null && other.eng === eng && other.chat === chat ? use : undefined;
}
