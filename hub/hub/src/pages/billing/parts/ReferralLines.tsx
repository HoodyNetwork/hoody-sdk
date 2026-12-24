// The wallet band's Referral credit and owed rows (WalletRail.tsx), in their own module so the terminal can lay them out
// itself (ReferralLines.term.tsx: the sentence wraps, the links follow on their own row).
import { Button, FaqLink, Ledger, Row, Stack, followPageLink, useGo, usePageLink } from '@kit';
import { type Balance } from '../data';
import { centsFromUsd, usd } from '../logic';
import { pageFaq } from '../faq';
import type { T } from './Bits';

/**
 * Referral credit and owed balance rows: shown only when the account has a non-zero amount, followed by one links row
 * (Referrals while this load serves it, plus the credit FAQ link).
 */
export function ReferralLines({ t, balance }: { t: T; balance: Balance }) {
  const referrals = usePageLink('referrals');
  const go = useGo();
  const above0 = (v: string | null) => (centsFromUsd(v) ?? 0) > 0;
  const credit = above0(balance.referral);
  const owed = above0(balance.owed);
  if (!credit && !owed) return null;
  const { byId } = pageFaq(t);
  return (
    <Stack gap={2}>
      <Ledger
        label={t('referralLabel')}
        rows={[
          ...(credit
            ? [
                {
                  id: 'referral',
                  label: t('referralLabel'),
                  amount: <bdi data-referral="">{usd(balance.referral)}</bdi>,
                  note: t('referralNote'),
                },
              ]
            : []),
          ...(owed
            ? [
                {
                  id: 'owed',
                  label: t('owedLabel'),
                  amount: <bdi data-owed="">{usd(balance.owed)}</bdi>,
                  note: t('owedNote'),
                },
              ]
            : []),
        ]}
      />
      <Row gap={3} wrap>
        {referrals && (
          <Button variant="ghost" size="sm" onPress={() => followPageLink(referrals, go)}>{t('referralLink')}</Button>
        )}
        <FaqLink item={byId.walletCredit}>{t('credit.more')}</FaqLink>
      </Row>
    </Stack>
  );
}
