import { Disclosure, ErrorState, SignText, Ledger, Link, Row, RowNote, Skeleton, Stack } from '@kit';
import { Box } from '@term/prim';
import { useBalance } from '../data';
import type { T } from './Bits';
import { cents, centsFromUsd } from '../logic';
import { links } from '../links';
import type { Receipt } from './Receipt';
import { ReferralLines } from './ReferralLines';
import s from './parts.module.css';

/** Credit details and confirmed charges for this visit. The same general balance appears in the head. */
export function WalletBand({ t, receipts }: { receipts: readonly Receipt[]; t: T; banned?: boolean }) {
  return (
    <section aria-labelledby="bill-wallet" data-card="wallet" className={s.walletBand}>
      <WalletTop t={t} />
      {/* Room on the left only, in line with the text above: with as much on the right, the links took two lines at 80 columns. */}
      <Box pad={{ left: 2 }}>
        {/* Two columns between them: with one, the two underlined names read as a single link. */}
        <Row gap={4} wrap>
          <Link variant="nav" href={links.usage}>{t('story.aiLink')}</Link>
          <Link variant="nav" href={links.servers({ tab: 'reservations' })}>{t('overview.reservations')}</Link>
        </Row>
      </Box>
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
    </section>
  );
}

function WalletTop({ t }: { t: T }) {
  const balance = useBalance();
  const amount = !balance.isError && balance.data ? centsFromUsd(balance.data.general) : null;
  return (
    <div className={s.walletMain}>
      <div className={s.walletFace}>
        <h2 id="bill-wallet" className={s.cardLabel}>
          <SignText sign={{ pixel: 'wallet' }}>{t('story.wallet')}</SignText>
        </h2>
        {!balance.isPending && amount !== null && <bdi className={s.balance} data-balance="" dir="ltr">{cents(amount)}</bdi>}
      </div>
      <div className={s.walletBody}>
        {balance.isPending ? (
          <Skeleton rows={2} variant="text" />
        ) : balance.isError || !balance.data || amount === null ? (
          <ErrorState size="sm" title={t('balanceErr')} error={balance.error} onRetry={() => void balance.refetch()} retrying={balance.isFetching} />
        ) : (
          <>
            <RowNote>{t('generalNote')}</RowNote>
            <ReferralLines t={t} balance={balance.data} />
          </>
        )}
      </div>
    </div>
  );
}
