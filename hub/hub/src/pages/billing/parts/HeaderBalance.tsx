// The wallet balance in the page header: one reading before Add funds on every view.
// Each view passes its own balance read (Bare metal keeps the read its inspector judges "enough" by, so the header and
// the inspector never disagree); the words, the low rule and the pending mark are decided here, once.
import { HeaderReadout, Link, Row, RowNote, SR_ONLY, StatusPill, useNow, useStrings } from '@kit';
import { useSubs, useTopUpHeld } from '../data';
import { links } from '../links';
import { cents, day, lowBalance } from '../logic';
import { moneyActionInline } from './rowMoney';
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

/** Whether what is in the wallet lasts, in words; null amount: not known, so nothing is said of it. */
export function useBalanceNote(generalCents: number | null, referralCents: number) {
  const t = useStrings(strings);
  const subs = useSubs();
  const { held } = useTopUpHeld();
  const now = useNow(true, LOW_TICK_MS);
  // Low is said only from what was read: the subscriptions as read, and the wallet as read.
  const low = generalCents !== null ? lowBalance(subs.isError ? null : subs.data?.subs, generalCents + referralCents, now) : null;
  const note = low?.kind === 'held' ? t('balance.lowHeld', { count: low.count }) : low?.kind === 'due' ? t('balance.lowDue', { amount: cents(low.cents) }) : low?.kind === 'renewal' ? t('balance.lowRenewal', { amount: cents(low.cents), date: day(low.date) ?? '' }) : held ? t('balance.pending') : undefined;
  return { low, note, held };
}

export function HeaderBalance({ generalCents, referralCents, loading, failed, onRetry, retrying }: HeaderBalanceProps) {
  const t = useStrings(strings);
  const known = !failed && typeof generalCents === 'number';
  const { low, note, held } = useBalanceNote(known ? generalCents : null, referralCents);
  // The terminal readout already fits on one line and reads out the whole note.
  if (known && !loading && !moneyActionInline()) {
    return (
      <div role="group" aria-label={t('balance.aria')}>
        <Row>
          {/* Word and amount are one way to the wallet (owner, 2026-12-31). */}
          <Link href={links.view('wallet')} variant="plain" underlined>
            <Row><RowNote>{t('balance.label')}</RowNote><bdi dir="ltr">{cents(generalCents)}</bdi></Row>
          </Link>
          {low ? (
            <>
              <StatusPill tone="accent" dot tip={note}>{t('balance.low')}</StatusPill>
              <span className={SR_ONLY}>{note}</span>
            </>
          ) : note && <StatusPill tone="neutral" dot>{note}</StatusPill>}
        </Row>
      </div>
    );
  }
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
