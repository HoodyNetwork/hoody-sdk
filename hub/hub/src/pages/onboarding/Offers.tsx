// The two ways to a paid server, side by side, for an account with no computer: the cheapest shared plan and the cheapest
// whole machine on sale now, each with its real price, what it holds and one button. Shown on Get started and on Home's
// setup card (web and terminal: the kit's plan card draws both). Every figure is its read's own (data.ts useOffers).
// A button leads to the list of its kind, with nothing chosen there: the person compares and picks on that page.
// Until a price is read, and when a read fails, the card says the same without a number.
// A card this session may not buy from is left out; with neither, the kit's line says where to go.
import { hostEnv, isFramed, useCan } from '@core';
import { CountryFlag, FreePlanAvailability, Heading, LinkButton, PlanCard, PlanGrid, RowNote, Stack, StatusPill, Widget, formatMemory, formatNumber, formatStorage, usePageLink, useStrings, type PlanCardProps } from '@kit';
import { delivery, links as billing } from '../billing/links';
import { Arrival } from './arrival';
import s from './arrival.module.css';
import { useOffers } from './data';
import { Included } from './Included';
import { priceText, type Stage } from './logic';
import type { MetalOffer, OfferRead, SharedOffer } from './offers';
import { OrLine } from './OrLine';
import strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
type Row = NonNullable<PlanCardProps['rows']>[number];

/** The offers this session can buy here: the page is served, not framed, an account session holds the permission. */
export function useOfferWays(): { shared: boolean; metal: boolean; any: boolean } {
  const page = usePageLink('billing');
  const owner = useCan('account');
  const plans = useCan('financial.subscriptions.purchase');
  const rent = useCan('financial.server_rental.rent_servers');
  const open = !!page && owner && !isFramed();
  return { shared: open && plans, metal: open && rent, any: open && (plans || rent) };
}

/** Whether the offers have something to sell: no only once every read this session has says there is nothing. A read that
 *  is out or failed is no such answer. `show`: whether the page shows the offers at all (nothing is read otherwise). */
export function useOnSale(show: boolean): boolean {
  const { shared, metal } = useOfferWays();
  const reads = useOffers(show && shared, show && metal);
  return !show || (shared && reads.shared.state !== 'none') || (metal && reads.metal.state !== 'none');
}

/** The offer the page's accent stands on: the first one there is something to buy from. The button of a step above the
 *  offers that leads to the same place (Home's Start here), or null with nothing to buy. `show`: as useOnSale's. */
export function useFirstOffer(show: boolean): { label: string; href: string } | null {
  const t = useStrings(strings);
  const { shared, metal } = useOfferWays();
  const reads = useOffers(show && shared, show && metal);
  if (!show) return null;
  if (shared && reads.shared.state !== 'none') return { label: t('offer.shared.go'), href: billing.view('plans') };
  return metal && reads.metal.state !== 'none' ? { label: t('offer.metal.go'), href: billing.servers() } : null;
}

/** The setup card's title and line where the offers are what it is about (an account asked for an invite code), what a
 *  code gives, and the words of the press that leads to its field. */
export function useOfferWords(): { title: string; body: string; code: string; haveCode: string } {
  const t = useStrings(strings);
  return { title: t('offer.title'), body: t('offer.body'), code: t('offer.code'), haveCode: t('offer.haveCode') };
}

export interface OffersProps {
  /** The page's one accent stands on the first offer. Off while another control of the page holds it. */
  accent?: boolean;
  /** Words over the cards, where the card's own title speaks of something else: `queue` for a person in line for a free
   *  server (who keeps the place), `other` for any other state. */
  intro?: 'queue' | 'other';
}

/** No figure to show yet, or none that can be shown: the same card, in words. */
const noPrice = (t: T): PlanCardProps['price'] => ({ amount: t('offer.noPrice'), words: true, note: t('offer.priceLater') });
const fact = (id: string, label: string, value: Row['value'] | undefined): Row[] => (value === undefined ? [] : [{ id, label, value }]);

function sharedPrice(t: T, { term }: SharedOffer): PlanCardProps['price'] {
  const note = term.months === 1 ? t('plans.billedMonthly')
    : term.months === 12 ? t('plans.billedYearly', { total: priceText(term.charge, true) })
    : t('plans.billedEvery', { total: priceText(term.charge, true), months: term.months });
  return { amount: t('offer.from', { price: priceText(term.perMonth) }), per: t('plans.perMonth'), note };
}

function metalPrice(t: T, { monthCents, setupCents, sale }: MetalOffer): PlanCardProps['price'] {
  const term = t(sale ? 'offer.metal.sale' : 'offer.metal.term');
  return {
    amount: t('offer.from', { price: priceText(monthCents) }),
    per: t('plans.perMonth'),
    note: setupCents !== null ? `${term} · ${t('offer.metal.fee', { fee: priceText(setupCents) })}` : term,
  };
}

function deliveryText(t: T, hours: number | null): string | null {
  const d = delivery(hours);
  return d.k === 'now' ? t('offer.metal.instant') : d.k === 'hours' ? t('offer.metal.hours', { n: d.n }) : d.k === 'days' ? t('offer.metal.days', { n: d.n }) : null;
}

export function Offers({ accent = true, intro }: OffersProps) {
  const t = useStrings(strings);
  const { shared, metal, any } = useOfferWays();
  const reads = useOffers(shared, metal);
  if (!any) return <FreePlanAvailability mode="choices" compact />;
  // The accent stands on the first offer there is something to buy from.
  const first = shared && reads.shared.state !== 'none' ? 'shared' : 'metal';
  const sells = first === 'shared' || (metal && reads.metal.state !== 'none');
  return (
    <Stack gap={3}>
      {intro && (
        <Stack gap={1}>
          <Heading>{t(intro === 'queue' ? 'skip.action' : 'skip.title')}</Heading>
          {intro === 'queue' && <RowNote>{t('plans.notice')}</RowNote>}
        </Stack>
      )}
      <Stack gap={4}>
        {sells && <Included />}
        <PlanGrid columns={2} aria-label={t('offer.label')} role="group" data-offers="">
          {/* Both lead into Plans & Billing, which this load serves: useOfferWays asked usePageLink. */}
          {shared && <SharedCard t={t} read={reads.shared} accent={accent} href={billing.view('plans')} />}
          {metal && <MetalCard t={t} read={reads.metal} accent={accent && first === 'metal'} ink={accent && first === 'shared'} href={billing.servers()} />}
        </PlanGrid>
      </Stack>
    </Stack>
  );
}

/** The head of the other way in, under the offers: "or", then what an invite code gives. The field or the button for it
 *  follows. Not drawn where nothing is on sale: the code is then the only way. `title`, `note`: for a refused code, that
 *  it did not work (where no field says it) and what to do about it. */
export function OrInvite({ title, note }: { title?: string; note?: string }) {
  const t = useStrings(strings);
  return (
    <>
      <OrLine>{t('offer.or')}</OrLine>
      <div className={s.other}>
        <Stack gap={1}>
          <Heading>{title ?? t('offer.codeTitle')}</Heading>
          <RowNote>{note ?? t('offer.code')}</RowNote>
        </Stack>
      </div>
    </>
  );
}

/** An account the Free plan is not open to: the whole setup card is the two offers. Only where useOfferWays says `any`
 *  and something is on sale. */
export function BuyServer() {
  const t = useStrings(strings);
  const stage: Stage = { kind: 'choose', mode: 'unavailable' };
  const offers = <Offers />;
  if (hostEnv().browserPage !== true) return <Widget size="l" fit title={t('offer.title')}><Stack gap={3}><RowNote>{t('offer.unavailable')}</RowNote>{offers}</Stack></Widget>;
  return <Arrival title={t('offer.title')} description={t('offer.unavailable')} stage={stage} scene="offers">{offers}</Arrival>;
}

function SharedCard({ t, read, accent, href }: { t: T; read: OfferRead<SharedOffer>; accent: boolean; href: string }) {
  const card = { name: t('offer.shared'), subTitle: t('offer.shared.body'), offerFirst: true } as const;
  if (read.state === 'none') return <PlanCard {...card} actionNote={t('plans.none')} />;
  const offer = read.state === 'offer' ? read.offer : null;
  const facts = offer?.plan.facts;
  return (
    <PlanCard
      {...card}
      tone={accent ? 'accent' : 'default'}
      marks={offer?.plan.title ? <StatusPill tone="neutral">{offer.plan.title}</StatusPill> : undefined}
      price={offer ? sharedPrice(t, offer) : noPrice(t)}
      action={<LinkButton variant={accent ? 'primary' : 'secondary'} literal wrap iconEnd="arrow-right" href={href}>{t('offer.shared.go')}</LinkButton>}
      rows={facts ? [
        ...fact('cores', t('plans.cores'), facts.cores === undefined ? undefined : formatNumber(facts.cores)),
        ...fact('ram', t('plans.memory'), facts.ram === undefined ? undefined : formatMemory(facts.ram)),
        ...fact('disk', t('plans.disk'), facts.disk === undefined ? undefined : formatStorage(facts.disk)),
        ...fact('computers', t('plans.computers'), facts.computers === undefined ? undefined : t('offer.shared.computers', { n: formatNumber(facts.computers) })),
      ] : waitingRows(read, t, 'plans.cores', 'plans.computers')}
    />
  );
}

function MetalCard({ t, read, accent, ink, href }: { t: T; read: OfferRead<MetalOffer>; accent: boolean; ink: boolean; href: string }) {
  const card = { name: t('offer.metal'), subTitle: t('offer.metal.body'), offerFirst: true } as const;
  if (read.state === 'none') return <PlanCard {...card} actionNote={t('offer.metal.none')} />;
  const offer = read.state === 'offer' ? read.offer : null;
  const m = offer?.machine;
  const when = m ? deliveryText(t, m.deliveryHours) : null;
  const disk = m && (m.diskSummary || (m.diskGb === null ? undefined : formatStorage(m.diskGb)));
  return (
    <PlanCard
      {...card}
      tone={accent ? 'accent' : 'default'}
      inkAction={ink}
      marks={when ? <StatusPill tone="neutral">{when}</StatusPill> : undefined}
      price={offer ? metalPrice(t, offer) : noPrice(t)}
      action={<LinkButton variant={accent ? 'primary' : 'secondary'} literal wrap iconEnd="arrow-right" href={href}>{t('offer.metal.go')}</LinkButton>}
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
