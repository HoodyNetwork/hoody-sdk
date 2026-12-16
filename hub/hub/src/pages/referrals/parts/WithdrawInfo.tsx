// Withdraw Referral credit: information only, it sends nothing. The API has
// no withdrawal route or flag, so nothing here says withdrawal is on. Only a Creator opens it (CreditCard offers the
// button to a Creator alone; anyone else reads the inline Creators-only line): one sentence says how to ask (Hoody
// support; no withdrawal switch is described). The rule itself lives in the page FAQ (the dialog links its answer).
// Earning paused adds no rule of its own (neither the API nor the public docs have one): the level decides; Removed
// never sees the button.
import { Dialog } from '@kit';
import { pageFaq } from '../faq';
import type { T } from './types';

export function WithdrawInfo({ t, isOpen, onOpenChange }: { t: T; isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const body = t('withdraw.creator');
  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('withdraw.title')}
      overlayId="referrals-withdraw"
      centered
      size="sm"
      body={body}
      faq={{ item: pageFaq(t).byId.withdraw, label: t('withdraw.more') }}
      primaryLabel={t('withdraw.close')}
      primaryVariant="secondary"
      onPrimary={() => onOpenChange(false)}
      primaryChip={false}
      hideCancel
      initialFocus="primary"
    />
  );
}
