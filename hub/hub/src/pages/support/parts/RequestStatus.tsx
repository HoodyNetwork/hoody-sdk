// The web thread's AttemptBanner includes its own inline status, tips and action rows. A small
// drawer takes the kit's three-line outcome instead. Support still owns every check and release.
import type { HeldAttempt } from '@core';
import { Band, LinkButton, OutcomeBanner, formatNumber, formatTime, useStrings } from '@kit';
import { useState } from 'react';
import { checkAgain, stopTracking, useStopping, type CheckHint } from '../data';
import { links } from '../links';
import { nearLimits, type Limits } from '../logic';
import strings from '../strings.en.json';

export function RequestAttempt({ held }: { held: HeldAttempt }) {
  const t = useStrings(strings);
  const [checking, setChecking] = useState(false);
  const [hint, setHint] = useState<CheckHint | null>(null);
  const dismissing = useStopping(held.id);
  const check = async () => {
    setChecking(true);
    try {
      setHint(await checkAgain(held));
    } finally {
      setChecking(false);
    }
  };
  const result = !hint ? null : hint.kind === 'match'
    ? t('send.match', { time: formatTime(hint.at) })
    : t(hint.kind === 'none' ? 'send.none' : hint.kind === 'noDraft' ? 'send.noDraft' : 'send.readFailed', { time: formatTime(hint.checkedAt) });
  return (
    <OutcomeBanner
      kind="pending"
      known={t('send.known')}
      checkLine={t('send.checkLine')}
      stopLine={t('send.stopLine')}
      result={result}
      onCheck={() => void check()}
      checking={checking}
      actions={hint?.kind === 'match' ? <LinkButton size="sm" href={links.ticket(hint.ticket)}>{t('send.matchLink')}</LinkButton> : undefined}
      attempt={held.incarnation}
      dismissing={dismissing}
      onDismiss={() => void stopTracking(held, { handOff: true })}
      /* noDetails: a held send is a stored attempt without a rejection */
    />
  );
}

/** Near a limit, one notice with the live counts. The server decides whether to accept the request. */
export function RequestLimits({ limits }: { limits: Limits | undefined }) {
  const t = useStrings(strings);
  if (!limits) return null;
  const items = nearLimits(limits).map((k) => {
    const row = limits[k]!;
    return t(`limits.short.${k}`, { used: formatNumber(row.used), max: formatNumber(row.max) });
  });
  return items.length ? <Band size="table">{t('limits.summary', { items: items.join(' · ') })}</Band> : null;
}
