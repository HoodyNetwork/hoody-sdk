// SourceGate: one waiting approval or question of a conversation as its card, answered through that conversation's own source. The
// conversation's view draws its cards with it (SessionView, web and terminal), and so does a host that shows one request of a
// conversation away from it (a Bot's Messages: the request of one of its tasks). One source, one answer: a decision taken on either
// card is the same decision, and both cards go with the request. What may be decided is the source's word (`can`), asked for this
// very request when the card is drawn and again at the press.
import { useContext } from 'react';
import { GateCard, type CardProps } from './GateCard';
import { chatGateKey, GateDraftKey, GateDrafts } from './gateDraft';
import { gateIdOf, isActive, type ActiveSource, type Answer, type ConversationSource, type ConvSnapshot, type GateEntry } from './source';
import { useStrings } from '../strings';
import { useApprovalHold } from './useApprovalHold';
import { useWhy } from './why';
import strings from './SessionView.strings.en.json';

/** Under a plain name the page-anatomy walk reads as a provider. */
const DraftKey = GateDraftKey.Provider;

export interface SourceGateProps {
  source: ConversationSource;
  /** The request, from `snap.gates`. */
  g: GateEntry;
  /** The source's snapshot this render reads. */
  snap: ConvSnapshot;
  /** The turn that asks is being stopped: its card takes no answer. */
  stopping: boolean;
  /** The host draws a Stop for this turn beside the card. */
  canStop: boolean;
  /** The person is typing elsewhere: the card does not take the keyboard. */
  typing: boolean;
  /** Whether a press counts now (useGateArm: not in the first moment after another card stood here). */
  armed: () => boolean;
  /** Counted up each time the person asks to go to this card (GateCard `asked`). Absent: the host's context says it. */
  asked?: number;
  /** Which of several requests this is (GateCard `place`). */
  place?: CardProps['place'];
  /** Sends an answer and keeps the typed words when the question was already answered (notUsed.ts). */
  onAnswer: (g: GateEntry, a: Answer) => void;
}

/** Draw one request of a conversation and answer it there. */
export function SourceGate({ source, g, snap, stopping, canStop, typing, armed, asked, place, onAnswer }: SourceGateProps) {
  const t = useStrings(strings);
  const why = useWhy();
  const drafts = useContext(GateDrafts);
  const holdOf = useApprovalHold(source);
  const active = isActive(source);
  const action = g.gate.kind === 'confirm' ? 'decide' : 'answer';
  // The capability is the one truth: a card whose action is refused cannot act, whatever else the card knows, and says why. It is
  // asked for this very card: another card's state never speaks for it.
  const cap = source.can(action, g.ref);
  // While the turn that asks is being stopped its card takes no answer; a Stop that failed or has no answer gives it back.
  // A helper's request outlives the turn: the Stop is not its own.
  const ending = stopping && !g.helper;
  const unavailable = !cap.ok ? why(cap) : ending ? t('sv.work.stopping') : undefined;
  // Checked again where the action is taken: the card may have been drawn before the facts changed.
  const may = (a: 'decide' | 'answer' | 'check') => active && source.can(a, g.ref).ok;
  const checkCap = source.can('check');
  // The attempt Stop tracking frees: the one there when the card is drawn (engine tok); the card asks first.
  const dismissTok = active ? (source as ActiveSource).canDismiss(g.ref) : false;
  // Another request is another card: nothing typed or ticked for one stands on the next.
  const id = gateIdOf(g);
  // The words not sent yet: in the host's store under the task's request, else in the one all chats share.
  const draftKey = drafts === null ? chatGateKey(source.ref, g.ref) : 'sid' in source.ref ? `task:${source.ref.sid}:${g.ref.id}:${g.ref.generation}` : '';
  return (
    <DraftKey value={draftKey}>
    <GateCard
      key={id}
      {...('sid' in source.ref ? { request: `${source.ref.sid}:${g.ref.id}:${g.ref.generation}` } : {})}
      gate={g.gate}
      declineRefused={g.declineRefused}
      answerRefused={g.answerRefused}
      pending={g.decision === 'sending'}
      unknown={g.decision === 'unknown'}
      gone={g.decision === 'unknown' && !!g.gone}
      sent={g.sent}
      addressing={g.addressing}
      held={g.held}
      helper={g.helper ? { name: g.helperName ?? '' } : false}
      unavailable={unavailable}
      passing={!cap.ok && cap.reason === 'loading'}
      hold={holdOf(cap)}
      canStop={canStop}
      typing={typing}
      {...(asked === undefined ? {} : { asked })}
      {...(place ? { place } : {})}
      onDecide={(choice, reason) => { if (!ending && armed() && may(action)) void (source as ActiveSource).decide(g.ref, { choice, reason }); }}
      onAnswer={(a) => { if (!ending && armed() && may(action)) onAnswer(g, a); }}
      onDecline={snap.facts.skipQuestion && action === 'answer' && snap.gates.length === 1 && !g.helper && may('answer') && source.can('followUp').ok
        ? (text) => (source as ActiveSource).send({ text, decline: g.ref })
        : undefined}
      onCheck={() => { if (may('check')) void (source as ActiveSource).check({ key: g.key, kind: 'decision' }); }}
      checkUnavailable={checkCap.ok ? undefined : why(checkCap)}
      onDismiss={dismissTok !== false ? () => { (source as ActiveSource).dismissDecision(g.ref, dismissTok); } : undefined}
      dismissAttempt={dismissTok !== false ? `${g.key}:${dismissTok}` : undefined}
    />
    </DraftKey>
  );
}
