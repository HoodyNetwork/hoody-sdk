// The wallet balance in the page header: one plate before Add funds, the same on Plans, Bare metal and Wallet & usage.
// Each view passes its own balance read (Bare metal keeps the read its inspector judges "enough" by, so the header and
// the inspector never disagree); the words, the low rule and the pending mark are decided here, once.
import { HeaderReadout, useNow, useStrings } from '@kit';
import { useSubs, useTopUpHeld } from '../data';
import { cents, day, lowBalance } from '../logic';
import strings from '../strings.en.json';

export interface HeaderBalanceProps {
  /** The general wallet in cents; null or undefined while it is not known (not read yet, or the read failed). */
  generalCents: number | null | undefined;
  /** Referral credit in cents: it pays servers too, so the low rule counts it. It is not part of the amount shown. */
  referralCents: number;
  /** The read is on its way and there is no current answer. */
  loading: boolean;
  /** The read failed: no amount read earlier is shown. */
  failed: boolean;
  onRetry: () => void;
  /** The retry is running. */
  retrying: boolean;
}

/** How often the low rule looks at the clock again: a renewal comes inside its week on its own. */
const LOW_TICK_MS = 60_000;

export function HeaderBalance({ generalCents, referralCents, loading, failed, onRetry, retrying }: HeaderBalanceProps) {
  const t = useStrings(strings);
  const subs = useSubs();
  const { held } = useTopUpHeld();
  const now = useNow(true, LOW_TICK_MS);
  const known = !failed && typeof generalCents === 'number';
  // Low is said only from what was read: the subscriptions as read, and the wallet as read.
  const low = known ? lowBalance(subs.isError ? null : subs.data?.subs, generalCents + referralCents, now) : null;
  const note = low?.kind === 'held' ? t('balance.lowHeld', { count: low.count }) : low?.kind === 'due' ? t('balance.lowDue', { amount: cents(low.cents) }) : low?.kind === 'renewal' ? t('balance.lowRenewal', { amount: cents(low.cents), date: day(low.date) ?? '' }) : held ? t('balance.pending') : undefined;
  return (
    <HeaderReadout
      label={t('balance.label')}
      value={known ? cents(generalCents) : undefined}
      tone={low ? 'warn' : held ? 'pending' : 'neutral'}
      note={known ? note : undefined}
      loading={loading || (!known && !failed)}
      loadingLabel={t('balance.reading')}
      error={failed ? t('balance.failed') : undefined}
      onRetry={onRetry}
      retrying={retrying}
      aria-label={t('balance.aria')}
    />
  );
}
