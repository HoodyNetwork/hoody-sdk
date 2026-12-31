// Mounts "Get a server" when the address asks for it (?get=room|servers|ai|vm). links.getServer writes that address. An
// address that names one certain thing (openHref) goes straight to its order: one window from the button to the server.
import { useGo, useSearch } from '@kit';
import { useEffect, useState } from 'react';
import { usePlans } from '../data';
import { useMayBuy } from '../lineup/MayBuy';
import { links } from '../links';
import { checkoutPlan, planCard } from '../logic';
import { useListings } from '../servers/data';
import { termFor } from '../servers/logic';
import { type Ask, pickText, readAsk, withRegion } from './offers.pure';
import { GetServerWindow } from './Window';

export function GetServer({ banned }: { banned: boolean }) {
  const ask = readAsk(useSearch());
  const may = useMayBuy();
  // An address that names neither an offer, a server nor a step of the window asks in general: Plans itself is the answer.
  const go = useGo();
  const plansTo = ask && !ask.pick && !ask.sub && ask.step === 'offer' ? links.getServer(ask.need) : null;
  useEffect(() => {
    if (plansTo) go(plansTo, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per address
  }, [plansTo]);
  if (!ask || plansTo) return null;
  // Without the right to buy it there is no order: the window shows the offer and who can buy it. A plan always has its order
  // at once: what it includes, the term, the city and the price all stand there. An upgrade or a machine picked in the window
  // itself stays in the window: its own button opens the order.
  return ask.pick && (ask.only || ask.pick.kind === 'plan') && ask.step === 'offer' && (ask.pick.kind === 'machine' ? may.machine : may.plan)
    ? <ToOrder key={pickText(ask.pick)} ask={ask} banned={banned} /> : <GetServerWindow ask={ask} banned={banned} />;
}

/** undefined: its list is still being read; null: it can't be had (any more), so the window shows what can. */
function useOrderHref(ask: Ask): string | null | undefined {
  const plans = usePlans();
  const list = useListings();
  const p = ask.pick;
  const from = ask.from ?? links.view('plans');
  if (!p) return null;
  if (p.kind === 'machine') {
    if (list.isPending) return undefined;
    const l = list.data?.listings.find((x) => x.id === p.id);
    const term = l ? termFor(l, ask.days === null ? undefined : String(ask.days)) : null;
    return l && term ? (l.kind === 'stock' ? links.rent : links.reserve)(l.id, term.days, from) : null;
  }
  if (plans.isPending) return undefined;
  const raw = plans.isError ? undefined : plans.data?.find((x) => x.id === p.plan);
  if (!raw) return null;
  const card = planCard(raw);
  if (p.kind === 'up') return links.checkout('upgrade', { view: 'plans', sub: p.sub, plan: card.id, exact: true, family: card.family, from });
  if (!checkoutPlan(card, plans.data ?? [])) return null;
  return withRegion(links.checkout('buy', { view: 'plans', plan: card.id, exact: true, family: card.family, sale: !!raw.sale, term: ask.months, from }), ask.city);
}

function ToOrder({ ask, banned }: { ask: Ask; banned: boolean }) {
  const go = useGo();
  const href = useOrderHref(ask);
  // Once the window stands it stays: an offer that comes back is shown in it, and nobody is moved while reading.
  const [stays, setStays] = useState(false);
  useEffect(() => {
    if (href === null) setStays(true);
    else if (href && !stays) go(href, { replace: true, keepScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per address
  }, [href]);
  // The pick goes with it: the window says that something else stands there, or that a list could not be read.
  return href === null || stays ? <GetServerWindow ask={ask} banned={banned} /> : null;
}
