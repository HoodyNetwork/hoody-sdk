// An invite code sent from this page whose answer was lost. The hold is the account's (one redeem per account while
// one is unknown), so its band does not depend on what the page shows now: it stays above the list, the empty list or a
// computer, whatever the setup state became and whether a computer appeared. No read ties an unlocked account to this
// code (data.ts redeem), so the band offers only the warned Stop tracking.
import { useStrings } from '@kit';
import { useRedeem } from '../data';
import strings from '../strings.en.json';
import { Held } from './Held';
import { useRunner } from './runner';

export function HeldRedeem() {
  const t = useStrings(strings);
  const redeem = useRunner(useRedeem(), { lock: 'invite.redeem', change: 'redeem', vars: () => ({ code: '' }) });
  return redeem.held ? (
    <Held kind="redeem" name="" text={t('held.redeemUnclear')} dismissOnly elsewhere={redeem.elsewhere} onCheck={() => undefined} onDismiss={redeem.dismiss} />
  ) : null;
}
