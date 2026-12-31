// A setup send whose answer was lost (Retry setup or Claim, an invite code). The hold is the account's (one of each
// per account while it is unknown), so its band does not depend on what Home shows now: Home shows it in every view
// of an account session, the setup panel while there is no computer, every other view once one appeared (a retry or
// a code that went through makes one, and the setup panel goes with the setup state) and the read errors. A shared
// (token) session is left out: it reads and shows no account state and has no setup action, so nothing there can be
// refused by the hold; the band is back in the account's own session. No read the API gives ties a computer or an
// unlocked account to this send (logic.ts retryProves, redeemProves), so a Check again could only show the same
// "may have gone through": the band says so and offers only the warned Stop tracking of the send it shows (never a
// band with no action). A send of the Computers page is shown read-only, with a link there.
import { hostEnv, useCan } from '@core';
import { Band, ConfirmDialog, OutcomeBanner, TextButton, followPageLink, useGo, usePageLink, useSearchParam, useStopQuestion, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import strings from '../strings.en.json';
import { useRedeemInvite, useRetrySetup } from '../data';
import { links as computers } from '../../computers/links';

// This band sends nothing: what a send does once it answers belongs to the setup panel.
const none = () => undefined;

export function HeldSetup() {
  const t = useStrings(strings);
  const go = useGo();
  const account = useCan('account');
  const computersLink = usePageLink('computers');
  const retry = useRetrySetup(none);
  const redeem = useRedeemInvite(none);
  const [win] = useSearchParam('win');
  // An arriving link may ask only about a hold already present on arrival. A later send
  // can reuse the same address, so never carry that opening over to the next band.
  const [arrival] = useState(() => ({
    retry: account && win === 'stop-tracking-retry' && retry.locked ? retry.holds[0] : undefined,
    redeem: account && win === 'stop-tracking-redeem' && redeem.locked ? redeem.holds[0] : undefined,
  }));
  if (!account) return null;
  // Another page's send is shown only when none is ours (core's held(): this page's sends and any with no sender).
  const elsewhere = retry.holds.length === 0 && redeem.holds.length === 0 && ((retry.locked && retry.heldBy === 'other') || (redeem.locked && redeem.heldBy === 'other'));
  if (elsewhere)
    return (
      <Band /* noDetails: another page's send held, not a rejection; its page shows its details */ tone="warn" actions={computersLink ? <TextButton onPress={() => (computersLink.kind === 'hub' ? go(computers.list) : followPageLink(computersLink, go))}>{t('setup.elsewhere.open')}</TextButton> : undefined}>
        {t('setup.elsewhere')}
      </Band>
    );
  // One band per lock, for its first held send this page may free, with that send's own Stop tracking: a second held
  // send of the same lock (which the account-wide lock does not make today) takes the band once the first is freed,
  // so every held send is reachable and no band is ever without an action. A pending lock with no send this page may
  // free and none of another page (nothing core can name) draws nothing.
  const retryHold = retry.locked ? retry.holds[0] : undefined;
  const redeemHold = redeem.locked ? redeem.holds[0] : undefined;
  return (
    <>
      {retryHold !== undefined && <HeldSetupRow key={retryHold} arrived={arrival.retry === retryHold} which="retry" hold={retryHold} dismiss={retry.dismiss} />}
      {redeemHold !== undefined && <HeldSetupRow key={redeemHold} arrived={arrival.redeem === redeemHold} which="redeem" hold={redeemHold} dismiss={redeem.dismiss} />}
    </>
  );
}

/** What the last press of the free server's claim came to, on the dashboard (the setup panel says it in its own body):
 *  refused, too soon, stopped by support, or not sent for a reason of this browser. A lost answer is HeldSetup's. */
export function ClaimOutcome({ retry }: { retry: ReturnType<typeof useRetrySetup> }) {
  const t = useStrings(strings);
  const { data, blocked } = retry;
  if (retry.locked) return null;
  if (blocked) return <OutcomeBanner kind="failed" title={t('setup.blocked.support')} body={null} /* noDetails: an answer that worked says the setup is stopped; there is no rejection */ />;
  if (data?.code === 'COOLDOWN') return <OutcomeBanner kind="not_sent" title={t('setup.retryWait')} body={null} /* noDetails: the page's own minute between two presses, nothing was sent */ />;
  if (data?.outcome === 'failed') return <OutcomeBanner kind="failed" error={data} title={t('setup.heldClaim.failed')} body={null} />;
  if (data?.outcome === 'not_sent' && data.code && !['BUSY', 'READ_BACK_FIRST', 'HELD_BY_OTHER'].includes(data.code)) return <OutcomeBanner kind="not_sent" error={data} />;
  return null;
}

/** One held send: the sentence and its own warned Stop tracking, bound to its hold token. */
function HeldSetupRow({ which, hold, dismiss, arrived }: { arrived: boolean; which: 'retry' | 'redeem'; hold: string; dismiss: (hold: string) => Promise<boolean> }) {
  const t = useStrings(strings);
  const [win, setWin] = useSearchParam('win');
  const web = hostEnv().browserPage === true;
  const address = `stop-tracking-${which}`;
  const close = () => { if (web) setWin(undefined, { replace: true, keepScroll: true }); };
  const stop = useStopQuestion(`${which}\n${hold}`, true);
  const onArrival = useRef(arrived);
  useEffect(() => {
    if (!onArrival.current) return;
    onArrival.current = false;
    if (web && win === address) stop.ask(() => dismiss(hold));
  }, [address, dismiss, hold, stop, web, win]);
  return (
    <>
      <OutcomeBanner
        /* noDetails: a send whose answer was lost, not a rejection; this band sends nothing and holds no error */
        kind="pending"
        body={t(which === 'retry' ? 'setup.retryUnclear' : 'setup.redeemUnclear')}
        onDismiss={() => {
          stop.ask(() => dismiss(hold));
          if (web) setWin(address, { keepScroll: true });
        }}
        dismissWarned
      />
      <ConfirmDialog
        overlayId="home-setup-dismiss"
        sign="server"
        isOpen={stop.open && (!web || win === address)}
        onOpenChange={(open) => { if (!open) { stop.close(); close(); } }}
        title={t('setup.dismiss.title')}
        body={t('setup.dismiss.body')}
        confirmLabel={t('setup.dismiss.confirm')}
        tone="danger"
        onConfirm={() => { stop.confirm(); close(); }}
      />
    </>
  );
}
