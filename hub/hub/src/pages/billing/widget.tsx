// Home widget "Billing": the wallet balance and the paid servers that need money first, in 32 px rows, with View all.
// A balance or a list that did not load is said to have not loaded (Try again), never shown as 0 or as "no servers".
// The card's own frame carries "View all", so the body has none. A framed Hub reads nothing here: Billing is a sensitive page and opens in the Hub's own tab.
import { EmptyState, ErrorState, LinkButton, RowNote, Skeleton, type Tone, When, WidgetList, WidgetRow, WidgetStat, compactFootprint, formatRelative, useCardFootprint, useNow, useStrings } from '@kit';
import { isFramed } from '@core';
import { useBalance, useSubs } from './data';
import { displayHost, refusedHere, usd } from './logic';
import { links } from './links';
import strings from './strings.en.json';
import s from './widget.module.css';
import { WIDGET_ROWS, widgetSubs } from './widget.logic';
import type { SubRow } from './logic';
import type { Balance } from './data';
import type { RawSub } from './types';

const toneOf = (t: SubRow['tone']): Tone => (t === 'busy' ? 'info' : t === 'muted' ? 'neutral' : t);

export default function BillingWidget() {
  return isFramed() ? <Framed /> : <Body />;
}

function Framed() {
  const t = useStrings(strings);
  return <EmptyState size="compact" icon="hoody-balance" title={t('widget.framed')} action={<LinkButton size="sm" href={window.location.href}>{t('top.framedOpen')}</LinkButton>} />;
}

function Body() {
  const t = useStrings(strings);
  const now = useNow(true, 60_000);
  const balance = useBalance();
  const subs = useSubs();
  const compact = compactFootprint(useCardFootprint());
  if (balance.isPending && subs.isPending) return <Skeleton variant="widget" />;
  // Every live row, so two unnamed servers on one plan read apart here as they do in the list; the widget lists the
  // first ones (the same order, read once).
  const everyRow = subs.data ? widgetSubs(subs.data.subs as RawSub[], Infinity, now) : [];
  // A theme's xs footprint draws the compact form: the balance and the one server that needs money first (same reads).
  const rows = everyRow.slice(0, compact ? 1 : WIDGET_ROWS);
  // A refresh that failed leaves the last read on screen: say it is not current, with a way to read again.
  const stale = (balance.isError && !!balance.data) || (subs.isError && !!subs.data);
  const locked = balance.isError && !balance.data && refusedHere(balance.error);
  const refresh = () => {
    if (balance.isError) void balance.refetch();
    if (subs.isError) void subs.refetch();
  };
  return (
    <>
      {balance.isPending ? (
        <Skeleton rows={1} variant="text" />
      ) : balance.isError && !balance.data ? (
        // A sign-in whose key may not read the wallet: said once and shortly. Reading again would be refused again.
        <ErrorState size="compact" title={t(locked ? 'widget.locked' : 'balanceErr')} onRetry={locked ? undefined : () => void balance.refetch()} />
      ) : (
        <WidgetStat value={usd((balance.data as Balance).general)} caption={t('widget.balance')} />
      )}
      {subs.isPending ? (
        <Skeleton rows={2} variant="widget" />
      ) : subs.isError && !subs.data ? (
        locked && refusedHere(subs.error) ? null : <ErrorState size="compact" title={t('subs.loadErr')} onRetry={refusedHere(subs.error) ? undefined : () => void subs.refetch()} />
      ) : rows.length > 0 ? (
        <>
          {compact ? null : <p className={s.section}>{t('widget.servers')}</p>}
          <WidgetList label={t('widget.servers')}>
            {rows.map((r) => {
              const needsPill = r.pay !== null || r.tone === 'warn' || r.tone === 'danger';
              const meta = needsPill
                ? undefined
                : r.paidThrough
                  ? <When at={r.paidThrough} text={t(r.renewOn ? 'widget.renewsIn' : 'widget.endsIn', { when: formatRelative(r.paidThrough, now) })} />
                  : r.dates
                    ? t(r.dates.k, r.dates.v)
                    : undefined;
              return (
                <WidgetRow
                  key={r.id}
                  label={displayHost(r, t, everyRow)}
                  href={links.subscriptions}
                  tone={toneOf(r.tone)}
                  meta={meta}
                  pill={needsPill ? { tone: toneOf(r.tone), text: t(r.chip.k, r.chip.v) } : undefined}
                />
              );
            })}
          </WidgetList>
        </>
      ) : subs.data?.partial ? null : (
        <EmptyState size="compact" title={t('widget.none')} action={<LinkButton size="sm" href={links.funds()} variant="secondary">{t('widget.funds')}</LinkButton>} />
      )}
      {subs.data?.partial && <RowNote>{t('subs.partial', { shown: subs.data.partial.shown, total: subs.data.partial.total })}</RowNote>}
      {stale && <ErrorState size="compact" title={t('widget.stale')} onRetry={[balance, subs].some((q) => q.isError && !!q.data && !refusedHere(q.error)) ? refresh : undefined} />}
    </>
  );
}
