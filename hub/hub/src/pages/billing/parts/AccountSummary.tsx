import { Icon, Link, Row, RowNote, Stack } from '@kit';
import { ServerMark } from './ServerMark';
import { links } from '../links';
import { displayHost } from '../logic';
import type { ServerRow } from '../inventory';
import { say, type T } from './Bits';
import s from './parts.module.css';

/** A rental ending and a plan renewing are different events. Reuse the exact
 * date sentence of each row, including scheduled changes and manual stops. */
export function AccountSummary({ t, upcoming }: { t: T; upcoming: readonly ServerRow[] }) {
  const plans = upcoming.filter((r) => r.kind === 'plan');
  const schedule = upcoming.flatMap((row) => {
    if (!row.paidThrough || !row.dates) return [];
    // In the order of the dates shown: a dedicated rental renewing from the wallet shows its first attempt, a day before
    // its end, so that attempt is its place in the list.
    const attempt = row.kind === 'metal' && row.dates.k === 'servers.renewsOn' && row.renew?.nextAt ? Date.parse(row.renew.nextAt) : NaN;
    const end = Date.parse(row.paidThrough);
    return [{ at: attempt < end ? attempt : end, row, detail: say(t, row.dates) }];
  }).sort((a, b) => a.at - b.at);
  const events = (items: typeof schedule) =>
    items.map(({ row, detail }) => {
      const host = row.kind === 'plan' ? displayHost(row, t, plans) : row.host || t('servers.unnamed');
      return (
        <div key={row.id} className={s.renewal}>
          <ServerMark name={host} />
          <Stack gap={1}>
            <bdi className={s.name}>{host}</bdi>
            <RowNote>{detail}</RowNote>
          </Stack>
        </div>
      );
    });
  return (
    <Stack gap={3}>
      <Row gap={2}><Icon name="calendar" size="sm" /><bdi role="heading" aria-level={2} className={s.cardLabel}>{t('overview.timeline')}</bdi></Row>
      {events(schedule.slice(0, 2))}
      <Link href={links.subscriptions} variant="nav">{t('overview.manage')}</Link>
    </Stack>
  );
}
