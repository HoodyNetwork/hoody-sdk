// One held send of the Support page: the kit's pending banner with its three fixed lines, Check again (reads only: a
// possible match is a hint shown in the banner and settles nothing) and the kit's warned Stop tracking. It never says
// failed and never offers to send again.
import { Button, LinkButton, OutcomeBanner, formatTime, useStrings } from '@kit';
export { answerOwed } from './Attempt.pure';
import type { HeldAttempt } from '@core';
import { useEffect, useState } from 'react';
import { checkAgain, stopTracking, useStopping, type CheckHint } from '../data';
import { links } from '../links';
import strings from '../strings.en.json';

// The check's time in the Hub language (kit formatTime: "—" for a time that does not read).
const clock = (ms: number | string): string => formatTime(ms);

/** One held attempt's banner. Its Stop tracking hands the held draft to the form of its lock once storage confirms
 *  (data useReleasedDraft), so what the locked fields showed stays in them once they unlock, even in a box mounted since. */
export function AttemptBanner({ held, onShowMessage }: { held: HeldAttempt; onShowMessage?: (messageId: string) => void }) {
  const t = useStrings(strings);
  const [checking, setChecking] = useState(false);
  const [hint, setHint] = useState<CheckHint | null>(null);
  // A possible match of a reply is a message of the thread on screen: it is brought into view as the result shows (in a
  // short terminal the banner and the reply box would otherwise hide what the banner talks about), and Show the message
  // brings it back; Open it would only open the ticket already open. A new ticket's match is another ticket: Open it.
  const here = hint?.kind === 'match' && hint.message !== undefined && onShowMessage ? hint.message : null;
  useEffect(() => {
    if (here !== null) onShowMessage?.(here);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per result
  }, [hint]);
  const dismissing = useStopping(held.id);
  const check = async () => {
    setChecking(true);
    try {
      setHint(await checkAgain(held));
    } finally {
      setChecking(false);
    }
  };
  // After a Check again its result is a line of its own under the line saying what Check again does (both stay, and
  // "what we know" too, since a result settles nothing); the kit reads a new result aloud. A possible match adds one
  // link beside the banner's own buttons.
  const found = !hint
    ? null
    : hint.kind === 'match'
      ? t('send.match', { time: clock(hint.at) })
      : hint.kind === 'none'
        ? t('send.none', { time: clock(hint.checkedAt) })
        : hint.kind === 'noDraft'
          ? t('send.noDraft', { time: clock(hint.checkedAt) })
          : t('send.readFailed', { time: clock(hint.checkedAt) });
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
