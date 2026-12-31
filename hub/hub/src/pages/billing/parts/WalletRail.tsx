// Under the sentence of the sheet: what the wallet pays for, its credits, and the charges confirmed during this visit.
import { Disclosure, Ledger, RowNote, Stack, StatusPill } from '@kit';
import { Term } from '@kit/look';
import { useBalance, useTopUpHeld } from '../data';
import type { T } from './Bits';
import s from './look.module.css';
import type { Receipt } from './Receipt';
import { ReferralLines } from './ReferralLines';

export function WalletBand({ t, receipts }: { receipts: readonly Receipt[]; t: T; banned?: boolean }) {
  const balance = useBalance();
  const { held } = useTopUpHeld();
  return (
    <>
      <span className={s.small}><Term tip={t('wallet.credits')}>{t('wallet.pays')}</Term></span>
      {held && <StatusPill plain dot tone="neutral" wrap>{t('balance.pending')}</StatusPill>}
      {!balance.isError && balance.data && <ReferralLines t={t} balance={balance.data} />}
      {receipts.length > 0 && (
        <div className={s.whole}>
          <Disclosure key={receipts.length} title={t('story.receipts')} level={2} defaultExpanded>
            <Stack gap={2}>
              <RowNote>{t('story.recentHint')}</RowNote>
              <Ledger
                label={t('story.receipts')}
                rows={receipts.map((receipt, i) => ({ id: String(receipts.length - i), label: receipt.detail, amount: receipt.amount }))}
              />
            </Stack>
          </Disclosure>
        </div>
      )}
    </>
  );
}
