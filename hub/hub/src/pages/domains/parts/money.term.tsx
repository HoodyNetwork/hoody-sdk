// Where a domain is paid for, in the terminal. A terminal Hub sends no payment: the live one refuses every money route at
// the wire (term/app/live-wire.ts isMoneyRoute: register carries max_charge_cents, renew and auto-renew say "renew"), the
// demo's client refuses every change. Where the web buys or renews, the terminal draws no Buy or Renew and says, before
// any press, that domains are paid for in the web Hub, with this page's web address (kit Handoff). Fixtures and tests
// with no gate keep the web's steps (as billing's moneyHandoff.term.tsx). The transfer lock goes the same way: the
// wire's money words include "transfer", so the terminal hands lock and unlock to the web Hub too.
import { Handoff, useStrings } from '@kit';
import { liveGateInstalled } from '../../../core/live-gate';
import type * as Web from './money';
import strings from '../strings.en.json';

export const moneyHere: typeof Web.moneyHere = () => !liveGateInstalled();

export const MoneyElsewhere: typeof Web.MoneyElsewhere = ({ path }) => {
  const t = useStrings(strings);
  return <Handoff reason={t('money.term')} to={path} />;
};

export const lockHere: typeof Web.lockHere = () => !liveGateInstalled();

// A transfer-code request goes the same way (its route names "transfer" too).
export const LockElsewhere: typeof Web.LockElsewhere = ({ path, what }) => {
  const t = useStrings(strings);
  return <Handoff reason={what === 'code' ? t('request.term') : t('lock.term')} to={path} />;
};
