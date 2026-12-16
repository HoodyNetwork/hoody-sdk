// HeldBand: a change that may have gone through, as one warn Band with Check again (reads only; none with
// `dismissOnly`, where no read can tell) and a warned Stop tracking of exactly the hold it shows. It is the kit's pending look and words: OutcomeBanner's pending state draws
// the same two controls and asks the same question. Use it for a held write a page tracks; use OutcomeBanner or the
// Outcome line for the result of an action the person just took. `readOnly`: another sender's hold, which only that sender can settle: no Stop
// tracking, and the band says where it is settled. The question keeps the Stop tracking the band had when it was
// opened (never a later send that took its place), and with `attempt` named it closes when another hold takes the
// band's place. Words default to the kit's; a page may name its own question.
import { useState } from 'react';
import { Button } from '../controls/Button';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStrings } from '../strings';
import { Band } from './Band';
import strings from '../strings.en.json';
import bs from './Band.module.css';
import { runCheck } from './runCheck';
import { useStopQuestion } from './stopQuestion';

export interface HeldBandProps {
  /** The sentence naming the change that may have gone through. */
  text: string;
  /** Another sender's hold: only Check again, and the `elsewhere` sentence after the text. */
  readOnly: boolean;
  /** Reads the state again; the button is busy until it settles. */
  onCheck: () => unknown;
  /** Stops tracking exactly this hold, after the question. */
  onDismiss: () => unknown;
  /** The question's overlay name (layout.overlayId), the page's own. */
  overlayId: string;
  /** The question's words, where a page has its own (each defaults to the kit's). */
  dismissTitle?: string;
  /** Explanation shown before tracking stops. */
  dismissBody?: string;
  /** Wording of the action to stop tracking. */
  dismissGo?: string;
  /** The read-only sentence (defaults to the kit's); null: none, the text says it all. */
  elsewhere?: string | null;
  /** What the last check said while the hold stays ("Not in the list yet."): one polite line under the text, kept until
   *  the page passes another. */
  note?: string;
  /** The send of this hold is still out: both actions stay focusable, say so, and do nothing until it answers. */
  inFlight?: boolean;
  /** The identity of the hold shown, compared with Object.is: its hold token (a runner's `hold`, a held row's `hold`
   *  or id), never an object rebuilt each render. An open "Stop tracking this?" belongs to the hold it was opened for:
   *  when another hold takes the band's place the question closes and its confirm runs nothing (AGENTS.md "Attempts
   *  bind to their target"). A band whose `key` carries the hold is bound that way and needs none. */
  attempt?: unknown;
  /** No answer the API gives can tell whether this change happened (AGENTS.md unknown-outcome exception): no Check again, which
   *  could only show the same "may have gone through"; the text says so, and the warned Stop tracking is the end. A
   *  read-only band (no Stop tracking of its own) keeps Check again, so a band never shows no action at all. */
  dismissOnly?: boolean;
}

/** Offer safe recovery while a change’s outcome is unknown. */
export function HeldBand({ text, readOnly, onCheck, onDismiss, overlayId, dismissTitle, dismissBody, dismissGo, elsewhere, note, inFlight = false, attempt, dismissOnly = false }: HeldBandProps) {
  const t = useStrings(strings);
  const [checking, setChecking] = useState(false);
  // A question whose Stop tracking went away (the hold became another sender's) is dropped, not just hidden: it
  // never comes back when the band is its own again.
  // So is one asked before this hold's send went out again (inFlight): Stop tracking does nothing while it is out.
  // And so is one whose hold another took the place of (`attempt`): its confirm runs nothing (stopQuestion.ts, the
  // rule OutcomeBanner's question follows too).
  const question = useStopQuestion(attempt, !readOnly && !inFlight);
  const wait = inFlight ? { isDisabled: true, disabledReason: t('held.inFlight') } : {};
  return (
    <>
      <Band
        tone="warn"
        size="table"
        held
        className={bs.held}
        /* noDetails: a held send has no answer, so no rejection to show; the text names the change */
        actions={
          <>
            {dismissOnly && !readOnly ? null : <Button size="sm" variant="ghost" busy={checking} {...wait} onPress={() => { setChecking(true); runCheck(onCheck, () => setChecking(false)); }}>{t('outcome.pending.check')}</Button>}
            {readOnly ? null : <Button size="sm" variant="ghost" {...wait} onPress={() => question.ask(onDismiss)}>{t('held.dismiss')}</Button>}
          </>
        }
      >
        {readOnly && elsewhere !== null ? `${text} ${elsewhere ?? t('held.elsewhere')}` : text}
        {note ? (
          <span className={bs.heldNote} aria-live="polite" data-held-note="">
            {note}
          </span>
        ) : null}
      </Band>
      <ConfirmDialog
        overlayId={overlayId}
        isOpen={question.open}
        onOpenChange={(o) => !o && question.close()}
        title={dismissTitle ?? t('held.dismissTitle')}
        body={dismissBody ?? t('held.dismissBody')}
        confirmLabel={dismissGo ?? t('held.dismissGo')}
        onConfirm={question.confirm}
      />
    </>
  );
}
