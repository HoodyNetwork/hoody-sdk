// The wallet overview cards (balance, next renewals, active GitHub bonus offer), quiet bonus status line when already
// settled, and bounded visit receipts disclosure when charges were confirmed during this visit.
import { Band, Button, CutFrame, Disclosure, ErrorState, Icon, Ledger, Link, Row, RowNote, Skeleton, Stack, StatusPill } from '@kit';
import { useEffect, useState } from 'react';
import { type Balance, useBalance, useBonus, useBonusCooling, useClaimBonus } from '../data';
import { marketBalanceChanged } from '../servers/data';
import { bonusCoolMs, bonusView, usd } from '../logic';
import type { BonusResult, RawBonus } from '../types';
import { type T, say } from './Bits';
import { links } from '../links';
import type { Receipt } from './Receipt';
import type { ServerRow } from '../inventory';
import { AccountSummary } from './AccountSummary';
import { HoldDismiss } from './HoldDismiss';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';
import { ReferralLines } from './ReferralLines';
import s from './parts.module.css';

/** The wallet and renewals remain independent when only one read succeeds. */
export function WalletBand({ t, upcoming, receipts }: { receipts: readonly Receipt[]; t: T; upcoming: readonly ServerRow[] }) {
  const bonus = useBonusState();
  return (
    <Stack gap={3}>
      <div className={s.walletOverview}>
        <CutFrame as="section" aria-labelledby="bill-wallet" data-card="wallet" innerClassName={s.walletBand}>
          <WalletTop t={t} />
          <div className={s.walletLinks}>
            <Row gap={3} wrap>
              <Link variant="nav" href={links.usage}>{t('story.aiLink')}</Link>
              <Link variant="nav" href={links.servers({ tab: 'reservations' })}>{t('overview.reservations')}</Link>
            </Row>
          </div>
        </CutFrame>
        {!!upcoming.length && <CutFrame innerClassName={s.walletStats}><AccountSummary t={t} upcoming={upcoming} /></CutFrame>}
        {bonus?.v.claim && <BonusCard t={t} state={bonus} />}
      </div>
      {bonus && !bonus.v.claim && (
        <div role="group" aria-labelledby="bill-bonus" data-card="bonus">
          <Row gap={2} wrap align="center">
            <Icon name="github" size="sm" />
            <bdi id="bill-bonus" className={s.name}>{t('bonus.ghBonusTitle')}</bdi>
            {bonus.v.badge && <StatusPill plain dot tone={bonus.v.badge.tone}>{say(t, bonus.v.badge.word)}</StatusPill>}
            {bonus.v.lines.map((w) => (
              <RowNote key={w.k}>{say(t, w)}</RowNote>
            ))}
          </Row>
        </div>
      )}
      {receipts.length > 0 && (
        <div className={s.receiptList}>
          <Disclosure key={receipts.length} title={t('story.receipts')} level={2} defaultExpanded>
            <Stack gap={2}>
              <RowNote>{t('story.recentHint')}</RowNote>
              <Ledger
                label={t('story.receipts')}
                rows={receipts.map((receipt, i) => ({
                  id: String(receipts.length - i),
                  label: receipt.detail,
                  amount: receipt.amount,
                }))}
              />
            </Stack>
          </Disclosure>
        </div>
      )}
    </Stack>
  );
}

function WalletTop({ t }: { t: T }) {
  const balance = useBalance();
  return (
    <div className={s.walletMain}>
      <div className={s.walletFace}>
        <h2 id="bill-wallet" className={s.cardLabel}>
          <Icon name="wallet" size="sm" /> {t('story.wallet')}
        </h2>
        {!balance.isPending && !balance.isError && (
          <p className={s.balance} data-balance="">{usd((balance.data as Balance).general)}</p>
        )}
      </div>
      <div className={s.walletBody}>
        {balance.isPending ? (
          <Skeleton rows={2} variant="text" />
        ) : balance.isError ? (
          <ErrorState size="sm" title={t('balanceErr')} error={balance.error} onRetry={() => void balance.refetch()} />
        ) : (
          <>
            <RowNote>{t('generalNote')}</RowNote>
            <ReferralLines t={t} balance={balance.data as Balance} />
          </>
        )}
      </div>
    </div>
  );
}

/** Nothing at all unless the account can take part: an offer that can only be refused is noise. */
function useBonusState() {
  const bonus = useBonus();
  const claim = useClaimBonus();
  // A rate-limited claim cools until its deadline (the server's whole wait, kept per account outside this card, so a
  // remount still waits), then the claim is offered again and the offer read again.
  const cool = useBonusCooling();
  const { refetch: refetchBonus } = bonus;
  const { account, until, end: endCooling } = cool;
  // A claim's answer belongs to the account that pressed Claim: the card can stay mounted across an account switch, and
  // another account's answer (its rate limit above all) never shows for this one.
  const [kept, setKept] = useState<{ account: string; r: BonusResult } | null>(null);
  const res = kept?.account === account ? kept.r : null;
  const setRes = (r: BonusResult | null) => setKept((cur) => (r ? { account, r } : cur?.account === account ? null : cur));
  useEffect(() => {
    if (until === 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const left = until - Date.now();
      if (left > 0) {
        // A timer waits at most about 24.8 days; a longer wait is armed again from where it got to.
        timer = setTimeout(arm, Math.min(left, 2 ** 31 - 1));
        return;
      }
      endCooling();
      setKept((cur) => (cur?.account === account && cur.r.result === 'rate_limited' ? null : cur));
      void refetchBonus();
    };
    arm();
    return () => clearTimeout(timer);
  }, [account, until, endCooling, refetchBonus]);
  if (bonus.isPending || bonus.isError) return null;
  // Core's claim lock outlives this card and frees only when a read shows the offer claimed: until then the offer is unknown, even after a remount.
  // A cooling kept from an earlier visit is the rate-limited answer again.
  const cooling: BonusResult | null = until > 0 ? { result: 'rate_limited' } : null;
  const v = bonusView(bonus.data as RawBonus | null, res ?? (claim.pending ? { result: 'retry' } : cooling));
  if (!v) return null;
  const onClaim = () => {
    // After an unknown claim the action reads the offer again; it never sends a second claim.
    if (v.unknown) {
      // Core's read-back releases its claim lock only after a fresh, successful read of the offer.
      void claim.readBack().then(async (ok) => {
        const r = await bonus.refetch();
        if (ok && !r.isError) setRes(null);
      });
      return;
    }
    void claim.run().then((r) => {
      if (r.outcome === 'done' && r.data) {
        setRes(r.data);
        if (r.data.result === 'rate_limited') cool.start(bonusCoolMs(r.data));
        // A granted bonus is in the wallet: Bare metal's balance read is read again too (core re-reads Billing's).
        if (r.data.result === 'granted') marketBalanceChanged();
      }
      // A refusal because an earlier claim is unread is that claim still being unknown, never a new error.
      else if (r.code === 'READ_BACK_FIRST') setRes({ result: 'retry' });
      // Unknown: never "no bonus"; the claim is one per account, so reading the offer again is the check.
      else if (r.outcome === 'pending') {
        setRes({ result: 'retry' });
        void bonus.refetch();
      }
      // The account changed under the press: nothing to say for it here (no refusal came back).
      else if (r.outcome === 'stale') return;
      else setRes({ result: 'error' });
    });
  };
  return { v, claim, bonus, setRes, onClaim };
}

function BonusCard({ t, state }: { t: T; state: NonNullable<ReturnType<typeof useBonusState>> }) {
  const { v, claim, bonus, setRes, onClaim } = state;
  const handOff = moneyInWebHub() && !v.unknown;
  return (
    <CutFrame innerClassName={s.walletBonus} role="group" aria-labelledby="bill-bonus" data-card="bonus">
      <div className={s.cardHead}>
        <h2 id="bill-bonus" className={s.cardLabel}>
          <Icon name="github" size="sm" /> {t('bonus.ghBonusTitle')}
        </h2>
        {v.badge && <StatusPill plain dot tone={v.badge.tone}>{say(t, v.badge.word)}</StatusPill>}
      </div>
      {v.lines.map((w) => (
        <p key={w.k} className={s.bonusAmount}>
          {say(t, w)}
        </p>
      ))}
      {v.note && (
        <Band tone="warn" size="table">
          {say(t, v.note)}
        </Band>
      )}
      {/* A claim credits the wallet, so where this Hub sends no payment (the live terminal) it is made in the web Hub: said
          before any press, with the address. Check (after an unknown claim) only reads, so it stays. One line, never
          asking for the focus: the card can arrive after the person has moved on. */}
      {handOff && <MoneyHandoff to="/billing?view=wallet" size="line" />}
      <Row gap={2} wrap align="center">
        {!handOff && (
          <Button variant="secondary" busy={claim.running} isDisabled={v.cooling} onPress={onClaim}>
            {claim.running
              ? t('bonus.ghBonusClaiming')
              : v.unknown
                ? t('bonus.ghBonusCheck')
                : v.retry
                  ? t('bonus.ghBonusTryAgain')
                  : t('bonus.ghBonusClaim')}
          </Button>
        )}
        {v.unknown && claim.pending && !claim.running && (
          <HoldDismiss
            t={t}
            find={claim.holds}
            onDismiss={(h) =>
              void claim.dismissHeld(h).then((freed) => {
                // A hold that moved on frees nothing: the offer stays unknown and is read again.
                if (freed) setRes(null);
                void bonus.refetch();
              })
            }
          />
        )}
        {v.user && (
          <RowNote>
            {t('bonus.ghBonusAccountLabel')} <bdi>{t('bonus.handle', { user: v.user })}</bdi>
          </RowNote>
        )}
      </Row>
      <RowNote>{t('bonus.ghBonusTerms')}</RowNote>
    </CutFrame>
  );
}
