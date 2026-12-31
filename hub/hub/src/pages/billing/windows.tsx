// Every window money moves through, in one file that Billing and Plans fetch once they stand, or at once when the address opens one
// (frame.tsx). All of them live in the address and keep nothing while they are closed.
import { Drawer, Outcome, useGo, type useStrings } from '@kit';
import { links, returnPath } from './links';
import { fundsSubtitle } from './parts/Bits.pure';
import { useFunds } from './parts/Funds';
import { moneyActionInline } from './parts/rowMoney';
import s from './concept/Showroom.module.css';
import type strings from './strings.en.json';

export { CheckoutDrawer } from './parts/CheckoutDrawer';
export { ExtendDialog } from './parts/ExtendDialog';
export { GetServer } from './getserver/GetServer';
export { TermSwitchDialog } from './parts/TermSwitchDialog';

type T = ReturnType<typeof useStrings<typeof strings>>;

// `banned`: the page's one suspension (suspendedState). A ?sheet=funds URL still opens the drawer while Add funds is
// disabled, so the drawer itself offers nothing that sends.
export function FundsDrawer({ t, from, banned }: { t: T; from: string | undefined; banned: boolean }) {
  const go = useGo();
  const back = returnPath(from) ?? links.view('wallet');
  // The drawer closes once it has asked; Cancel in the form's own footer has not, so the drawer's question holds that step.
  return <FundsOpen t={t} banned={banned} onClose={() => go(back, { replace: true, gone: true })} onCancel={() => go(back, { replace: true })} />;
}

function FundsOpen({ t, onClose, onCancel, banned }: { t: T; onClose: () => void; onCancel: () => void; banned: boolean }) {
  const funds = useFunds(t, onCancel, t('action.cancel'), null, banned, { subtitleShown: true, closeLabel: t('action.close') });
  return (
    <Drawer overlayId="billing-topup-drawer" resizeKey="billing-view"
      sign="wallet"
      isOpen
      onOpenChange={(o) => !o && !funds.busy && onClose()}
      title={t('top.title')}
      subtitle={fundsSubtitle(t, funds.stage)}
      size="md"
      height="fit"
      busy={funds.busy}
      dirty={funds.dirty}
      {...(funds.busy ? {} : { guardParams: ['sheet'] })}
      // With a fact at its start the foot takes the buttons as one part.
      footer={moneyActionInline() ? funds.footer : <div className={s.fundsFoot}>{funds.footer}</div>}
      safe={funds.safe}
      outcome={funds.changed ? <Outcome /* noDetails: the amount changed under the press, no rejection */ wrap alert outcome="not_sent" detail={funds.changed} /> : undefined}
    >
      {funds.body}
    </Drawer>
  );
}
