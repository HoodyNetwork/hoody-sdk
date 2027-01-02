// The way back after Add funds: the button of the "payment received" notice, which names the step that waited and what it
// costs now ("Get Pro for $162.00"). Nothing opens by itself. Mounted only once a credit is verified, so the price is read
// then; where it can't be read, or the machine is gone, the button stands without an amount and the window it opens says the
// rest. A plan that can't be sold now has no button: there is nothing to go back to.
import { Button, useGo, useStrings } from '@kit';
import { type Resume, usePlans } from '../data';
import { splitMaker } from '../lineup/Rack';
import { type BillingView, links } from '../links';
import { cents, planByHandle, planCard, validPlan } from '../logic';
import orderStrings from '../order/strings.en.json';
import { useListings } from '../servers/data';
import type { T } from './Bits';

type Waiting<K extends NonNullable<Resume>['kind']> = Extract<NonNullable<Resume>, { kind: K }>;

const Back = ({ to, children }: { to: string; children: string }) => {
  const go = useGo();
  return <Button literal variant="secondary" size="sm" onPress={() => go(to)}>{children}</Button>;
};

/** The plan that waited, by the window's own lookup: the very version chosen, since a family can have two on sale. Only once a
 *  whole read no longer lists that version does the family lead on, to the one sold now. `link`: what names it in the address. */
function usePlanBack(r: { plan: string; version?: string }) {
  const plans = usePlans();
  const read = plans.isError ? null : (plans.data ?? null);
  const own = r.version ? planByHandle(read, r.version, true, r.plan) : null;
  const exact = !!r.version && (!read || !!own);
  return { read, plan: own ?? planByHandle(read, r.plan), link: exact ? { plan: r.version!, exact, family: r.plan } : { plan: r.plan } };
}

function PlanBack({ r, view, t }: { r: Waiting<'buy'>; view: BillingView; t: T }) {
  const w = useStrings(orderStrings);
  const { read, plan, link } = usePlanBack(r);
  // Judged on a whole read only, by the window's own rule.
  const gone = !!read && !validPlan(plan);
  const card = plan && !gone ? planCard(plan) : null;
  // A term the plan no longer sells: the window opens on the first one and says so, so no amount is promised here. A plan
  // sold by the month only lists no terms: its monthly price is the amount.
  const price = !card ? null : r.term ? (card.terms.find((x) => x.termMonths === r.term)?.chargeCents ?? null) : (card.terms[0]?.chargeCents ?? card.priceCents);
  const name = plan?.text?.title || r.title;
  if (gone) return null;
  return (
    <Back to={links.checkout('buy', { ...link, sale: price !== null && !!plan?.sale, term: r.term ?? null, region: r.region ?? null, view })}>
      {!name ? t('market.continuePurchase') : price !== null ? w('go', { name, amount: cents(price) }) : w('go.none', { name })}
    </Back>
  );
}

// What an upgrade costs is the rest of the running period, which only its window reads.
function UpgradeBack({ r, view, t }: { r: Waiting<'upgrade'>; view: BillingView; t: T }) {
  const w = useStrings(orderStrings);
  const { link } = usePlanBack(r);
  return <Back to={links.checkout('upgrade', { sub: r.sub, ...link, view })}>{r.title ? w('title.up', { name: r.title }) : t('market.continuePurchase')}</Back>;
}

function MachineBack({ r, view, t }: { r: Waiting<'market'> & { item: string; days: number }; view: BillingView; t: T }) {
  const w = useStrings(orderStrings);
  const rows = useListings();
  // A list that failed keeps its earlier rows: what they say of the machine and its price may be over, so it is not said here.
  const kind = r.offer ? 'offer' : 'stock';
  const failed = !rows.data || rows.data.failed.includes(r.offer ? 'offers' : 'stock');
  const row = failed ? undefined : rows.data?.listings.find((x) => x.kind === kind && x.id === r.item);
  const total = row?.terms.find((x) => x.days === r.days)?.totalCents ?? null;
  // Called what the list and the window's head call it: its processor.
  const name = row ? (row.cpu && splitMaker(row.cpu).model) || row.name : '';
  return (
    <Back to={links.checkout(r.offer ? 'reserve' : 'rent', { item: r.item, days: r.days, view })}>
      {!name ? t('market.continuePurchase') : total !== null ? w('go', { name, amount: cents(total) }) : w('go.none', { name })}
    </Back>
  );
}

/** The button for the purchase that waited; none where nothing waits. */
export function WayBack({ r, view, t }: { r: Resume; view: BillingView; t: T }) {
  const go = useGo();
  if (!r) return null;
  switch (r.kind) {
    case 'buy':
      return <PlanBack r={r} view={view} t={t} />;
    case 'market':
      return r.item && r.days ? <MachineBack r={{ ...r, item: r.item, days: r.days }} view={view} t={t} /> : <Back to={links.machines}>{t('toMarket')}</Back>;
    case 'pay':
      return <Back to={links.checkout('pay', { sub: r.sub, view })}>{t('subs.continuePay')}</Back>;
    case 'upgrade':
      return <UpgradeBack r={r} view={view} t={t} />;
    // From a domain's checkout or renewal: its choices ride the path.
    case 'domain':
      return (
        <Button variant="secondary" size="sm" literal={!!r.title} onPress={() => go(r.path)}>
          {r.title ? t('ret.backToDomain', { name: r.title }) : t('ret.backToDomains')}
        </Button>
      );
  }
}
