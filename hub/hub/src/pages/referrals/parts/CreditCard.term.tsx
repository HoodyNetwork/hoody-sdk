// Referral credit in the terminal: the web card's words, amounts and rules (CreditCard.tsx), drawn with prims. One
// amount column: Available first, bold (muted at 0.00 or none), with its "spent first" note, then On hold, Reversed and
// Owed, every label muted and every amount at one right edge, the list no wider than LEDGER_CELLS so a wide card keeps
// label and amount together. On hold's note is the due day on a line of its own, then the hold hint with its FAQ link
// on the line under it (the web's line break is a column here). While the account does not earn, its level is a fact
// line here (the page draws no Level tile then), with Withdrawal; the removed account reads as on the web.
import { AnatomySection, Facts, FaqLink, Ledger, RowNote, type LedgerRow } from '@kit';
import { commerceRules } from '@core';
import { Box, Text } from '@term/prim';
import { useState } from 'react';
import { pageFaq } from '../faq';
import { above0, releaseDay, stateOf } from '../logic';
import type * as Web from './CreditCard';
import { levelText } from './levelText';
import { WithdrawInfo } from './WithdrawInfo';

/** The widest the amount list draws: label, a gap, the largest amount usdText gives. */
const LEDGER_CELLS = 56;

export const CreditCard: typeof Web.CreditCard = ({ t, me }) => {
  const c = me.credit;
  const { byId } = pageFaq(t);
  const [withdraw, setWithdraw] = useState(false);
  const canAsk = stateOf(me) !== 'removed';
  // As the web's: no due day while nothing is on hold (an amount that is not above zero, or unknown).
  const day = canAsk && above0(c.pending) ? releaseDay(me.nextReleaseAt) : null;
  const creator = me.level === 'creator';
  const earning = stateOf(me) === 'member';
  const holdNote =
    day || above0(c.pending) ? (
      canAsk ? (
        <Box dir="column" shrink={0}>
          {day && <RowNote>{t('credit.release', { date: day })}</RowNote>}
          <Box dir="row" wrap gap={1} shrink={0}>
            <Text colour="muted">{t('credit.releaseNote')}</Text>
            <FaqLink item={byId.hold}>{t('credit.holdWhy')}</FaqLink>
          </Box>
        </Box>
      ) : (
        t('credit.heldRemoved')
      )
    ) : undefined;
  const rows: LedgerRow[] = [
    { id: 'available', label: t('credit.available'), amount: above0(c.available) ? <Text bold>{commerceRules.usdText(c.available)}</Text> : <Text colour="muted">{commerceRules.usdText(c.available)}</Text>, note: t('credit.spentFirst') },
    { id: 'pending', label: t('credit.pending'), amount: commerceRules.usdText(c.pending), ...(holdNote !== undefined ? { note: holdNote } : {}) },
    { id: 'reversed', label: t('credit.reversed'), amount: commerceRules.usdText(c.reversed) },
  ];
  if (above0(c.owed)) rows.push({ id: 'owed', label: t('credit.owed'), amount: commerceRules.usdText(c.owed), note: t('credit.owedNote') });
  return (
    <AnatomySection
      id="referral-credit"
      title={t('credit.title')}
      state={{ kind: 'ready' }}
      actions={canAsk && creator ? { secondary: [{ id: 'withdraw', label: t('withdraw.action'), opens: 'dialog', onPress: () => setWithdraw(true) }] } : undefined}
    >
      <Box dir="column" maxWidth={LEDGER_CELLS} shrink={0}>
        <Ledger label={t('credit.ledger')} rows={rows} />
      </Box>
      {(!earning || (canAsk && !creator)) && (
        <Facts
          columns={1}
          items={[
            ...(!earning ? [{ label: t('level.title'), value: <Text>{levelText(t, me)}</Text> }] : []),
            ...(canAsk && !creator
              ? [
                  {
                    label: t('withdraw.label'),
                    value: (
                      <Box dir="row" wrap gap={1} shrink={0}>
                        <Text>{t(me.level === 'unknown' ? 'withdraw.lineUnknown' : 'withdraw.line')}</Text>
                        <FaqLink item={byId.withdraw}>{t('withdraw.more')}</FaqLink>
                      </Box>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}
      {canAsk && creator && <WithdrawInfo t={t} isOpen={withdraw} onOpenChange={setWithdraw} />}
    </AnatomySection>
  );
};
