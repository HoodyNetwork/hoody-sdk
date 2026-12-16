// Keep the spendable balance distinct from holds, reversals and debt.
// The hold FAQ carries the full timing, review and refund rules; when not earning,
// the current level sits in the card description.
import { AnatomySection, Button, FaqLink, Ledger, Row, RowNote, Stack, WidgetStat, type LedgerRow } from '@kit';
import { commerceRules } from '@core';
import { useState } from 'react';
import { pageFaq } from '../faq';
import { above0, releaseDay, stateOf, type Me } from '../logic';
import { levelText } from './levelText';
import type { T } from './types';
import { WithdrawInfo } from './WithdrawInfo';

export function CreditCard({ t, me }: { t: T; me: Me }) {
  const c = me.credit;
  const { byId } = pageFaq(t);
  const [withdraw, setWithdraw] = useState(false);
  const st = stateOf(me);
  const earning = st === 'member';
  const canAsk = st !== 'removed';
  const hasPending = above0(c.pending);
  // Hide the next-due date when the pending amount itself is unknown or not above zero.
  const day = canAsk && hasPending ? releaseDay(me.nextReleaseAt) : null;
  const creator = me.level === 'creator';
  const holdNote =
    hasPending ? (
      canAsk ? (
        <Stack gap={1}>
          {day && <RowNote>{t('credit.release', { date: day })}</RowNote>}
          <RowNote>
            {t('credit.releaseNote')}{' '}
            <FaqLink item={byId.hold}>{t('credit.holdWhy')}</FaqLink>
          </RowNote>
        </Stack>
      ) : (
        t('credit.heldRemoved')
      )
    ) : undefined;
  const rows: LedgerRow[] = [
    { id: 'pending', label: t('credit.pending'), amount: commerceRules.usdText(c.pending), ...(holdNote !== undefined ? { note: holdNote } : {}) },
    { id: 'reversed', label: t('credit.reversed'), amount: commerceRules.usdText(c.reversed) },
  ];
  if (above0(c.owed)) rows.push({ id: 'owed', label: t('credit.owed'), amount: commerceRules.usdText(c.owed), note: t('credit.owedNote') });
  return (
    <AnatomySection
      id="referral-credit"
      title={t('credit.title')}
      description={!earning ? `${t('level.title')}: ${levelText(t, me)}` : undefined}
      headingStyle="feature"
      state={{ kind: 'ready' }}
    >
      <Row justify="between" gap={3} align="start" wrap>
        <WidgetStat value={commerceRules.usdText(c.available)} caption={t('credit.available')} />
        <WidgetStat value={commerceRules.buy.fmtCents(me.earnedCents)} caption={t('balance.earned')} />
      </Row>
      <Ledger label={t('credit.ledger')} rows={rows} />
      {canAsk && creator && (
        <Row justify="start">
          <Button variant="ghost" size="sm" onPress={() => setWithdraw(true)}>
            {t('withdraw.action')}
          </Button>
        </Row>
      )}
      {canAsk && !creator && (
        <RowNote>
          {t(me.level === 'unknown' ? 'withdraw.lineUnknown' : 'withdraw.line')}{' '}
          <FaqLink item={byId.withdraw}>{t('withdraw.more')}</FaqLink>
        </RowNote>
      )}
      {canAsk && creator && <WithdrawInfo t={t} isOpen={withdraw} onOpenChange={setWithdraw} />}
    </AnatomySection>
  );
}
