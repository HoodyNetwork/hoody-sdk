// One held send of the Support page: Check again (reads only: a possible match is a hint and settles nothing) and the
// warned Stop tracking bound to the hold's incarnation. Never says failed and never offers to send again.
// On the web this renders as a compact unframed pending block with one status line, details in an info tip, and actions
// in a single row underneath (no hazard-striped box wedged into the reply footer). On the terminal it uses OutcomeBanner.
import { Button, ConfirmDialog, InfoTip, LinkButton, OutcomeBanner, Row, RowNote, SignText, Stack, StatusPill, formatTime, useStopQuestion, useStrings } from '@kit';
export { answerOwed } from './Attempt.pure';
import { hostEnv, type HeldAttempt } from '@core';
import { useEffect, useState } from 'react';
import { checkAgain, draftOf, stopTracking, useStopping, type CheckHint } from '../data';
import { links } from '../links';
import strings from '../strings.en.json';
import s from './parts.module.css';

// The check's time in the Hub language (kit formatTime: "—" for a time that does not read).
const clock = (ms: number | string): string => formatTime(ms);

/** One held attempt's pending state. Its Stop tracking hands the held draft to the form of its lock once storage
 *  confirms (data useReleasedDraft), so what the locked fields showed stays in them once they unlock. */
export function AttemptBanner({
  held,
  onShowMessage,
  showDraft = false,
}: {
  held: HeldAttempt;
  onShowMessage?: (messageId: string) => void;
  /** On web threads, show the unconfirmed message text above the status line. */
  showDraft?: boolean;
}) {
  const t = useStrings(strings);
  const isBrowser = hostEnv().browserPage === true;
  const [checking, setChecking] = useState(false);
  const [hint, setHint] = useState<CheckHint | null>(null);
  // A possible match of a reply is a message of the thread on screen: it is brought into view as the result shows, and
  // Show the message brings it back; Open it would only open the ticket already open. A new ticket's match is another ticket.
  const here = hint?.kind === 'match' && hint.message !== undefined && onShowMessage ? hint.message : null;
  useEffect(() => {
    if (here !== null) onShowMessage?.(here);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per result
  }, [hint]);
  const dismissing = useStopping(held.id);
  const question = useStopQuestion(held.incarnation, true);
  const check = async () => {
    setChecking(true);
    try {
      setHint(await checkAgain(held));
    } finally {
      setChecking(false);
    }
  };
  const found = !hint
    ? null
    : hint.kind === 'match'
      ? t('send.match', { time: clock(hint.at) })
      : hint.kind === 'none'
        ? t('send.none', { time: clock(hint.checkedAt) })
        : hint.kind === 'noDraft'
          ? t('send.noDraft', { time: clock(hint.checkedAt) })
          : t('send.readFailed', { time: clock(hint.checkedAt) });
  if (!isBrowser) {
    return (
      <OutcomeBanner
        kind="pending"
        known={t('send.known')}
        checkLine={t('send.checkLine')}
        result={found}
        stopLine={t('send.stopLine')}
        onCheck={() => void check()}
        checking={checking}
        actions={
          here !== null ? (
            <Button size="sm" onPress={() => onShowMessage?.(here)}>
              {t('send.showMessage')}
            </Button>
          ) : hint?.kind === 'match' ? (
            <LinkButton size="sm" href={links.ticket(hint.ticket)}>{t('send.matchLink')}</LinkButton>
          ) : undefined
        }
        dismissing={dismissing}
        attempt={held.incarnation}
        onDismiss={() => void stopTracking(held, { handOff: true })}
        /* noDetails: a held attempt is read from storage (another tab, a reload); no rejection travels with it */
      />
    );
  }
  const draftBody = showDraft ? draftOf(held.id)?.body : undefined;
  return (
    <div data-outcome="pending" role="alert" /* role: inline unconfirmed-reply state, drawn in the thread */ {...(draftBody ? { className: `${s.message} ${s.held}` } : {})}>
      <Stack gap={2}>
        {/* In the thread it is a message of yours like the ones above it, its edge dashed until it is confirmed. */}
        {draftBody && (
          <>
            <div className={s.messageHead}>
              <span className={s.author}><SignText sign={{ pixel: 'account' }}>{t('from.you')}</SignText></span>
              <StatusPill dot tone="warn">{t('send.notConfirmed')}</StatusPill>
            </div>
            <div className={s.body} data-support-text="">{draftBody}</div>
          </>
        )}
        {!draftBody && <StatusPill dot tone="warn">{t('send.notConfirmed')}</StatusPill>}
        {/* The "i" stays beside its sentence, never on a line of its own. */}
        <Row gap={2} align="center">
          <RowNote>{t('send.known')}</RowNote>
          <InfoTip text={t('send.checkStopTip')} subject={t('send.tipSubject')} />
        </Row>
        <span role="status" /* role: live announcement of Check again readback result */ data-outcome-result="">
          {found ? <RowNote>{found}</RowNote> : null}
        </span>
        <Row gap={2} wrap align="center">
          <Button size="sm" onPress={() => void check()} busy={checking}>
            {t('send.checkAction')}
          </Button>
          {here !== null ? (
            <Button size="sm" variant="ghost" onPress={() => onShowMessage?.(here)}>
              {t('send.showMessage')}
            </Button>
          ) : hint?.kind === 'match' ? (
            <LinkButton size="sm" href={links.ticket(hint.ticket)}>
              {t('send.matchLink')}
            </LinkButton>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            busy={dismissing}
            onPress={() => question.ask(() => void stopTracking(held, { handOff: true }))}
          >
            {t('send.stopAction')}
          </Button>
        </Row>
      </Stack>
      <ConfirmDialog
        overlayId="support-stop-tracking"
        sign="headset"
        isOpen={question.open}
        onOpenChange={(o) => !o && question.close()}
        title={t('send.stopTitle')}
        body={t('send.stopBody')}
        confirmLabel={t('send.stopConfirm')}
        onConfirm={question.confirm}
      />
    </div>
  );
}
