// "Waiting for you": one approval or question from the Bot: at the end of the Messages thread, directly above the chat box, and nowhere
// else (the other tabs name it in one line, BotPane; a Board tile too, tile.tsx). It names the Bot that asks (kit GateAsker), so it reads
// who, what, the call, the choices. It is the kit GateCard through the Bots adapter (model-adapters.ts gateViewOf, gateShowOf): Allow once [Y] and
// Deny [N] with Add a reason, or the question's answer; never a session choice, since a decision covers one call
// (remember: false). A decision is sent once; a lost answer is the card's "may have gone through" with Check again,
// which only reads back, never a second send. The card never takes focus by itself: the page owns that rule.
import { DecidedLine, focusCard, GateAsker, GateCard as KitGateCard, OutcomeBanner, useStrings, type Answer, type GateAskerView, type GateChoice, type GatePart, type GateView } from '@kit';
import { hostEnv } from '@core';
import { forwardRef, useState } from 'react';
import { heldAttempt, messageWaitsKey, type BotView, type Change } from '../data';
import { gateReadOf, type GateRead } from '../gateWhole';
import { activityBotName, ANSWER_NOT_USED, decisionWasOurs, gateStateOf, plainLine, scrubSecrets } from '../logic';
import { gateShowOf, gateViewOf, type GateSent } from '../model-adapters';
import strings from '../strings.en.json';
import { ownFocus } from './activityScroll';
import s from './pane.module.css';

// The kit's rule (focusCard): the answer field, else the card itself, where typed words decide nothing; never Allow once or
// Deny. Scrolled into view: the card may sit off screen. Not in the browser's thread, which has put the card itself (from its start
// when it is tall, ActivityTab.tsx toLatest): the focus's own scroll could move on to its buttons.
export function focusGate(wrap: HTMLElement): void {
  ownFocus(() => focusCard(wrap, 'field', !(hostEnv().browserPage === true && wrap.closest('[data-card-end]'))));
}

/** The kit's provider under a plain name the page-anatomy walk reads as one. */
const AskerProvider = GateAsker.Provider;

interface Props {
  bot: BotView;
  change: Change<{ replayed: boolean }, { approve: boolean; reason?: string; answer?: string }>;
  /** The decision sent, held by the host when the card can remount (the Bot page moves it between tabs); else the card's own. */
  sent?: GateSent | null;
  onSent?: (v: GateSent) => void;
  /** Whether an answer counts now (kit useGateArm: not in the first moment after another gate's card); without it, always. */
  armed?: () => boolean;
  /** Why the card cannot be answered now (the browser is offline, the turn that asks is being stopped): its choices wait. */
  unavailable?: string | undefined;
  /** The question had taken another answer: the host keeps this one (KeptAnswer), since the card goes with its question. */
  onNotUsed?: (answer: string) => void;
  /** The whole call, read from the Bot's session (data.ts useGateWhole), and the read again. Without it the card has the Bot's
   *  own read alone: its whole text can be allowed, its line never. */
  whole?: { read: GateRead; again: () => void } | undefined;
  /** Open the Bot's own conversation, where the whole call stands too. Absent: the page has no way there. */
  onOpen?: (() => void) | undefined;
  /** Counted up each time the person asks to go to the card (Show, the page's `w`): what focusGate is to a browser, for a terminal. */
  asked?: number;
  /** Which of several waiting requests this is, and the ways to the others. Absent: the only one. */
  place?: GateAskerView['place'] | undefined;
}

/** A decision on the Bot's approval and what the Bot does now: in the card's place, and in the thread once the card is gone
 *  (gate-sent.ts useDecided). A Deny that was sent with a reason says that reason instead (`botKey`: whose). */
export function Decision({ kind, botKey }: { kind: 'once' | 'deny'; botKey: string }) {
  const t = useStrings(strings);
  const reason = kind === 'deny' ? denied.get(botKey) : undefined;
  return <DecidedLine d={{ kind, tool: '', text: '' }} next={reason ? plainLine(scrubSecrets(reason), 200) : t(kind === 'once' ? 'gate.next.once' : 'gate.next.deny')} />;
}

/** The reason of the last Deny sent from this page, by Bot: the card that took it goes before the line that says it. In memory only. */
const denied = new Map<string, string>();

const nothing = () => {};
/** What the person typed for a question that was already answered, in the place of its card until they close it. It sends nothing. */
export const KeptAnswer = forwardRef<HTMLDivElement, { gate: GateView; answer: Answer; onClose: () => void }>(function KeptAnswer({ gate, answer, onClose }, ref) {
  return (
    <div ref={ref} className={s.gate} data-gate-wrap="">
      <KitGateCard gate={gate} pending={false} unknown={false} typing onDecide={nothing} onAnswer={nothing} onCheck={nothing} notUsed={{ answer, onClose }} />
    </div>
  );
});

export const GateCard = forwardRef<HTMLDivElement, Props>(function GateCard({ bot, change, sent: heldSent, onSent, armed, unavailable, onNotUsed, whole, onOpen, asked = 0, place }, ref) {
  const t = useStrings(strings);
  const gate = bot.gate;
  const [ownSent, setOwnSent] = useState<GateSent | null>(null);
  const sent = onSent ? (heldSent ?? null) : ownSent;
  const setSent = onSent ?? setOwnSent;
  if (!gate) return null;
  const show = gateShowOf(gateStateOf(change.outcome, change.code, sent !== null), sent, decisionWasOurs(change.details, change.idem));
  const busy = show.k !== 'open' || show.sending || change.running;
  const send = (what: GateSent, v: { approve: boolean; reason?: string; answer?: string }) => {
    // A press that was already on its way when the choices were locked (a Stop confirmed, the browser offline) counts no more.
    if (busy || unavailable || armed?.() === false) return;
    if (what === 'deny' && v.reason) denied.set(bot.key, v.reason);
    else denied.delete(bot.key);
    setSent(what);
    void change.run(v).then((r) => {
      if (v.answer !== undefined && r.outcome === 'failed' && r.code === ANSWER_NOT_USED) onNotUsed?.(v.answer);
    });
  };
  // The Bot's line is one line of the call, at most 300 characters. Nothing is allowed from the line alone: not while the whole call
  // is on its way, and not when it could not be read. Deny never waits for it, and a question has no call.
  const read: GateRead | null = gate.type === 'confirm' ? (whole?.read ?? gateReadOf(gate, { loading: false })) : null;
  const open = onOpen ? [{ label: t('task.view.openAI'), onPress: onOpen }] : [];
  const again = whole ? [{ label: t('voice.tryAgain'), onPress: whole.again }] : [];
  const part: GatePart | undefined = read?.k === 'loading' ? { text: t('gate.whole.loading') }
    : read?.k === 'beginning' ? { text: t('gate.whole.beginning'), cut: true, ways: [...again, ...open] }
    : read?.k === 'unread' ? { text: t('gate.whole.unread'), cut: true, ways: [...again, ...open] }
    : read?.k === 'other' ? { text: t('gate.whole.other'), cut: true, ways: open }
    : undefined;
  const onDecide = (c: GateChoice, reason?: string) => {
    if (c === 'deny') send('deny', reason ? { approve: false, reason } : { approve: false });
    else if (!part) send('once', { approve: true });
  };
  const onAnswer = (a: Answer) => {
    if (typeof a === 'string') send('answer', { approve: true, answer: a });
  };
  if (show.k === 'decided') {
    return (
      <div ref={ref} className={s.gate} data-gate-wrap="">
        {gate.type === 'confirm' && (show.kind === 'once' || show.kind === 'deny') ? <Decision kind={show.kind} botKey={bot.key} /> : <DecidedLine d={{ kind: show.kind, tool: '', text: '' }} />}
      </div>
    );
  }
  const unknown = show.k === 'unknown';
  return (
    <div ref={ref} className={s.gate} data-gate-wrap="" data-gate-waits="" data-gate-reads={read?.k === 'loading' && !unknown && !busy && !unavailable ? '' : undefined}>
      {/* Why this call asks stands behind the card's "Why am I asked?". It also says Allow everything covers the Bot's tasks only, so a
          Bot that asks with it on is not a contradiction. */}
      <AskerProvider value={{ name: activityBotName(bot), why: t('allow.gateWhy'), ...(place ? { place } : {}) }}>
      <KitGateCard
        // With its words: a conversation started anew counts from 1 again, so the number alone may be another one's.
        request={`${bot.key}:${gate.id}:${gate.generation}:${gate.summary}`}
        gate={gateViewOf(gate, read ?? undefined)}
        {...(part ? { part } : {})}
        pending={!unknown && busy}
        unknown={unknown}
        sent={sent === 'answer' || sent === null ? undefined : sent}
        asked={asked}
        typing
        onDecide={onDecide}
        onAnswer={onAnswer}
        onCheck={() => void change.readBack()}
        onDismiss={() => change.dismiss()}
        // The Stop question belongs to the sends held now: another send held in their place drops it.
        dismissAttempt={heldAttempt(change)}
        waits={gate.messageWaits ? t(messageWaitsKey(gate.messageWaits)) : undefined}
        {...(unavailable ? { unavailable } : {})}
      />
      </AskerProvider>
      {show.k === 'open' && show.failed && <OutcomeBanner kind="failed" title={t('gate.failed')} />}
    </div>
  );
});
