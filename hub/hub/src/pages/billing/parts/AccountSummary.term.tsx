import { Link, Row, RowNote, SignText } from '@kit';
import { Box } from '@term/prim';
import { links } from '../links';
import { displayHost } from '../logic';
import { serverDate } from '../inventory';
import type { AccountSummaryProps } from './AccountSummary';
import { say } from './Bits';
import s from './parts.module.css';

/** A rental ending and a plan renewing are different events. Reuse the exact
 * date sentence of each row, including scheduled changes and manual stops. A server on hold is not one of them: in the terminal
 * the band over the page names it, with its date and its payment (HeldServerBands). */
export function AccountSummary({ t, upcoming, now }: AccountSummaryProps) {
  const plans = upcoming.filter((r) => r.kind === 'plan');
  const schedule = upcoming.flatMap((row) => {
    if (!row.paidThrough || !row.dates || Date.parse(row.paidThrough) <= now) return [];
    if (row.kind === 'plan' ? !row.renewable || row.stopSoon : row.kind !== 'metal' || row.chip.k === 'subs.chipOnHold') return [];
    return [{ at: serverDate(row, now), row, detail: say(t, row.dates) }];
  }).sort((a, b) => a.at - b.at);
  if (!schedule.length) return null;
  const events = (items: typeof schedule) =>
    items.map(({ row, detail }) => {
      const host = row.kind === 'plan' ? displayHost(row, t, plans) : row.host || t('servers.unnamed');
      return (
        <Row key={row.id} justify="between" wrap gap={1}>
          {/* Never wider than the column: a long name wraps inside it. */}
          <Box dir="column" shrink={1} minWidth={0} maxWidth="100%">
            <SignText sign={{ pixel: 'server' }} weight="strong"><bdi>{host}</bdi></SignText>
            <RowNote>{detail}</RowNote>
          </Box>
          {row.price && !row.dates?.v?.charge && (row.kind === 'plan' ? row.renewOn : row.dates?.k === 'servers.renewsOn') &&
            <bdi>{say(t, row.price)}</bdi>}
        </Row>
      );
    });
  return (
    <section aria-labelledby="bill-timeline" className={s.walletStats}>
      <Row justify="between" wrap>
        <h2 id="bill-timeline" className={s.cardLabel}><SignText sign={{ pixel: 'clock' }}>{t('overview.timeline')}</SignText></h2>
        <Link href={links.subscriptions} variant="nav">{t('overview.manage')}</Link>
      </Row>
      {events(schedule.slice(0, 2))}
    </section>
  );
}
