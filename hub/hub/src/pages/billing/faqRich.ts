// The answers of Servers in full: every price, number of computers and AI allowance comes from the plans and machines on sale now.
// Each is read as a hook where its answer stands open, so a page asks for nothing until somebody asks.
import { useLiveLocation, useStrings, type FaqRich } from '@kit';
import { links as computers } from '../computers/links';
import { usePlans } from './data';
import { links } from './links';
import { atListPrice, cardTerm, comparison, priceShort } from './logic';
import { DOCS } from './plans-compare-logic';
import { BARE_AI, cheapest } from './lineup/offers.pure';
import { useOffers } from './lineup/offers.data';
import strings from './faqRich.strings.en.json';
import billing from './strings.en.json';

type Use = () => FaqRich;

const useShared: Use = () => {
  const t = useStrings(strings);
  const { shared, machines } = useOffers({ monthly: true });
  const from = cheapest(machines)?.monthCents;
  const act = { label: t('shared.act'), href: links.machines };
  if (!shared.length) return { short: t('shared.short'), text: t('shared.text'), act };
  const of = (cell: (o: (typeof shared)[number]) => string, bare: string) => [...shared.map(cell), bare];
  return {
    short: t('shared.short'), text: t('shared.text'), act,
    table: {
      head: ['', ...shared.map((o) => o.name), t('bare')],
      rows: [
        [t('shared.price'), ...of((o) => (o.monthCents === null ? '–' : t('shared.month', { price: priceShort(o.monthCents) })), from ? t('shared.month', { price: t('shared.from', { price: priceShort(from) }) }) : '–')],
        [t('shared.computers'), ...of((o) => (o.computers === null ? '–' : `**${o.computers}**`), t('shared.asFit'))],
        [t('shared.vms'), ...of(() => t('shared.no'), t('shared.yes'))],
        [t('shared.net'), ...of(() => t('shared.netShared'), t('shared.netBare'))],
      ],
    },
  };
};

const useRun: Use = () => {
  const t = useStrings(strings);
  return { short: t('run.short'), text: t('run.text'), act: { label: t('run.act'), href: computers.create } };
};

const useFree: Use = () => {
  const t = useStrings(strings);
  return { short: t('free.short'), text: t('free.text') };
};

const useKeep: Use = () => {
  const t = useStrings(strings);
  return { short: t('keep.short'), text: t('keep.text'), act: { label: t('keep.act'), href: computers.servers } };
};

const useUpgrade: Use = () => {
  const t = useStrings(strings);
  const said = useStrings(billing);
  const plans = usePlans();
  // The normal prices: an upgrade never uses a discount code. Said only where two plans are sold by the month.
  const cards = comparison((plans.isError ? [] : (plans.data ?? [])).map(atListPrice)).plans.map((c) => {
    const term = cardTerm(c, null)?.term;
    return { name: c.title, cents: !term ? c.priceCents : term.termMonths === 1 ? term.effectiveCentsPerMonth : null };
  });
  const [a, b] = cards;
  const priced = cards.length === 2 && a && b && a.cents !== null && b.cents !== null && b.cents > a.cents
    ? t('up.priced', { from: a.name, fromPrice: priceShort(a.cents), to: b.name, toPrice: priceShort(b.cents) }) : null;
  return { short: `${said('up.keeps')} ${t('up.short')}`, text: priced ?? t('up.text') };
};

const usePay: Use = () => {
  const t = useStrings(strings);
  // Add funds opens over the view one reads this on, and closes to it.
  const { pathname, searchStr } = useLiveLocation()();
  return { short: t('pay.short'), text: t('pay.text'), act: { label: t('pay.act'), href: links.funds(pathname + searchStr) } };
};

const useRenew: Use = () => {
  const t = useStrings(strings);
  const { cards } = useOffers({ monthly: true });
  // A number of days only when every plan on sale has the same one.
  const days = cards[0]?.holdDays;
  const same = typeof days === 'number' && days > 1 && cards.length === 2 && cards.every((c) => c.holdDays === days);
  return { short: t('renew.short'), text: same ? t('renew.days', { first: cards[0]!.title, second: cards[1]!.title, count: days }) : t('renew.text') };
};

const useAi: Use = () => {
  const t = useStrings(strings);
  const { cards } = useOffers({ monthly: true });
  // Below 2 a multiple says nothing, as in the plans' own table: an equal one does not prove an equal allowance.
  const known = cards.filter((c) => c.mult !== null && c.mult >= 2);
  return {
    short: t('ai.short'), text: t('ai.text'), act: { label: t('ai.act'), href: links.usage },
    ...(known.length ? { table: {
      head: [t('ai.plan'), t('ai.free'), ...known.map((c) => c.title), t('bare')],
      rows: [[t('ai.much'), '1x', ...known.map((c) => `**${c.mult}x**`), `**${BARE_AI}x**`]],
    } } : {}),
  };
};

const useData: Use = () => {
  const t = useStrings(strings);
  return { short: t('data.short'), text: t('data.text'), act: { label: t('data.act'), href: DOCS.security } };
};

export const rich = { planShared: useShared, planRun: useRun, planFree: useFree, freeServer: useKeep, upgrade: useUpgrade, planPay: usePay, autoRenew: useRenew, aiAllowance: useAi, planData: useData };
