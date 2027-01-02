// Plus, Pro and Bare metal side by side as on the website: the machines stand on one line, below each its price, every
// capability with its sign, and what must be known before one pays. No plan is put forward: the person decides.
import { Button, Icon, InfoTip, Link, useGo, useMedia, useStrings } from '@kit';
import { listingRules } from '@core';
import { useId, useState, type ReactNode } from 'react';
import { usePlans, useSubs } from '../data';
import freeStrings from '../free/strings.en.json';
import { useMustKnow } from '../getserver/MustKnow';
import { openHref } from '../getserver/offers.pure';
import { useOpensWindow } from '../late';
import { links as billing } from '../links';
import { hostLabel, isSuggested, plansForSubs, upgradeCandidates, upgradeState } from '../logic';
import { upgradeMonth } from '../order/upgrade.pure';
import { factsOf, money, saleEnds } from '../servers/logic';
import { BareIncluded, PlanIncluded } from './Included';
import { Machine, type MachineKind } from './Machine';
import { useMayBuy } from './MayBuy';
import { cheapest, machineCount, type Offer } from './offers.pure';
import { codeLine, longerLine, notForLine, payLine, saving, termSaving, type W } from './words';
import s from './lineup.module.css';

interface CardProps {
  w: W;
  banned: boolean;
  from: string;
  /** The short form for another page (Brief.tsx): the machine, its price and what is in it, and one button. */
  brief?: boolean;
  /** The term chosen in the switch over the cards; null: there is none, and a card names its longest saving itself. */
  months: number | null;
  /** The plan a link asks for (?plan=, a version or a family): that card says so. */
  want?: string | null | undefined;
  /** The short form on a phone: one row, which opens to the rest of the card. */
  row?: RowState | undefined;
}

interface RowState { open: boolean; toggle: () => void }

export function Cards({ plans, machines, ...p }: CardProps & { plans: readonly Offer[]; machines: readonly Offer[] }) {
  // The short form on a phone: name and price of all of them on one screen, one open at a time. None is open at first: no plan is put forward.
  const phone = useMedia('(width < 768px)');
  const [open, setOpen] = useState<string | null>(null);
  const rowOf = (key: string): RowState | undefined => (p.brief && phone ? { open: open === key, toggle: () => setOpen(open === key ? null : key) } : undefined);
  return (
    <div className={s.cards} data-count={plans.length + (machines.some((o) => o.onSale) ? 1 : 0)} data-brief={p.brief ? '' : undefined}>
      {plans.map((o) => <PlanCard key={o.key} {...p} row={rowOf(o.key)} offer={o} />)}
      {machines.some((o) => o.onSale) && <BareCard {...p} row={rowOf('bare')} machines={machines} />}
    </div>
  );
}

/** Said only when the first payment is not simply the month's price. */
const differs = (o: Offer): boolean => o.firstCents !== o.monthCents || saleEnds(o.listing?.terms ?? []) || o.code?.today === false;

function Shell({ brief, row, kind, plan, name, gone, line, price, pay, first, specs, must, action }: { brief?: boolean; row?: RowState | undefined; kind: MachineKind; plan?: string; name: string; /** Why nobody can buy it now: a closed row says it beside the name, a card on its button. */ gone?: string | undefined; line: ReactNode; price: ReactNode; pay: ReactNode; first: ReactNode; specs: ReactNode; must: ReactNode; action: ReactNode }) {
  const id = useId();
  if (row) return (
    <section className={s.row} aria-label={name} data-plan-id={plan}>
      <div className={s.rowHead}>
        <Machine kind={kind} />
        <h3><button type="button" className={s.rowPress} aria-expanded={row.open} aria-controls={row.open ? id : undefined} onClick={row.toggle}>{name}{gone && <span className={s.soft}> · {gone}</span>}</button></h3>
        <p className={s.price}>{price}</p>
        <Icon name={row.open ? 'chevron-up' : 'chevron-down'} size="sm" />
      </div>
      {row.open && (
        <div id={id} className={s.rowBody}>
          <p className={s.pay}><span>{line}</span>{pay}</p>
          <ul className={s.specs}>{first}</ul>
          <div className={s.do}>{action}</div>
        </div>
      )}
    </section>
  );
  return (
    <section className={s.card} aria-label={name} data-plan-id={plan}>
      <Machine kind={kind} />
      <div className={s.head}><h3>{name}</h3><span>{line}</span></div>
      <p className={s.price}>{price}</p>
      <p className={s.pay}>{pay}</p>
      <div className={s.do}>{action}</div>
      <ul className={s.specs}>{first}{!brief && specs}</ul>
      {!brief && <div className={s.must}>{must}</div>}
    </section>
  );
}

function PlanCard({ w, offer: o, banned, from, brief, row, months, want = null }: CardProps & { offer: Offer }) {
  const opens = useOpensWindow();
  // "Shared server" beside "Hosted on your own server" would read as its opposite.
  const own$ = useStrings(freeStrings);
  const subs = useSubs();
  const raw = usePlans();
  const c = o.plan!;
  const must = useMustKnow({ kind: 'plan', holdDays: c.holdDays });
  const back = useMustKnow({ kind: 'up', holdDays: c.holdDays }).find((x) => x.id === 'back');
  const may = useMayBuy().plan;
  const mine = banned || !may || subs.isError ? undefined : plansForSubs(subs.data?.subs).find((x) => upgradeState(x) === 'ok' && upgradeCandidates(x, raw.data).some((y) => y.id === c.id));
  // A code is for a new server. The API moves a server bought at the normal price to the normal version, whatever codes its
  // owner holds; only one bought in a sale may keep a reduced price there.
  const own = mine && (raw.data ?? []).find((p) => p.family_id === mine.plan?.family_id);
  const paid = mine?.plan?.price_cents_per_month;
  const normal = !!own && paid !== undefined && paid >= (own.sale?.listCentsPerMonth ?? own.price_cents_per_month);
  const uncoded = normal && !!c.sale?.code;
  // The account's permanent discount is no code: it counts on an upgrade too. A code hides it, and then no price is said here.
  const to = mine && c.sale ? (raw.data ?? []).find((p) => p.id === c.id) : undefined;
  const upMonth = mine && to ? upgradeMonth(mine, to, null, raw.data ?? []) : null;
  const ahead = (o.months ?? 1) > 1;
  // With a code the struck price is the same term's without it; what the term saves on top stands in the switch.
  const list = c.sale && (c.sale.listTerms.find((x) => x.termMonths === o.months)?.effectiveCentsPerMonth ?? c.sale.listCentsPerMonth);
  const save = months === null ? saving(w, o) : c.sale ? null : termSaving(w, o);
  const why = banned ? w('banned') : o.full ? w('places.full') : w('tag.soldOut');
  return (
    <Shell brief={brief} row={row} kind={c.tier === 'pro' ? 'pro' : 'plus'} name={o.name} gone={o.onSale ? undefined : o.full ? w('places.full') : w('tag.soldOut')}
      line={<><InfoTip text={w('shared.tip')} subject={own$('own.part')}>{own$('own.part')}</InfoTip>{!banned && o.onSale && isSuggested(c, want) && <> · <b className={s.suggest}>{w('suggested')}</b></>}</>}
      plan={c.id}
      price={<><b>{money(o.monthCents)}</b> {list && <del>{money(list)}</del>} {w('month')}</>}
      pay={<>{(ahead || o.notFor !== null) && <span>{o.notFor === null ? payLine(w, o) : notForLine(w, o)}</span>}{c.sale && <em>{w(c.sale.code ? 'sale.code' : 'sale.off', { pct: c.sale.percentOff })}</em>}{save && <em>{save}</em>}</>}
      action={may && (
        <Button variant="ink" isDisabled={banned || !o.onSale} {...(banned || !o.onSale ? { disabledReason: why } : {})} busy={opens.busy} onPress={() => opens.go(openHref({ kind: 'plan', plan: c.id }, { from, ...(ahead ? { months: o.months } : {}) }))}>
          {o.full ? w('places.full') : w('get', { name: o.name })}
        </Button>
      )}
      first={<PlanIncluded w={w} offer={o} part="size" />}
      specs={<><PlanIncluded w={w} offer={o} part="main" /><PlanIncluded w={w} offer={o} part="rest" /></>}
      must={(
        <>
          {must.map((x) => <InfoTip key={x.id} text={`${x.text} ${x.tip}`} subject={x.name}>{c.holdDays ? w('foot.days', { count: c.holdDays }) : w('foot.end')}</InfoTip>)}
          {mine && o.onSale && back && (
            <span><Link variant="nav" href={openHref({ kind: 'up', sub: mine.id, plan: c.id }, { from })}>{upMonth !== null ? w('upgrade.list', { server: hostLabel(mine), plan: o.name, price: money(upMonth) }) : w('upgrade', { server: hostLabel(mine), plan: o.name })}</Link>, {c.sale && upMonth === null && <>{w(uncoded ? 'upgrade.noCode' : 'upgrade.price')}, </>}<InfoTip text={`${back.text} ${back.tip}`} subject={back.name}>{w('foot.back')}</InfoTip></span>
          )}
        </>
      )} />
  );
}

function BareCard({ w, machines, banned, brief, row, months }: CardProps & { machines: readonly Offer[] }) {
  const go = useGo();
  const sale = machines.filter((o) => o.onSale);
  // A sale leaves a machine without a rate by the month (termRates). Where none has one, the smallest first payment stands here.
  const low = cheapest(sale) ?? [...sale].sort((a, b) => (a.firstCents ?? Infinity) - (b.firstCents ?? Infinity))[0]!;
  const raid = sale.some((o) => o.listing && listingRules.diskLayout(factsOf(o.listing)));
  const save = months === null ? saving(w, low) : termSaving(w, low);
  return (
    <Shell brief={brief} row={row} kind="bare" name={w('bare')}
      line={<InfoTip text={w('whole.same.tip')} subject={w('whole.same')}>{w('whole.same')}</InfoTip>}
      price={low.monthCents === null ? <>{w('from')} <b>{money(low.firstCents)}</b></> : <>{w('from')} <b>{money(low.monthCents)}</b> {low.wasCents !== undefined && <><del>{money(low.wasCents)}</del> </>}{w('month')}</>}
      pay={<>{low.notFor !== null && <span>{longerLine(w, sale) || notForLine(w, low)}</span>}{differs(low) && <span>{payLine(w, low)}</span>}{low.code && <em>{codeLine(w, low.code)}</em>}{save && <em>{save}</em>}</>}
      action={<Button variant="ink" isDisabled={banned} {...(banned ? { disabledReason: w('banned') } : {})} onPress={() => (brief ? go(billing.machines) : document.getElementById('machines')?.scrollIntoView({ block: 'start', behavior: 'smooth' }))}>{w('choose', { count: machineCount(sale) })}</Button>}
      first={<BareIncluded w={w} machines={sale} part="size" />}
      specs={<><BareIncluded w={w} machines={sale} part="main" /><BareIncluded w={w} machines={sale} part="rest" /></>}
      must={<><InfoTip text={w('bare.unpaid')} subject={w('bare.end')}>{w('bare.end')}</InfoTip>{raid && <InfoTip text={w('bare.raid')} subject={w('foot.raid')}>{w('foot.raid')}</InfoTip>}</>} />
  );
}
