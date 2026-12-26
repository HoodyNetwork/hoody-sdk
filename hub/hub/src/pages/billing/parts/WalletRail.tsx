// The wallet overview cards (balance, next renewals) and the bounded visit receipts disclosure when charges were
// confirmed during this visit.
import { CutFrame, Disclosure, ErrorState, Icon, Ledger, Link, Row, RowNote, Skeleton, Stack } from '@kit';
import { type Balance, useBalance } from '../data';
import { usd } from '../logic';
import type { T } from './Bits';
import { links } from '../links';
import type { Receipt } from './Receipt';
import type { ServerRow } from '../inventory';
import { AccountSummary } from './AccountSummary';
import { ReferralLines } from './ReferralLines';
import s from './parts.module.css';

/** The wallet and renewals remain independent when only one read succeeds. */
export function WalletBand({ t, upcoming, receipts }: { receipts: readonly Receipt[]; t: T; upcoming: readonly ServerRow[] }) {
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
      </div>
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
