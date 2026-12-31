// The inspector uses the order snapshot, including its original quote and delivery promise.
import {
  Button, DetailBody, DetailFooter, Facts, Ledger, Link, NotifyHint, RowNote, Stack, SubSection, Track, TrackStep, When,
  followPageLink, formatDateTime, formatNumber, useGo, usePageLink, useStrings, type Fact,
} from '@kit';
import { links as billing } from '../../links';
import billingStrings from '../../strings.en.json';
import { type Reservation, delivery, overdue, reservationMoney } from '../logic';
import strings from '../strings.en.json';
import { reservationDeadline, reservationSpecs } from './ReservationRows';
import { deliveryText } from './words';

export interface ReservationDetailProps {
  reservation: Reservation;
  now: number;
}

/** Show the order's progress, receipt and rental terms without a second read. */
export function ReservationDetail({ reservation: r, now }: ReservationDetailProps) {
  const t = useStrings(strings);
  const bt = useStrings(billingStrings);
  const q = r.quoted;
  const dash = t('res.dash');
  const late = overdue(r, now);
  const pending = r.state === 'pending';
  const computers = usePageLink('computers');
  const deadline = r.readyBy === null ? undefined : (
    <When at={r.readyBy} text={reservationDeadline(t, r, now, formatDateTime(r.readyBy))} />
  );
  const specs = reservationSpecs(t, r);
  const terms: Fact[] = [
    // Once it is over, the promised date is a term of the order, no step of its own.
    ...(!pending && deadline ? [{ label: t('col.delivery'), value: deadline }] : []),
    { label: t('col.res.term'), value: r.days === null ? dash : t('res.days', { n: formatNumber(r.days) }) },
    ...(specs ? [{ label: t('col.res.specs'), value: specs }] : []),
    ...(q.deliveryHours !== null ? [{ label: t('res.fact.delivery'), value: deliveryText(t, delivery(q.deliveryHours)) }] : []),
    ...(q.setupMinutes !== null ? [{ label: t('res.fact.setup'), value: t('res.minutes', { n: formatNumber(q.setupMinutes) }) }] : []),
    // A zero-day hold means deletion at the end of the term.
    ...(q.holdDays !== null ? [{ label: t('term.after'), value: q.holdDays > 0 ? t('term.hold', { count: q.holdDays }) : t('term.hold.none'), wide: true }] : []),
  ];
  // A caller without billing access receives no amounts. A reported zero is still a real amount.
  const m = reservationMoney(q, r.paidCents);
  const quoted = [
    ...(q.rentalCents === null ? [] : [{ id: 'rental', label: t('res.fact.rental'), amount: m.rental }]),
    ...(q.setupFeeCents === null ? [] : [{ id: 'setup', label: t('res.fact.setupFee'), amount: m.setup }]),
  ];
  const hasMoney = quoted.length > 0 || r.paidCents !== null;
  const delivered: Fact[] = [
    ...(r.serverId ? [{ label: t('res.fact.server'), id: r.serverId }] : []),
    ...(r.rentalId ? [{ label: t('res.fact.rentalId'), id: r.rentalId }] : []),
  ];
  return (
    <DetailBody>
      <Stack gap={4}>
        <Stack gap={2}>
          <Track label={t('res.timeline')} open={pending ? 'delivery' : null}>
            <TrackStep id="ordered" name={t('res.fact.ordered')} state="done"
              result={r.createdAt ? <When at={r.createdAt} text={formatDateTime(r.createdAt)} /> : undefined} />
            {/* The amount is the Payment section's; the timeline only marks the step. */}
            {r.paidCents !== null && <TrackStep id="paid" name={t('col.res.paid')} state="done" />}
            {pending ? (
              <TrackStep id="delivery" name={t(late ? 'res.late' : 'res.waiting')} state="wait" tone={late ? 'warn' : undefined} why={deadline} />
            ) : null}
            {!pending && <TrackStep id="outcome" name={t(r.state === 'fulfilled' ? 'res.delivered' : 'res.returned')} state="done" />}
          </Track>
          {pending ? (
            <>
              {/* On time, the step above says it all. */}
              {late && <RowNote>{t('res.lateHint')}</RowNote>}
              {late && <RowNote>{bt('mkt.preorderProtect')}</RowNote>}
              <NotifyHint kind="purchase" />
            </>
          ) : r.state === 'refunded' ? (
            <RowNote>{t('res.returnHint')}</RowNote>
          ) : computers && !r.serverId && <RowNote>{t('res.doneHint')}</RowNote>}
          {r.state === 'fulfilled' && <Link href={billing.subscriptions} variant="nav">{bt('overview.manage')}</Link>}
        </Stack>
        {delivered.length ? (
          <SubSection title={t('res.detail.delivered')}>
            <Facts layout="spec" columns={1} items={delivered} label={t('res.detail.delivered')} />
          </SubSection>
        ) : null}
        <SubSection title={t('res.detail.paid')}>
          {hasMoney
            ? <Ledger label={t('res.detail.paid')} rows={quoted} total={r.paidCents === null ? undefined : { label: t('col.res.paid'), amount: m.paid }} />
            // The API leaves every amount out for a caller who may not read financials: hidden here, as in the list.
            : <RowNote>{t('res.notShown')}</RowNote>}
        </SubSection>
        <SubSection title={t('res.detail.terms')}>
          <Facts layout="spec" columns={1} items={terms} label={t('res.detail.terms')} />
        </SubSection>
      </Stack>
    </DetailBody>
  );
}

/** Open the computers on this server when the destination and server are both known. */
export function ReservationFooter({ reservation: r }: { reservation: Reservation }) {
  const t = useStrings(strings);
  const go = useGo();
  const computersLink = usePageLink('computers');
  const serverId = r.serverId;
  if (!serverId || !computersLink) return null;
  return (
    <DetailFooter>
      <Button variant="primary" onPress={() => (computersLink.kind === 'hub' ? go(`${computersLink.href}?server=${encodeURIComponent(serverId)}`) : followPageLink(computersLink, go))}>
        {t('res.viewServer')}
      </Button>
    </DetailFooter>
  );
}
