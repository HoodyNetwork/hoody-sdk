// What one gets for the money, in the window one buys in: the eight lines of the card on Plans (lineup/Included.tsx, the same
// list), then one fold that opens in place. "Everything in Plus" is that plan's own column of the comparison, with what it does
// not have; its button "Compare with ..." shows the other plans beside it, with the way to them.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Disclosure, byLocale, useGo, useSearch, useStrings } from '@kit';
import { usePlans, usePlansRegions } from '../data';
import { openHref } from '../getserver/offers.pure';
import getStrings from '../getserver/strings.en.json';
import { BareIncluded, PlanIncluded } from '../lineup/Included';
import { machineOffer, planOffer } from '../lineup/offers.pure';
import lineupStrings from '../lineup/strings.en.json';
import { links, returnPath } from '../links';
import { checkoutPlan, comparison, planCard, refusedHere } from '../logic';
import type { T } from '../parts/Bits';
import { PlansCompare, type PlansCompareProps } from '../parts/PlansCompare';
import { BareFactsRead, useBareFactsCell, useReadBareFacts } from '../parts/PlansExtras';
import { planRegions } from '../plans-regions';
import type { Listing } from '../servers/logic';
import type { PlanTerms, RawPlan } from '../types';
import strings from './strings.en.json';
import { listedPrice, sameFigures, upgradeCosts, type OwnPrice, type UpgradeOf } from './upgrade.pure';
import s from './order.module.css';

/** What is bought: a plan (new, or the one a server moves to) or one whole machine. */
export type Bought = { plan: RawPlan; machine?: undefined } | { machine: Listing; plan?: undefined };

/** A plan's nine that matter, two beside each other. `whole`: a machine's too; without it, its cores, RAM, storage and
 *  network stand in the window's head already. */
export function WhatYouGet({ of, whole = false }: { of: Bought; whole?: boolean }) {
  const w = useStrings(strings);
  const l = useStrings(lineupStrings);
  const offer = of.plan ? planOffer(planCard(of.plan), null, null, true) : machineOffer(of.machine);
  return (
    <ul className={s.get} aria-label={w('get')}>
      {of.plan
        ? <><PlanIncluded w={l} offer={offer} part="size" /><PlanIncluded w={l} offer={offer} part="main" /></>
        : <><BareIncluded w={l} machines={[whole ? offer : { ...offer, cores: null }]} part="size" exact /><BareIncluded w={l} machines={[whole ? offer : { ...offer, diskGb: null, netMbps: null }]} part="main" exact /></>}
    </ul>
  );
}

const and = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
/** A machine's own figures stand in its list of facts already, and its price in the order. */
const MACHINE_SAYS = ['price', 'cores', 'ram', 'disk', 'io', 'net', 'regions'] as const;
const PLAN_SAYS = ['price'] as const;

export interface FoldsProps {
  t: T;
  of: Bought;
  /** The plan's own name; a machine is "this machine". */
  name: string;
  /** Another plan can be taken instead: only while one buys a new server and nothing is on its way. */
  other: boolean;
  /** The server that is upgraded and the plan asked for: its own plan is marked, and the prices are what it would pay, never a
   *  new server's. */
  up?: UpgradeOf | null;
  /** A machine's own facts, before what every machine has. */
  facts: ReactNode;
  /** Under the list: that it is a server of its own beside the free one. */
  note: ReactNode;
  /** Told when it is opened and shut. */
  onOpen?: (open: boolean) => void;
}

export function Folds({ t, of, name, other, up = null, facts, note, onOpen }: FoldsProps) {
  const w = useStrings(strings);
  const l = useStrings(lineupStrings);
  const g = useStrings(getStrings);
  const go = useGo();
  const from = returnPath(useSearch().from) ?? links.view('plans');
  const [open, setOpen] = useState(false);
  useEffect(() => onOpen?.(open), [open, onOpen]);
  const [beside, setBeside] = useState(false);
  const plans = usePlans();
  const onSale = useMemo(() => {
    const raw = plans.isError ? [] : (plans.data ?? []);
    return comparison(raw).plans.filter((c) => checkoutPlan(c, raw));
  }, [plans.isError, plans.data]);
  // The same plan under another price has another id. An older version with other figures is not the one on sale: no column.
  const columnOf = (id: string | undefined, version: PlanTerms | undefined) =>
    onSale.find((c) => c.id === id) ?? (version && onSale.find((c) => c.family === version.family_id && sameFigures(version, plans.data?.find((p) => p.id === c.id))));
  const own = of.plan ? columnOf(of.plan.id, of.plan) : undefined;
  const now = up ? columnOf(up.sub.plan_id, up.sub.plan) : undefined;
  // The plan one moves to is never the plan one has.
  const mine = now === own ? undefined : now;
  const [sub, plan, quote] = [up?.sub, up?.plan, up?.quote];
  const [mineId, ownId] = [mine?.id, own?.id];
  const costs = useMemo(() => {
    if (!sub || !plan || quote === undefined) return null;
    const list = plans.data ?? [];
    const { now: has, to, term } = upgradeCosts(sub, plan, quote, list);
    const prices: Record<string, OwnPrice | null> = Object.fromEntries(list.map((p) => [p.id, p.id === ownId ? to : p.id === mineId ? has : listedPrice(sub, p, list, term)]));
    return { prices, term };
  }, [sub, plan, quote, plans.data, mineId, ownId]);
  const others = onSale.filter((c) => c !== own);
  const named = [...others.map((c) => c.title), ...(of.plan ? [l('bare')] : [])];
  // A plan that left the sale is no column: then its facts are said as the drawer knows them.
  const column = of.plan ? own && `plan:${own.id}` : 'bare';
  return (
    <Disclosure title={of.plan ? w('every', { name }) : w('more')} isExpanded={open} onExpandedChange={setOpen}>
      {open && (
        <>
          {/* First in the fold: the list is long, and what is below it would not be found. */}
          {named.length > 0 && (
            <div className={s.instead}>
              <Button size="sm" aria-expanded={beside} {...(beside ? { chipIcon: 'down' as const } : {})} onPress={() => setBeside(!beside)}>{w('compare', { names: and().format(named) })}</Button>
              {beside && other && others.map((c) => <Button key={c.id} size="sm" onPress={() => go(openHref({ kind: 'plan', plan: c.id }, { from }), { replace: true })}>{l('get', { name: c.title })}</Button>)}
              {beside && other && of.plan && <Button size="sm" onPress={() => go(links.machines)}>{w('machines')}</Button>}
            </div>
          )}
          {!beside && (!of.plan || !column) && facts}
          {beside ? <Table t={t} {...(costs ? { prices: costs.prices, later: g('up.now'), mine: mineId, term: costs.term } : {})} /> : column && <Table t={t} only={column} skip={of.plan ? PLAN_SAYS : MACHINE_SAYS} />}
          {note}
        </>
      )}
    </Disclosure>
  );
}

/** The comparison of Plans, read only once somebody opens it. */
function Table({ t, only, skip, ...rest }: { t: T; only?: string; skip?: readonly ('price' | (typeof MACHINE_SAYS)[number])[] } & Pick<PlansCompareProps, 'prices' | 'later' | 'mine' | 'term'>) {
  const cell = useBareFactsCell();
  const bare = useReadBareFacts(cell);
  const plans = usePlans();
  const ids = useMemo(() => comparison(plans.isError ? [] : (plans.data ?? [])).plans.map((c) => c.id), [plans.isError, plans.data]);
  const reads = usePlansRegions(ids);
  return (
    <>
      <BareFactsRead cell={cell} />
      <PlansCompare t={t} bare={bare} {...rest} regions={Object.fromEntries(ids.map((id, i) => [id, planRegions(reads[i], refusedHere(reads[i]?.error))]))}
        {...(only ? { only } : {})} {...(skip ? { skip } : {})} />
    </>
  );
}
