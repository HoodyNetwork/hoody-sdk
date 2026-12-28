// The paid plans beside the wait (Skip the queue): the plans on sale as the kit's offer-first plan cards, cheapest first
// and marked as the lowest price, each with Choose <plan> into Billing's own checkout for that plan. The plans are core's
// plans read (the one Billing reads, data.ts usePlans) and every figure is the read's own: nothing is priced here. Free
// is not on sale and never shows; the person keeps their place in line for it (the notice says so). Drawn by the
// view in the topics' place (`panel`), which holds the way back and the Monthly | Yearly switch.
import { Band, EmptyState, ErrorState, Link, LinkButton, PlanCard, PlanGrid, Skeleton, StatusPill, formatMemory, formatNumber, formatStorage, useStrings, type PlanCardProps } from '@kit';
import { priceText, rankOffers, shownMonthly, shownTerm, type PlanOffer } from './logic';
import strings from './strings.en.json';

export interface PlanChooserProps {
  /** The plans read: its offers once it answered (planOffers), whether it is out or failed, and a read again. */
  offers: readonly PlanOffer[] | undefined;
  pending: boolean;
  error: unknown;
  onRetry: () => void;
  /** The term the prices are shown for: 12 only while some plan sells it (the switch shows), else monthly. */
  term: 1 | 12;
  /** Billing's checkout for one plan version on one term (null: monthly). */
  checkoutHref: (plan: Pick<PlanOffer, 'id' | 'family' | 'normalCents'>, term: number | null) => string;
  /** Billing's Plans view, the whole comparison. */
  compareHref: string;
}

export function PlanChooser({ offers, pending, error, onRetry, term, checkoutHref, compareHref }: PlanChooserProps) {
  const t = useStrings(strings);
  // Cheapest a month first on the term shown: the first card is the lowest price and holds the one accent.
  const list = rankOffers(offers ?? [], term);
  // One precision for the row of prices: cents on every card when any shown amount has them ("$10.00" beside "$24.16").
  const shownCents = list.flatMap((o) => [o.listCents, shownMonthly(o, term)]);
  const keepCents = shownCents.some((c) => c % 100 !== 0);
  const lowest = list[0] ? shownMonthly(list[0], term) : null;

  // Each card on the term picked where its plan sells it, else on its own shortest term, said so in the ribbon's place
  // (as Billing's cards): "Monthly only", "No yearly billing, paid monthly", "Yearly only", "Billed every 3 months only".
  const price = (o: PlanOffer): PlanCardProps['price'] => {
    const per = t('plans.perMonth');
    const st = shownTerm(o, term);
    const band = !st.fallback
      ? undefined
      : st.months === 1
        ? t(st.only ? 'plans.monthlyOnly' : 'plans.noYearly')
        : st.only
          ? st.months === 12
            ? t('plans.yearlyOnly')
            : t('plans.everyOnly', { months: st.months })
          : undefined;
    if (st.months === 1) return { amount: priceText(st.perMonth, keepCents), per, ...(o.normalCents !== null ? { was: priceText(o.normalCents, keepCents) } : {}), note: t('plans.billedMonthly'), ...(band ? { band } : {}) };
    return {
      amount: priceText(st.perMonth, keepCents),
      per,
      // The monthly list price struck only where the term's own per-month figure is below it.
      ...(o.normalCents !== null ? { was: priceText(o.normalCents, keepCents) } : st.perMonth < o.listCents ? { was: priceText(o.listCents, keepCents) } : {}),
      note: st.months === 12 ? t('plans.billedYearly', { total: priceText(st.charge, true) }) : t('plans.billedEvery', { total: priceText(st.charge, true), months: st.months }),
      ...(st.savings > 0
        ? { offer: { ...(st.freeMonths >= 2 ? { label: t('plans.yearlyFree', { count: st.freeMonths }) } : {}), amount: t('plans.save', { amount: priceText(st.savings, true) }) } }
        : {}),
      ...(band ? { band } : {}),
    };
  };

  const rows = (o: PlanOffer): NonNullable<PlanCardProps['rows']> => [
    ...(o.facts.computers !== undefined ? [{ id: 'computers', label: t('plans.computers'), value: formatNumber(o.facts.computers) }] : []),
    ...(o.facts.cores !== undefined ? [{ id: 'cores', label: t('plans.cores'), value: formatNumber(o.facts.cores) }] : []),
    ...(o.facts.ram !== undefined ? [{ id: 'ram', label: t('plans.memory'), value: formatMemory(o.facts.ram) }] : []),
    ...(o.facts.disk !== undefined ? [{ id: 'disk', label: t('plans.disk'), value: formatStorage(o.facts.disk) }] : []),
  ];

  // The card's mark and its one action (Choose <plan>: Billing's checkout for this version on the term the card shows,
  // monthly when it sells no yearly term). The cheapest plan is framed and its Choose is the screen's one accent.
  // The term the card shows is the term its checkout opens on (none: monthly).
  const termOf = (o: PlanOffer) => {
    const m = shownTerm(o, term).months;
    return m === 1 ? null : m;
  };
  const marks = (o: PlanOffer) => (shownMonthly(o, term) === lowest ? <StatusPill tone="neutral">{t('plans.lowest')}</StatusPill> : undefined);
  const action = (o: PlanOffer, first: boolean) => (
    <LinkButton variant={first ? 'primary' : 'secondary'} literal iconEnd="arrow-right" href={checkoutHref(o, termOf(o))}>
      {t('plans.choose', { plan: o.title || t('plans.unnamed') })}
    </LinkButton>
  );

  return (
    <>
      <PlanGrid
        data-plan-chooser=""
        // Thirds, so three plans compare side by side (two a row under 600 px of content, one on a phone); halves for two or four.
        columns={list.length === 2 || list.length === 4 ? 2 : 3}
        notice={
          <Band icon="check" /* noDetails: a reassurance, nothing failed */>
            {t('plans.notice')}
          </Band>
        }
      >
        {list.map((o, i) => (
          <PlanCard
            key={o.id}
            name={o.title || t('plans.unnamed')}
            offerFirst
            tone={i === 0 ? 'accent' : 'default'}
            fill={i === list.length - 1 && list.length > 1 ? 'lift' : 'plan'}
            marks={marks(o)}
            price={price(o)}
            rows={rows(o)}
            action={action(o, i === 0)}
          />
        ))}
        {pending && !offers ? (
          <Skeleton variant="table" rows={5} columns={1} />
        ) : !offers ? (
          <ErrorState size="sm" title={t('plans.loadErr')} error={error} onRetry={onRetry} />
        ) : list.length === 0 ? (
          <EmptyState size="sm" icon="market" title={t('plans.none')} />
        ) : null}
      </PlanGrid>
      <Link href={compareHref}>{t('plans.compare')}</Link>
    </>
  );
}
