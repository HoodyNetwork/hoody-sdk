// The top-up that may have gone through, kept on the page whatever drawer or dialog is open (a hold stays visible
// until a fresh answer or a warned Dismiss). The band shows core's own record (useTopUpHeld: synchronous, owner-bound,
// announced on every change), so it is there from the first render and after every drawer closes, and no read of the page
// can show, hide or bring back a hold. A machine is mounted only to ACT (Check again, the confirmed resend, Dismiss): those are offered when
// the machine has restored the same record and core says no POST of it is out.
// While this tab's own first request is still out (the ordinary wait for the payment page) the band is calm ("Setting
// up your top-up"): nothing is known to be wrong yet. Every other case keeps the warning: a request that ended without
// an answer, a send again (the first answer is already lost) and a request another tab has out (this tab cannot know
// how that one is going).
import { ActionMenu, Button, ConfirmDialog, RowNote, Stack, type MenuList, useStrings } from '@kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type HeldTopUp, leaveTo, noteTopUpEnded, topUpEndedHere, type TopUpShown, useTopUp, useTopUpHeld } from '../data';
import { usd } from '../logic';
import type { Word } from '../types';
import { Band, type T, say } from './Bits';
import { resendSentence } from './Resend';
import { useQuestion } from './Questions';
import { moneyActionInline } from './rowMoney';
import s from './parts.module.css';
import strings from './Funds.strings.en.json';
import styles from './Funds.module.css';

/** A machine that has not restored the record after this long is replaced by a new one (its late answer is ignored). */
const MACHINE_TIMEOUT_MS = 10_000;
/** The longest wait before a stalled machine is replaced. */
const MACHINE_TIMEOUT_MAX_MS = 60_000;
/** How long the `n`th machine (from 0) gets: 10 s twice, then twice as long each time, at most 60 s. Replacing never
 *  stops (the band's actions wait for a machine that restored the record); a read that keeps stalling is only asked
 *  less often. */
const stallAfter =(n: number): number => Math.min(MACHINE_TIMEOUT_MS * 2 ** Math.max(0, n - 1), MACHINE_TIMEOUT_MAX_MS);

/**
 * The slot. The band follows core's record. When the record leaves it without this tab having ended it (another tab
 * answered or forgot it), the person is told; this tab's own Dismiss, Forget or answered resend says nothing more.
 */
export function HeldTopUpSlot({ t, banned }: { t: T; banned: boolean }) {
  const { held, owner } = useTopUpHeld();
  const key = held?.key ?? null;
  const [resolved, setResolved] = useState(false);
  const was = useRef<{ owner: string | null; key: string } | null>(null);
  useEffect(() => {
    const prev = was.current;
    was.current = key ? { owner, key } : null;
    if (key) {
      setResolved(false);
      return;
    }
    // Not when another account is shown now, and not for a top-up this tab ended itself.
    if (prev && prev.owner === owner && !topUpEndedHere(prev.key)) setResolved(true);
  }, [key, owner]);
  return (
    <>
      {held && <HeldTopUpBand key={held.key} t={t} held={held} banned={banned} />}
      {resolved && !held && (
        <Band
          tone="warn"
          /* noDetails: another tab settled the top-up; this is a notice, not a rejection, so there is no error to show */
          dataAttr="topup-resolved"
          actions={
            <Button variant="ghost" size="sm" onPress={() => setResolved(false)}>
              {t('dismiss')}
            </Button>
          }
        >
          <strong>{t('top.resolvedTitle')}</strong> <span className={s.muted}>{t('top.resolved')}</span>
        </Band>
      )}
    </>
  );
}

/** One hold: its machine is replaced while it has not restored the record, so one stalled read never decides. */
function HeldTopUpBand({ t, held, banned }: { t: T; held: HeldTopUp; banned: boolean }) {
  const [epoch, setEpoch] = useState(0);
  const replace = useCallback(() => setEpoch((n) => n + 1), []);
  return <HeldTopUpActions key={epoch} t={t} held={held} banned={banned} onStalled={replace} stalledAfter={stallAfter(epoch)} />;
}

/**
 * Check again only reads: it sends nothing, and still unknown keeps the hold and says why. "Send the same
 * request again" asks first, then sends the stored request (same key, provider and amount), which opens a payment page.
 * Dismiss asks first, then core drops the record and sends nothing; it is refused while a send of the hold is out. All
 * three wait for the machine, and for core to say nothing is being sent. While the account is suspended (`banned`) the
 * resend is not drawn (it would open a payment page; the header's Add funds is off too); Check again and Dismiss stay.
 */
function HeldTopUpActions({ t, held, banned, onStalled, stalledAfter }: { t: T; held: HeldTopUp; banned: boolean; onStalled: () => void; stalledAfter: number }) {
  const f = useStrings(strings);
  const topup = useTopUp();
  const [checking, setChecking] = useState(false);
  const [word, setWord] = useState<Word | null>(null);
  const [refused, setRefused] = useState(false);
  const restored = !topup.loading && topup.pending?.key === held.key;
  useEffect(() => {
    if (restored) return;
    const timer = setInterval(onStalled, stalledAfter);
    return () => clearInterval(timer);
  }, [restored, onStalled, stalledAfter]);

  // Only this tab's own first send, as the page that sent it says (`first`, data.ts): the band keeps no rule of its
  // own. It counts as being sent until its record is gone: its answer may be in, with core about to drop the record.
  const calm = held.first;
  const sending = held.sending || calm;
  const amount = usd(held.amount);
  const inline = moneyActionInline();
  // `shown`: the held top-up the resend dialog was opened for (only that one is sent, and only while its amount is
  // the one the band and the dialog stated).
  const run = async (send: boolean, shown?: TopUpShown | null) => {
    setChecking(true);
    setRefused(false);
    // A second press while this band's own resend is out is ignored: the first call's answer is the outcome, and only
    // it ends the check.
    let owner = true;
    try {
      const r = await (send ? topup.resend(shown && shown.amount === held.amount ? shown : null) : topup.checkAgain());
      if ('ignored' in r) {
        owner = false;
        return;
      }
      if (r.ok) {
        noteTopUpEnded(held.key);
        leaveTo(r.url);
      } else if (!r.resolved) setWord(r.word);
    } finally {
      if (owner) setChecking(false);
    }
  };
  const itemDisabled = checking || sending || !restored;
  const { open: ask, setOpen: setAsk, shown: forgetting } = useQuestion('forget', !itemDisabled && !!topup.forget, () => held.key);
  const { open: askResend, setOpen: setAskResend, shown } = useQuestion('resend', !itemDisabled && !banned, (): TopUpShown | null =>
    topup.pending ? { key: topup.pending.key, method: topup.pending.method, amount: topup.pending.amount } : null);
  const resendShown = shown?.v;
  const disabledReason = itemDisabled ? (sending ? t('band.sendingBody') : t('top.checking')) : undefined;
  const menuItems: MenuList = [
    ...(!banned
      ? [
          {
            id: 'resend',
            label: t('co.resend'),
            icon: 'reload' as const,
            opens: true,
            isDisabled: itemDisabled,
            ...(disabledReason ? { disabledReason } : {}),
            onAction: () => {
              setAskResend(true);
            },
          },
        ]
      : []),
    ...(topup.forget
      ? [
          {
            id: 'forget',
            label: t('hold.dismiss'),
            icon: 'x' as const,
            tone: 'danger' as const,
            opens: true,
            isDisabled: itemDisabled,
            ...(disabledReason ? { disabledReason } : {}),
            onAction: () => setAsk(true),
          },
        ]
      : []),
  ];
  return (
    <>
      <ConfirmDialog
        sign="wallet"
        overlayId="billing-held-topup-forget"
        isOpen={ask && forgetting?.v === held.key}
        onOpenChange={setAsk}
        title={t('top.forgetTitle')}
        body={t('top.forgetBody')}
        confirmIcon="x"
        confirmLabel={t('top.forgetConfirm')}
        tone="danger"
        onConfirm={() => {
          // Only after this confirm: core drops its held record and sends nothing. Refused (still being sent, another key): said.
          const ok = forgetting?.v === held.key && topup.forget?.() === true;
          if (ok) noteTopUpEnded(held.key);
          setRefused(!ok);
          setAsk(false);
        }}
      />
      <ConfirmDialog
        sign="wallet"
        overlayId="billing-resend-held-topup"
        isOpen={askResend}
        onOpenChange={setAskResend}
        title={t('co.resendTitle')}
        body={resendSentence(t, { topUpAmount: resendShown?.amount ?? null })}
        confirmIcon="reload"
        confirmLabel={t('co.resendConfirm')}
        onConfirm={() => {
          setAskResend(false);
          if (resendShown) void run(true, resendShown);
        }}
      />
      <Band
        /* The ordinary wait for the payment page is a notice; the warning is for an answer that is lost or cannot be
           known here. */
        tone={calm ? 'info' : 'warn'}
        /* noDetails: the outcome of the send is unknown, which is core's held record, not a rejection; Check again only looks (evidence, never the held request's own answer) */
        dataAttr="topup-unknown"
        outcome="pending"
        actions={
          <>
            <Button size="sm" icon="reload" busy={checking || !restored} isDisabled={sending || !restored} onPress={() => void run(false)}>
              {t('buy.checkAgain')}
            </Button>
            {inline ? (
              <>
                {!banned && (
                  <Button
                    variant="secondary"
                    size="sm"
                    isDisabled={itemDisabled}
                    disabledReason={disabledReason}
                    onPress={() => {
                      setAskResend(true);
                    }}
                  >
                    {t('co.resend')}
                  </Button>
                )}
                {topup.forget && (
                  <Button variant="ghost" size="sm" isDisabled={itemDisabled} disabledReason={disabledReason} onPress={() => setAsk(true)}>
                    {t('hold.dismiss')}
                  </Button>
                )}
              </>
            ) : (
              menuItems.length > 0 && <ActionMenu plain size="sm" label={t('col.action')} items={menuItems} />
            )}
          </>
        }
      >
        <Stack gap={1}>
          <strong className={styles.heldTitle}>
            {calm
              ? amount === '—' ? t('band.topupSendingTitle') : t('band.topupSendingTitleAmount', { amount })
              : amount === '—' ? t('band.topupTitle') : t('band.topupTitleAmount', { amount })}
          </strong>
          <RowNote>{sending ? t('band.sendingBody') : f(held.method === 'card' ? 'heldCard' : 'heldCrypto')}</RowNote>
          {word && !sending && <RowNote>{say(t, word)}</RowNote>}
          {refused && <RowNote>{t('band.forgetRefused')}</RowNote>}
          {!held.persisted && <RowNote>{t('top.notSaved')}</RowNote>}
        </Stack>
      </Band>
    </>
  );
}
