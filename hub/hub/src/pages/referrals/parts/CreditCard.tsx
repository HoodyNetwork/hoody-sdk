// Referral credit: Available is the one big amount, on the grey balance plate with the accent pip (it is yours), in ink
// at every amount (zero included), then a kit Ledger whose rows are On hold,
// Reversed and Owed (Owed only above 0). Money is the API's string or a dash, never a guess. The next due day is the
// day in UTC, in On hold's note (null hides it, and so does a removed account: nothing is released while the account
// is removed, so no day is promised). The hold and refund hint with the hold FAQ answer shows whenever something is on
// hold or a date is sent, except for a removed account, which gets the waits line instead (credit.heldRemoved).
// The plate keeps label, amount and caption one under the other at every width and wraps the amount rather than clip
// it, so every digit stays readable (usdText's largest amount, 13 digits). Withdrawal: a Creator gets Withdraw… in the section's actions, which
// opens an explainer that sends nothing; a Referrer gets one fact that says withdrawal is for Creators, with the
// withdrawal FAQ answer, and no button; a level the API did not name gets the same fact saying the level is not known
// (never "You're a Referrer"); a removed account gets neither.
import { AnatomySection, Facts, FaqLink, Ledger, RowNote, StatStrip, type LedgerRow } from '@kit';
import { commerceRules } from '@core';
import { useState } from 'react';
import { pageFaq } from '../faq';
import { above0, releaseDay, stateOf, type Me } from '../logic';
import type { T } from './types';
import { WithdrawInfo } from './WithdrawInfo';

export function CreditCard({ t, me }: { t: T; me: Me }) {
  const c = me.credit;
  const { byId } = pageFaq(t);
  const [withdraw, setWithdraw] = useState(false);
  const canAsk = stateOf(me) !== 'removed';
  const day = canAsk ? releaseDay(me.nextReleaseAt) : null;
  const creator = me.level === 'creator';
  // On hold's note: the due day as a line of its own (a row note, so tests and readers find it whole), then the hint
  // that stays visible under it (money clarity).
  const holdNote =
    day || above0(c.pending) ? (
      canAsk ? (
        <>
          {day && (
            <>
              <RowNote>{t('credit.release', { date: day })}</RowNote>
              <br />
            </>
          )}
          {t('credit.releaseNote')} <FaqLink item={byId.hold}>{t('credit.holdWhy')}</FaqLink>
        </>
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
      headingStyle="feature"
      state={{ kind: 'ready' }}
      actions={canAsk && creator ? { secondary: [{ id: 'withdraw', label: t('withdraw.action'), opens: 'dialog', onPress: () => setWithdraw(true) }] } : undefined}
    >
      <StatStrip label={t('credit.title')} appearance="balance" items={[{ label: t('credit.available'), value: commerceRules.usdText(c.available), detail: t('credit.spentFirst') }]} />
      <Ledger label={t('credit.ledger')} rows={rows} density="relaxed" />
      {canAsk && !creator && (
        <Facts
          columns={1}
          layout="plain"
          items={[
            {
              label: t('withdraw.label'),
              value: (
                <>
                  {t(me.level === 'unknown' ? 'withdraw.lineUnknown' : 'withdraw.line')} <FaqLink item={byId.withdraw}>{t('withdraw.more')}</FaqLink>
                </>
              ),
            },
          ]}
        />
      )}
      {canAsk && creator && <WithdrawInfo t={t} isOpen={withdraw} onOpenChange={setWithdraw} />}
    </AnatomySection>
  );
}
