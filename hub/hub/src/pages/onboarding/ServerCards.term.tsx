// The servers on offer in the terminal: the cheapest shared plan and the cheapest whole machine, each with its real price, what it
// holds and one button to the list of its kind. Every figure is its read's own (data.ts useOffers); until a price is read, and when
// a read fails, the card says the same without a number.
import { CountryFlag, LinkButton, PlanCard, PlanGrid, StatusPill, formatMemory, formatNumber, formatStorage, useStrings, type PlanCardProps } from '@kit';
import { delivery, links as billing } from '../billing/links';
import { priceText } from './logic';
import type { MetalOffer, OfferRead, SharedOffer } from './offers';
import type * as Web from './ServerCards';
import strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
type Row = NonNullable<PlanCardProps['rows']>[number];

/** No figure to show yet, or none that can be shown: the same card, in words. */
const noPrice = (t: T): PlanCardProps['price'] => ({ amount: t('offer.noPrice'), words: true, note: t('offer.priceLater') });
const fact = (id: string, label: string, value: Row['value'] | undefined): Row[] => (value === undefined ? [] : [{ id, label, value }]);

function sharedPrice(t: T, { term }: SharedOffer): PlanCardProps['price'] {
  const note = term.months === 1 ? t('plans.billedMonthly')
    : term.months === 12 ? t('plans.billedYearly', { total: priceText(term.charge, true) })
    : t('plans.billedEvery', { total: priceText(term.charge, true), months: term.months });
  return { amount: t('offer.from', { price: priceText(term.perMonth) }), per: t('plans.perMonth'), note };
}

function metalPrice(t: T, { monthCents, setupCents, sale, code }: MetalOffer): PlanCardProps['price'] {
  const term = t(sale ? 'offer.metal.sale' : 'offer.metal.term');
  return {
    amount: t('offer.from', { price: priceText(monthCents) }),
    per: t('plans.perMonth'),
    note: setupCents !== null ? `${term} · ${t('offer.metal.fee', { fee: priceText(setupCents) })}` : term,
    ...(code ? { was: priceText(code.listCents), offer: { label: t('offer.metal.code', { pct: formatNumber(code.percentOff) }) } } : {}),
  };
}

/** At once is only one in stock: a pre-order that lists no wait says one hour. */
function deliveryText(t: T, { kind, deliveryHours }: MetalOffer['machine']): string | null {
  const d = delivery(deliveryHours);
  if (d.k === 'now' && kind !== 'stock') return t('offer.metal.hours', { n: 1 });
  return d.k === 'now' ? t('offer.metal.instant') : d.k === 'hours' ? t('offer.metal.hours', { n: d.n }) : d.k === 'days' ? t('offer.metal.days', { n: d.n }) : null;
}

export const ServerCards: typeof Web.ServerCards = ({ shared, metal, reads, accent }) => {
  const t = useStrings(strings);
  // The accent stands on the first offer there is something to buy from.
  const first = shared && reads.shared.state !== 'none' ? 'shared' : 'metal';
  return (
    <PlanGrid columns={2} aria-label={t('offer.label')} role="group" data-offers="">
      {shared && <SharedCard t={t} read={reads.shared} accent={accent} />}
      {metal && <MetalCard t={t} read={reads.metal} accent={accent && first === 'metal'} ink={accent && first === 'shared'} />}
    </PlanGrid>
  );
};

function SharedCard({ t, read, accent }: { t: T; read: OfferRead<SharedOffer>; accent: boolean }) {
  const offer = read.state === 'offer' ? read.offer : null;
  const card = { name: offer?.plan.title || t('offer.shared'), subTitle: t('offer.shared.body'), offerFirst: true } as const;
  if (read.state === 'none') return <PlanCard {...card} actionNote={t('plans.none')} />;
  const facts = offer?.plan.facts;
  return (
    <PlanCard
      {...card}
      tone={accent ? 'accent' : 'default'}
      price={offer ? sharedPrice(t, offer) : noPrice(t)}
      action={<LinkButton variant={accent ? 'primary' : 'secondary'} literal wrap iconEnd="arrow-right" href={billing.view('plans')}>{t('offer.shared.go')}</LinkButton>}
      rows={facts ? [
        ...fact('cores', t('plans.cores'), facts.cores === undefined ? undefined : formatNumber(facts.cores)),
        ...fact('ram', t('plans.memory'), facts.ram === undefined ? undefined : formatMemory(facts.ram)),
        ...fact('disk', t('plans.disk'), facts.disk === undefined ? undefined : formatStorage(facts.disk)),
        ...fact('computers', t('plans.computers'), facts.computers === undefined ? undefined : t('offer.shared.computers', { n: formatNumber(facts.computers) })),
      ] : waitingRows(read, t, 'plans.cores', 'plans.computers')}
    />
  );
}

function MetalCard({ t, read, accent, ink }: { t: T; read: OfferRead<MetalOffer>; accent: boolean; ink: boolean }) {
  const card = { name: t('offer.metal'), subTitle: t('offer.metal.body'), offerFirst: true } as const;
  if (read.state === 'none') return <PlanCard {...card} actionNote={t('offer.metal.none')} />;
  const offer = read.state === 'offer' ? read.offer : null;
  const m = offer?.machine;
  const when = m ? deliveryText(t, m) : null;
  const disk = m && (m.diskSummary || (m.diskGb === null ? undefined : formatStorage(m.diskGb)));
  return (
    <PlanCard
      {...card}
      tone={accent ? 'accent' : 'default'}
      inkAction={ink}
      marks={when ? <StatusPill tone="neutral" plain>{when}</StatusPill> : undefined}
      price={offer ? metalPrice(t, offer) : noPrice(t)}
      action={<LinkButton variant={accent ? 'primary' : 'secondary'} literal wrap iconEnd="arrow-right" href={billing.servers()}>{t('offer.metal.go')}</LinkButton>}
      rows={m ? [
        ...fact('cores', t('offer.cores'), m.cores === null ? undefined : formatNumber(m.cores)),
        ...fact('ram', t('plans.memory'), m.ramGb === null ? undefined : formatMemory(m.ramGb)),
        ...fact('disk', t('plans.disk'), disk || undefined),
        ...fact('place', t('offer.place'), m.country || m.city ? <CountryFlag code={m.country}>{m.city || undefined}</CountryFlag> : undefined),
      ] : waitingRows(read, t, 'offer.cores', 'offer.place')}
    />
  );
}

/** The facts' lines while the read is out, so the cards keep their height when it answers; none after a failed read. */
function waitingRows(read: OfferRead<unknown>, t: T, cores: 'plans.cores' | 'offer.cores', last: 'plans.computers' | 'offer.place'): Row[] {
  if (read.state !== 'pending') return [];
  return [{ id: 'cores', label: t(cores), value: '…' }, { id: 'ram', label: t('plans.memory'), value: '…' }, { id: 'disk', label: t('plans.disk'), value: '…' }, { id: 'last', label: t(last), value: '…' }];
}
