// HeldBand in the terminal: the warn Band in its one-line look, held (the pending mark ◷), with Check again (busy
// until the read settles) and, for the page's own hold, Stop tracking, which asks first. `readOnly`: another sender's
// hold, so no Stop tracking and the sentence saying where it is settled. The last check's note is a muted line under
// the band. The question keeps the Stop tracking the band had when it was opened.
import { useState } from 'react';
import type * as Web from './HeldBand';
import { Button } from '../controls/Button';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStrings } from '../strings';
import strings from '../strings.en.json';
import { Box, Text } from '../../term/prim';
import { Band } from './Band';
import { runCheck } from './runCheck';
import { useStopQuestion } from './stopQuestion';

export type { HeldBandProps } from './HeldBand';

/** Terminal HeldBand — offer safe recovery while a change’s outcome is unknown. */
export const HeldBand: typeof Web.HeldBand = ({ text, readOnly, onCheck, onDismiss, overlayId, dismissTitle, dismissBody, dismissGo, elsewhere, note, inFlight = false, attempt, dismissOnly = false }) => {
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
    <Box dir="column" shrink={0}>
      <Band
        tone="warn"
        size="table"
        held
        actions={
          <>
            {dismissOnly && !readOnly ? null : <Button size="sm" busy={checking} {...wait} onPress={() => { setChecking(true); runCheck(onCheck, () => setChecking(false)); }}>{t('outcome.pending.check')}</Button>}
            {readOnly ? null : <Button size="sm" variant="ghost" {...wait} onPress={() => question.ask(onDismiss)}>{t('held.dismiss')}</Button>}
          </>
        }
      >
        {readOnly && elsewhere !== null ? `${text} ${elsewhere ?? t('held.elsewhere')}` : text}
      </Band>
      {/* Under the sentence, past the band's mark. */}
      {note ? <Box dir="row" shrink={0} pad={{ left: 2 }}><Text colour="muted">{note}</Text></Box> : null}
      <ConfirmDialog
        overlayId={overlayId}
        isOpen={question.open}
        onOpenChange={(o) => !o && question.close()}
        title={dismissTitle ?? t('held.dismissTitle')}
        body={dismissBody ?? t('held.dismissBody')}
        confirmLabel={dismissGo ?? t('held.dismissGo')}
        onConfirm={question.confirm}
      />
    </Box>
  );
};
