// Keep the spendable balance distinct from holds, reversals and debt.
// The hold FAQ carries the full timing, review and refund rules; when not earning,
// the current level stands in the area's head.
import { Button, FaqLink, followPageLink, useGo, usePageLink, useWindow } from '@kit';
import { commerceRules } from '@core';
import { links as billing } from '../../billing/links';
import { pageFaq } from '../faq';
import { above0, releaseDay, stateOf, type Me } from '../logic';
import { levelText } from './levelText';
import s from './look.module.css';
import { Area, Reading } from '@kit/look';
import { Shares, type ShareRow } from '@kit/look/Shares';
import type { T } from './types';
import { WithdrawInfo } from './WithdrawInfo';

export function CreditCard({ t, me }: { t: T; me: Me }) {
  const c = me.credit;
  const { byId } = pageFaq(t);
  const go = useGo();
  const plans = usePageLink('billing');
  const st = stateOf(me);
  const canAsk = st !== 'removed';
  const hasPending = above0(c.pending);
  // Hide the next-due date when the pending amount itself is unknown or not above zero.
  const day = canAsk && hasPending ? releaseDay(me.nextReleaseAt) : null;
  const holdNote = !hasPending ? undefined
    : !canAsk ? t('credit.heldRemoved')
    : <>{day && <>{t('credit.release', { date: day })}<br /></>}<FaqLink item={byId.hold}>{t('credit.holdWhy')}</FaqLink></>;
  // Ready and on hold as parts of one bar, true to scale; without either there is none.
  const ready = commerceRules.buy.centsFromUsdString(c.available) ?? 0;
  const held = hasPending ? commerceRules.buy.centsFromUsdString(c.pending) ?? 0 : 0;
  const rows: ShareRow[] = [
    { id: 'pending', label: t('credit.pending'), amount: commerceRules.usdText(c.pending), note: holdNote, held: held > 0 },
    { id: 'reversed', label: t('credit.reversed'), amount: commerceRules.usdText(c.reversed) },
    ...(above0(c.owed) ? [{ id: 'owed', label: t('credit.owed'), amount: commerceRules.usdText(c.owed), note: t('credit.owedNote') }] : []),
  ];
  return (
    <Area
      id="referral-credit"
      sign="wallet"
      title={t('credit.title')}
      count={st === 'member' ? undefined : levelText(t, me)}
      foot={!canAsk ? undefined : me.level === 'creator' ? <CreatorWithdrawal t={t} /> : (
        <span>
          {t(me.level === 'unknown' ? 'withdraw.lineUnknown' : 'withdraw.line')}<br />
          <FaqLink item={byId.withdraw}>{t('withdraw.more')}</FaqLink>
        </span>
      )}
    >
      <Reading size="lg" value={commerceRules.usdText(c.available)} label={t('credit.n.ready')} />
      {st === 'member' && me.ratePercent && c.available === '0.00' && c.pending === '0.00' && <p className={s.say}>{t('first.fact.rate', { rate: me.ratePercent })}</p>}
      <Shares value={ready} maxValue={ready + held}rows={rows} label={t('credit.ledger')} />
      {plans && above0(c.available) && (
        <div className={s.row}>
          <Button onPress={() => (plans.kind === 'hub' ? go(billing.plans) : followPageLink(plans, go))}>{t('credit.use')}</Button>
        </div>
      )}
    </Area>
  );
}

function CreatorWithdrawal({ t }: { t: T }) {
  const [open, setOpen] = useWindow('withdraw');
  return (
    <>
      <Button onPress={() => setOpen(true)}>{t('withdraw.action')}</Button>
      <WithdrawInfo t={t} isOpen={open} onOpenChange={setOpen} />
    </>
  );
}
