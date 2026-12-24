// useApprovalHold: what a card says in a Strict chat while this page does not hold the chat's approvals, and the way to get them.
// The agent takes such a decision only from the page that holds them. The page asks for them by itself when a card comes; another
// window that has them keeps them until it lets go or its time runs out, so Take over can also answer "still held".
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ApproverPhase } from './approver-types';
import { useApproverWords } from './approver-words';
import type { Capability } from './capability';
import { isActive, type ConversationSource } from './source';

export interface ApprovalHold {
  /** Why nothing can be decided here yet. */
  text: string;
  /** Ask for the approvals; absent while the page is already getting them. */
  take?: { label: string; busy: boolean; onPress: () => void };
}

/** The hold as its `phase` says it. `take`: asks for the approvals and answers whether this page holds them now; a new one is
 *  another chat's, so an earlier answer no longer counts. */
export function useHoldWords(phase: ApproverPhase, take: (() => Promise<boolean>) | undefined): ApprovalHold | undefined {
  const words = useApproverWords();
  const [ask, setAsk] = useState<'none' | 'asking' | 'still'>('none');
  const shown = useRef(take);
  useEffect(() => {
    shown.current = take;
    setAsk('none');
    return () => { shown.current = undefined; };
  }, [take]);
  const press = useCallback(() => {
    if (!take) return;
    setAsk('asking');
    const done = (held: boolean) => { if (shown.current === take) setAsk(held ? 'none' : 'still'); };
    take().then(done, () => done(false));
  }, [take]);
  // Once the page holds them, an earlier "still held" is over: the next card's hold is told afresh.
  useEffect(() => { if (phase === 'held') setAsk('none'); }, [phase]);
  if (!take || phase === 'held') return undefined;
  const busy = ask === 'asking';
  if (phase === 'acquiring') return { text: words.taking(), ...(busy ? { take: { label: words.takeOver(), busy, onPress: press } } : {}) };
  const text = phase === 'elsewhere' ? (ask === 'still' ? words.stillHeld() : words.elsewhere()) : phase === 'expired' ? words.expired() : words.required();
  return { text, take: { label: words.takeOver(), busy, onPress: press } };
}

/** The refusal is the missing lease alone: any other missing prerequisite has its own words. */
const wantsHold = (c: Capability): boolean =>
  !c.ok && (c.reason === 'approver_elsewhere' || (c.reason === 'prerequisites' && c.missing?.length === 1 && c.missing[0] === 'approver'));

/** For the host that draws a source's cards: the hold for a refused card, or undefined when the refusal is another one. */
export function useApprovalHold(source: ConversationSource): (c: Capability) => ApprovalHold | undefined {
  const approvals = isActive(source) ? source.approvals : undefined;
  const phase = useSyncExternalStore(source.subscribe, () => approvals?.phase() ?? 'none');
  const hold = useHoldWords(phase, approvals?.take);
  return (c) => (wantsHold(c) ? hold : undefined);
}
