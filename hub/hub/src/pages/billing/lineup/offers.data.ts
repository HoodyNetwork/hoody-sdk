// What is for sale, read once for the Servers page and for its short form on other pages: the shared plans with the places that have
// room, and the whole machines for rent. Every name, figure and price comes from here.
import { useEffect, useMemo } from 'react';
import { errorInfo } from '@core';
import { useSearchParam } from '@kit';
import { usePlans, usePlansRegions } from '../data';
import { cardTerm, checkoutPlan, comparison, pickTerm, refusedHere, termUnion } from '../logic';
import { planRegions } from '../plans-regions';
import { useListings } from '../servers/data';
import { featuredOrder, oneOfEach } from '../servers/logic';
import { daysOf, machineOffer, planOffer } from './offers.pure';

/** A plan the API no longer sells to this account (a discount code used or over): the plans are read again, once per plan
 *  refused, so no card keeps a price nobody gets. `ids` in the order of `reads`. */
export function useRereadGone(ids: readonly string[], reads: readonly { error: unknown }[], refetch: () => unknown): void {
  const gone = ids.filter((_, i) => reads[i]?.error && errorInfo(reads[i].error).code === 'PLAN_NOT_AVAILABLE').join(' ');
  useEffect(() => {
    if (gone) void refetch();
  }, [gone, refetch]);
}

/** `monthly`: the short form, which has no switch: always the shortest term's price, whatever the address says. */
export function useOffers({ monthly = false }: { monthly?: boolean } = {}) {
  const plans = usePlans();
  const list = useListings();
  const raw = useMemo(() => (plans.isError ? [] : (plans.data ?? [])), [plans.isError, plans.data]);
  const cards = useMemo(() => comparison(raw).plans, [raw]);
  // How long one pays ahead stands in the address (?term=12), so Back and a link keep it. No choice where only one term is sold.
  const [asked] = useSearchParam('term');
  const terms = termUnion(cards);
  const months = !monthly && terms.length > 1 ?pickTerm(terms, asked) : null;
  const ids = useMemo(() => cards.map((c) => checkoutPlan(c, raw) ?? c.id), [cards, raw]);
  const reads = usePlansRegions(ids);
  useRereadGone(ids, reads, plans.refetch);
  const shared = cards.map((c, i) => {
    const r = planRegions(reads[i], refusedHere(reads[i]?.error));
    return planOffer(c, r?.state === 'list' ? r.regions : null, cardTerm(c, months)?.term ?? null, checkoutPlan(c, raw) !== null, months);
  });
  const machines = useMemo(() => oneOfEach(featuredOrder(list.data?.listings ?? [])).map((l) => machineOffer(l, daysOf(months))), [list.data, months]);
  return { plans, list, cards, shared, machines, months };
}
