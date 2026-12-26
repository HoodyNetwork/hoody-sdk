// One order (a registration or a renewal): where it is, and what happened. An order on its way is read again every few
// seconds for a few minutes, then by Check status; it is never sent again from here. A finished one says the outcome in
// the words the person needs: the domain is theirs (and the owner email to confirm), or it was refused and the money is
// back in the wallet. While the result is being confirmed, it says the charge was made once and that nothing is refunded
// until the result is known. A registration or renewal still open after CONFIRMING_AFTER_MS says it is still being
// confirmed with the registry (only once the registry's acceptance is recorded) or taking longer than usual (anything
// else), and that a payment that fails is refunded. A refusal whose refund amount is not shown says only that it was refunded.
import { AnatomySection, Band, Button, DetailPage, Facts, Icon, PageLinkTo, StatusPill, When, formatDateTime, maskId, useStrings, type Tone } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { invalidate, useDomain, useOrder } from '../data';
import { links } from '../links';
import { CURRENT_STATUSES, cents, openOrderStage, orderOpen, type Order, type OrderStatus, type WhoisPrivacy } from '../logic';
import strings from '../strings.en.json';
import { Amount } from './Collection';
import { formatDay, useStillConfirming, verifyBand, type T } from './common';
/** How long an order on its way is read again by itself (then Check status reads it). */
const POLL_FOR_MS = 3 * 60_000;

export const ORDER_TONE: Readonly<Record<OrderStatus | 'other', Tone>> = {
  queued: 'info', submitted: 'info', waiting_registry: 'info', completed: 'ok', failed: 'warn', other: 'neutral',
};
/** The order's state in one word: "Confirming" while the result is being confirmed, whatever the status says. */
export const orderWord = (t: T, o: Pick<Order, 'status' | 'outcomePending'>): string => (o.outcomePending ? t('order.status.confirming') : t(`order.status.${o.status}`));
/** What the order is: "Registration, 1 year" / "Renewal, 2 years". */
export const orderWhat = (t: T, o: Pick<Order, 'kind' | 'years'>): string =>
  o.years !== null ? t(`order.kind.${o.kind}Years`, { count: o.years }) : t(`order.kind.${o.kind}`);
/** The refund's words: the amount back in the wallet (and the part that paid off credit owed), none, or not shown. */
export const refundWords = (t: T, o: Pick<Order, 'refund' | 'status' | 'refundDebtCents'>): string | null => {
  if (o.refund === 'hidden') return null;
  if (o.refund === null) return o.status === 'failed' ? t('order.refund.none') : null;
  const debt = o.refundDebtCents ?? 0;
  if (debt > 0) return t('order.refund.backWithDebt', { price: cents(Math.max(0, o.refund.amountCents - debt)) ?? '', debt: cents(debt) ?? '' });
  return t('order.refund.back', { price: cents(o.refund.amountCents) ?? '' });
};

/** A registration's WHOIS privacy as its receipt says it: on, requested (being applied), off, or not available. */
export function receiptPrivacy(t: T, name: string, p: WhoisPrivacy): string {
  if (p.status === 'unavailable') return t('receipt.privacyNone', { name });
  // Declined at checkout: off, also while the registry is still being told (never "requested").
  if (p.enabled === false) return t('privacy.off');
  if (p.status === 'updating' || p.status === null || p.status === 'other' || p.enabled === null) return t('receipt.privacyRequested');
  return p.enabled ? t('receipt.privacyOn', { name }) : t('privacy.off');
}

export function OrderScreen({ id }: { id: string }) {
  const t = useStrings(strings);
  const [start] = useState(() => Date.now());
  const [polling, setPolling] = useState(true);
  const q = useOrder(id, polling);
  const o = q.data;
  // Read again by itself only while it is on its way, and only for a few minutes; never after a refusal (an order that
  // is not on the account, a failed read: the screen says so and offers its own Try again).
  const within = Date.now() - start < POLL_FOR_MS;
  const keepPolling = !q.error && within && (o === undefined || orderOpen(o));
  useEffect(() => {
    if (polling !== keepPolling) setPolling(keepPolling);
  }, [polling, keepPolling]);
  // The order's own domain row (by its id: a name may since be registered again), read again when the order finishes.
  const domainRef = o ? (o.domainId ?? o.name) : '';
  const domain = useDomain(domainRef);
  const d = o && domain.data && (o.domainId ? domain.data.id === o.domainId : domain.data.name === o.name) ? domain.data : null;
  const wasOpen = useRef<boolean | null>(null);
  useEffect(() => {
    if (!o) return;
    if (wasOpen.current === true && !orderOpen(o)) void invalidate(['domain', 'domains']);
    wasOpen.current = orderOpen(o);
  }, [o]);
  // A registration or renewal open past its few minutes says so: one wake-up at that time (reading the order again, as
  // its own polling has stopped by then), no clock.
  const timed = !!o && orderOpen(o) && (o.kind === 'register' || o.kind === 'renew');
  const late = useStillConfirming(o?.createdAt, timed, () => void q.refetch());
  // A current row opens by its name; an ended one (or one not read yet) by its id, as the list does.
  const domainHref = o ? links.domain(d && CURRENT_STATUSES.has(d.status) ? d.name : (o.domainId ?? o.name)) : '';
  const crumbs = [
    { label: t('title'), href: '/domains' },
    ...(o ? [{ label: o.name, href: domainHref, literal: true }] : []),
    { label: o ? t(`order.kind.${o.kind}`) : t('order.titleBare') },
  ];
  const title = !o ? t('order.titleBare')
    : o.kind === 'renew' ? t('order.title.renew', { name: o.name })
      : o.kind === 'register' ? t('order.title.register', { name: o.name })
        : t('order.title.other', { name: o.name });
  if (q.isPending) return <DetailPage header={{ title, breadcrumbs: crumbs }} state={{ kind: 'loading' }} />;
  if (q.error?.code === 'DOMAIN_ORDER_NOT_FOUND') {
    return <DetailPage header={{ title, breadcrumbs: crumbs }} state={{ kind: 'notHere', title: t('order.goneTitle'), body: t('order.goneBody') }} />;
  }
  if (q.error || !o) return <DetailPage header={{ title, breadcrumbs: crumbs }} state={{ kind: 'failed', error: q.error, onRetry: () => void q.refetch() }} />;
  const open = orderOpen(o);
  const recheck = (
    <Button size="sm" icon="reload" busy={q.isFetching} onPress={() => void q.refetch()}>
      {t('order.checkStatus')}
    </Button>
  );
  const toDomain = <PageLinkTo href={domainHref}>{t('order.openDomain', { name: o.name })}</PageLinkTo>;
  // A finished registration: the domain's own state. Still the account's: until when, and the owner email as the
  // Overview says it (its deadline, overdue or stopped; nothing for a confirmed owner). No longer the account's (moved
  // away, deleted): only that the registration was done. Not read: that it is registered, nothing more.
  const current = d !== null && CURRENT_STATUSES.has(d.status);
  const registered = !d ? t('order.band.registered', { name: o.name })
    : !current ? t('order.band.registeredEnded', { name: o.name })
      : [d.expiresAt ? t('order.band.yoursPlain', { name: o.name, date: formatDay(d.expiresAt) }) : t('order.band.registered', { name: o.name }), verifyBand(t, d)].filter(Boolean).join(' ');
  // What went back to the wallet: the refund less the part that paid off credit owed (said after it).
  const debt = o.refundDebtCents ?? 0;
  const refundBack = o.refund !== null && o.refund !== 'hidden' ? cents(Math.max(0, o.refund.amountCents - debt)) : null;
  const debtLine = debt > 0 && o.refund !== null && o.refund !== 'hidden' ? ` ${t('order.band.debtPaid', { debt: cents(debt) ?? '' })}` : '';
  // A registration or renewal open past its few minutes: accepted by the registry and its result awaited, it is still
  // being confirmed with the registry; otherwise (not sent yet, being sent, or an outcome being confirmed: none proves it
  // reached the registry) it is taking longer than usual. Either way the payment is refunded if it fails.
  const accepted = openOrderStage(o) === 'accepted';
  const lateWords = (kind: 'register' | 'renew'): string => (kind === 'renew'
    ? t(accepted ? 'order.band.renewingConfirming' : 'order.band.renewingSlow', { name: o.name })
    : t(accepted ? 'order.band.registeringConfirming' : 'order.band.registeringSlow', { name: o.name }));
  const band = late && (o.kind === 'register' || o.kind === 'renew') ? (
    <Band tone="neutral" icon="hourglass" actions={recheck} /* noDetails: a state of the order, not a failed request */>
      {lateWords(o.kind)}
    </Band>
  ) : o.outcomePending ? (
    <Band tone="neutral" icon="hourglass" actions={recheck} /* noDetails: a state of the order, not a failed request */>
      {t('order.band.confirming')}
    </Band>
  ) : open ? (
    <Band tone="neutral" icon="hourglass" actions={recheck} /* noDetails: a state of the order, not a failed request */>
      {o.kind === 'renew' ? t('order.band.renewing', { name: o.name })
        : o.kind === 'register' ? t('order.band.registering', { name: o.name })
          : t('order.band.otherOpen', { name: o.name })}
    </Band>
  ) : o.status === 'completed' ? (
    <Band tone="ok" icon="check" actions={toDomain} /* noDetails: a state of the order, not a failed request */>
      {o.kind === 'renew'
        // The expiry this order settled at, never the domain's current one (a later renewal moves that).
        ? o.resultExpiresAt ? t('order.band.renewed', { name: o.name, date: formatDay(o.resultExpiresAt) }) : t('order.band.renewedUndated', { name: o.name })
        : o.kind !== 'register' ? t('order.band.otherDone', { name: o.name })
          : registered}
    </Band>
  ) : o.status === 'failed' ? (
    <Band tone="warn" icon="warn" actions={o.kind === 'renew' ? toDomain : undefined} /* noDetails: a state of the order, not a failed request */>
      {o.kind === 'renew'
        ? refundBack ? t('order.band.renewRefused', { price: refundBack }) : t('order.band.renewRefusedNoAmount')
        : o.kind !== 'register' ? refundBack ? t('order.band.otherRefused', { price: refundBack }) : t('order.band.otherRefusedNoAmount')
          // The registry refused what was sent: said so, without blaming the name (the order does not say whether the name
          // or the owner's details were refused); anything else (nothing reached it, support settled it) is neutral.
          : o.failure === 'refused'
            ? refundBack ? t('order.band.registryRefused', { price: refundBack }) : t('order.band.registryRefusedNoAmount')
            : refundBack ? t('order.band.refused', { price: refundBack }) : t('order.band.refusedNoAmount')}
      {debtLine}
    </Band>
  ) : null;
  const refund = refundWords(t, o);
  // The refusal band already says a full refund to the wallet; show the Refund row only when there is a debt split or no refund.
  const showRefundRow = refund !== null && !(o.status === 'failed' && o.refund !== null && o.refund !== 'hidden' && debt === 0);
  const finishedDiffers = Boolean(o.completedAt && (!o.createdAt || formatDateTime(o.completedAt) !== formatDateTime(o.createdAt)));
  return (
    <DetailPage
      header={{ title, appearance: 'display', leading: <Icon name="page-domains" />, breadcrumbs: crumbs, meta: <StatusPill plain tone={o.outcomePending ? 'info' : ORDER_TONE[o.status]} dot>{orderWord(t, o)}</StatusPill> }}
      banner={band ?? undefined}
      state={{ kind: 'ready' }}
    >
      <AnatomySection id="domains-order" title={t('order.facts')} state={{ kind: 'ready' }}>
        <Facts
          layout="spec"
          label={t('order.facts')}
          items={[
            { label: t('order.f.what'), value: orderWhat(t, o) },
            { label: t('order.f.domain'), value: o.name },
            ...(o.totalCents !== null ? [{ label: t('order.f.charged'), value: <Amount value={cents(o.totalCents) ?? t('notYet')} /> }] : []),
            ...(showRefundRow ? [{ label: t('order.f.refund'), value: refund }] : []),
            ...(o.createdAt ? [{ label: t('order.f.placed'), value: <When at={o.createdAt} /> }] : []),
            ...(finishedDiffers && o.completedAt ? [{ label: t('order.f.finished'), value: <When at={o.completedAt} /> }] : []),
            // A registration done: where its WHOIS privacy stands now (requested until it is applied; never a claim about
            // what public WHOIS shows).
            ...(o.kind === 'register' && o.status === 'completed' && current && d?.whoisPrivacy ? [{ label: t('privacy.title'), value: receiptPrivacy(t, o.name, d.whoisPrivacy) }] : []),
            { label: t('order.f.id'), value: maskId(o.id), copy: o.id },
          ]}
        />
      </AnatomySection>
    </DetailPage>
  );
}
