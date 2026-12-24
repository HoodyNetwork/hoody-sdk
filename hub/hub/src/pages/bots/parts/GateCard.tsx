// "Waiting for you": one approval or question from the Bot: at the end of the Activity thread, directly above the chat box;
// pinned between the header and the tabs on the other tabs (and on the Board tile). The host's alert hint is its last line. It is the kit GateCard through the Bots adapter (model-adapters.ts gateViewOf, gateShowOf): Allow once [Y] and
// Deny [N] with Add a reason, or the question's answer; never a session choice, since a decision covers one call
// (remember: false). A decision is sent once; a lost answer is the card's "may have gone through" with Check again,
// which only reads back, never a second send. The card never takes focus by itself: the page owns that rule.
import { DecidedLine, focusCard, GateCard as KitGateCard, OutcomeBanner, useStrings, type GateChoice } from '@kit';
import { forwardRef, useState, type ReactNode } from 'react';
import { heldAttempt, type BotView, type Change } from '../data';
import { decisionWasOurs, gateStateOf } from '../logic';
import { gateShowOf, gateViewOf, type GateSent } from '../model-adapters';
import strings from '../strings.en.json';
import s from './pane.module.css';

// The kit's rule (focusCard): the answer field, else the card itself, where typed words decide nothing; never Allow once or
// Deny. Scrolled into view: the card may sit off screen.
export function focusGate(wrap: HTMLElement): void {
  focusCard(wrap, 'field', true);
}

interface Props {
  bot: BotView;
  change: Change<{ replayed: boolean }, { approve: boolean; reason?: string; answer?: string }>;
  /** The decision sent, held by the host when the card can remount (the Bot page moves it between tabs); else the card's own. */
  sent?: GateSent | null;
  onSent?: (v: GateSent) => void;
  /** Whether an answer counts now (kit useGateArm: not in the first moment after another gate's card); without it, always. */
  armed?: () => boolean;
  /** The alert hint (NotifyHint): the card's last line. */
  hint?: ReactNode;
  /** Why the card cannot be answered now (the browser is offline, the turn that asks is being stopped): its choices wait. */
  unavailable?: string | undefined;
}

export const GateCard = forwardRef<HTMLDivElement, Props>(function GateCard({ bot, change, sent: heldSent, onSent, armed, hint, unavailable }, ref) {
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
    setSent(what);
    void change.run(v);
  };
  const onDecide = (c: GateChoice, reason?: string) => {
    if (c === 'deny') send('deny', reason ? { approve: false, reason } : { approve: false });
    else send('once', { approve: true });
  };
  const onAnswer = (a: string | Record<string, string>) => {
    if (typeof a === 'string') send('answer', { approve: true, answer: a });
  };
  if (show.k === 'decided') {
    return (
      <div ref={ref} className={s.gate} data-gate-wrap="">
        <DecidedLine d={{ kind: show.kind, tool: '', text: '' }} />
        {hint}
      </div>
    );
  }
  const unknown = show.k === 'unknown';
  return (
    <div ref={ref} className={s.gate} data-gate-wrap="">
      <KitGateCard
        gate={gateViewOf(gate)}
        pending={!unknown && busy}
        unknown={unknown}
        sent={sent === 'answer' || sent === null ? undefined : sent}
        typing
        onDecide={onDecide}
        onAnswer={onAnswer}
        onCheck={() => void change.readBack()}
        onDismiss={() => change.dismiss()}
        // The Stop question belongs to the sends held now: another send held in their place drops it.
        dismissAttempt={heldAttempt(change)}
        // Why this call asks: the card's own line, beside what the decision covers. It also says Allow everything covers the
        // Bot's tasks only, so a Bot that asks with it on is not a contradiction.
        why={gate.type === 'confirm' ? t('allow.gateWhy') : undefined}
        {...(unavailable ? { unavailable } : {})}
      />
      {show.k === 'open' && show.failed && <OutcomeBanner kind="failed" title={t('gate.failed')} />}
      {hint}
    </div>
  );
});
