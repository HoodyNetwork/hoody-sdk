import { Disclosure, Icon, Link, Row, RowNote, Stack, useNow } from '@kit';
import { ServerMark } from './ServerMark';
import { links } from '../links';
import { day, displayHost, subRows } from '../logic';
import type { RawSub } from '../types';
import { say, type T } from './Bits';
import s from './parts.module.css';

/** A complete subscriptions read only. Use the table's own status and renewal wording,
 * including fallback and scheduled changes. Never estimate a renewal from catalogue prices. */
export function AccountSummary({ t, paid }: { t: T; paid: readonly RawSub[] }) {
  const now = useNow(true, 60_000);
  const dates = new Map(paid.map((sub) => [sub.id, sub.paid_through]));
  const everyRow = subRows(paid, null, now);
  const renewing = everyRow.filter((r) => r.renewable && r.renewOn);
  const schedule = renewing.flatMap((row) => {
    const date = dates.get(row.id);
    if (!date || !day(date) || !row.dates || Date.parse(date) <= now) return [];
    return [{ at: Date.parse(date), row, detail: say(t, row.dates) }];
  }).sort((a, b) => a.at - b.at);
  const known = paid.every((r) => !['active', 'provisioning'].includes(r.state) || typeof r.auto_renew === 'boolean');
  const events = (items: typeof schedule) =>
    items.map(({ row, detail }) => {
      const host = displayHost(row, t, everyRow);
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
      {schedule.length ? events(schedule.slice(0, 2)) : <RowNote>{t('overview.noDates')}</RowNote>}
      {schedule.length > 2 && (
        <Disclosure heading={false} title={t('overview.moreDates', { count: schedule.length - 2 })}>
          <Stack gap={2}>{events(schedule.slice(2))}</Stack>
        </Disclosure>
      )}
      <RowNote>
        {known
          ? t('overview.counts', { servers: paid.length, renew: renewing.length })
          : t('overview.countsServers', { servers: paid.length })}
      </RowNote>
      <Link href={links.subscriptions} variant="nav">{t('overview.manage')}</Link>
    </Stack>
  );
}
