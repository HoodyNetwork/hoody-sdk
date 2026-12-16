// Where a domain is paid for. The web Hub buys and renews here. The standalone Hub sends no payment (shared.js
// FRAMED_SENSITIVE_ROUTES `pay` refuses it unsent): the step is finished in the served Hub. The terminal sends none either
// (money.term.tsx). A screen that would charge asks moneyHere() and, when false, draws <MoneyElsewhere/> where its Buy or
// Renew would be.
import type { ReactElement } from 'react';
import { isStandalone, servedHubUrl } from '@core';
import { Band, LinkButton, useStrings } from '@kit';
import strings from '../strings.en.json';

/** True where this Hub buys and renews domains itself. */
export function moneyHere(): boolean {
  return !isStandalone();
}

/** Where buying and renewing happen instead: the served Hub, at this screen's own address there. */
export function MoneyElsewhere({ path }: { path: string }) {
  const t = useStrings(strings);
  const url = servedHubUrl(path);
  return (
    <Band
      tone="neutral"
      icon="info"
      actions={url ? <LinkButton variant="secondary" size="sm" href={url}>{t('money.open')}</LinkButton> : undefined}
      /* noDetails: where payments are made, not a failed request */
    >
      {t('money.standalone')}
    </Band>
  );
}

/** True where this Hub changes a domain's transfer lock itself (the web, standalone included). */
export function lockHere(): boolean {
  return true;
}

/** Where the transfer lock is changed (or a transfer code requested: `what` 'code') instead: none on the web. */
export function LockElsewhere({ path, what }: { path: string; what?: 'lock' | 'code' }): ReactElement | null {
  // The web changes the lock itself: nothing to hand off (the path is the terminal's hand-off address).
  void path;
  void what;
  return null;
}
