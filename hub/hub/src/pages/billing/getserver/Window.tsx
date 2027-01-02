// Get a server: one window over the plans, from every place where a server is missing. One offer leads, with its reason;
// the other ways stand under it. Everything chosen here is in the address, so Back from the payment returns to it.
// Nothing is bought here: the main button opens the page's own checkout (parts/CheckoutDrawer.tsx), which reads the price
// again, asks for consent and sends.
import { Button, Dialog, EmptyState, ErrorState, InfoTip, Link, Skeleton, formatMemory, useGo, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { isStandalone, listingRules, useFreePlanStatus } from '@core';
import { Fragment, type ReactNode, useEffect, useMemo } from 'react';
import { PickFlag, PlainPick } from '../../../kit/pick';
import { placeLine } from '../../../kit/purchase/placeWords';
import { links as computersLinks } from '../../computers/links';
import { useBalance, useFreeServer, usePlans, usePlansRegions, useServerKinds, useSubs, useUsage } from '../data';
import { CannotBuy, useMayBuy } from '../lineup/MayBuy';
import { useRereadGone } from '../lineup/offers.data';
import { links } from '../links';
import {
  aiUsage, atListPrice, cardTerm, cardTermLines, cents, centsFromUsd, checkoutPlan, columnMode, comparison, freeName, hostLabel, paidServers,
  type PlanCard, plansForSubs, priceShort, refusedHere, subByWholeId, subPlaceName, upgradeCandidates, upgradeState,
} from '../logic';
import { Folds, WhatYouGet, type Bought } from '../order/Included';
import { upgradeMonth } from '../order/upgrade.pure';
import { say } from '../parts/Bits';
import { CodeField } from '../parts/CodeField';
import { moneyInWebHub } from '../parts/moneyHandoff';
import { OpenNotice } from '../parts/OpenNotice';
import { planFit } from '../parts/PlanFit';
import { PlansCompare } from '../parts/PlansCompare';
import { BareFactsRead, useBareFactsCell, useReadBareFacts } from '../parts/PlansExtras';
import { planRegions } from '../plans-regions';
import { useListings } from '../servers/data';
import { buyable, cheapestMonth, delivery, factsOf, fromTerm, type Listing, money, splitTerm, termFor } from '../servers/logic';
import { RaidValue } from '../servers/parts/Raid';
import { StorageTotal } from '../servers/parts/StorageTotal';
import { localCountryName } from '../servers/parts/words';
import serverStrings from '../servers/strings.en.json';
import billingStrings from '../strings.en.json';
import { machineLine, machineName, Machines } from './Machines';
import { type Ask, askHref, type Choices, closeTo, missingIn, othersOf, type Pick, pickText, replaced, shownOf, upGone, withRegion } from './offers.pure';
import { MachineArt } from '../parts/have/MachineArt';
import { MustKnow } from './MustKnow';
import { PlaceMap } from './PlaceMap';
import s from './getserver.module.css';
import strings from './strings.en.json';

type Words = ReturnType<typeof useStrings<typeof strings>>;

/** The plan's RAM ("6 GB"); null when the API left it out. */
function memoryOf(card: PlanCard): string | null {
  const gb = card.rows.find((v) => v.id === 'ram')?.gb;
  return gb ? formatMemory(gb) : null;
}

function readyOf(w: Words, l: Listing | null): { text: string; tip?: string } {
  if (!l) return { text: w('ready.plan') };
  if (!buyable(l)) return { text: w('ready.unknown') };
  if (l.kind === 'stock') return { text: w('ready.now'), tip: w('ready.now.tip') };
  const d = delivery(l.deliveryHours);
  if (d.k === 'now') return { text: w('ready.hours', { count: 1 }) };
  if (d.k === 'hours') return { text: w('ready.hours', { count: d.n }) };
  if (d.k === 'days') return { text: w('ready.days', { count: d.n }), tip: w('ready.days.tip') };
  return { text: w('ready.unknown') };
}

/** Every fact the machine's row states, as the checkout says them. */
function MachineFacts({ listing, w }: { listing: Listing; w: Words }) {
  const st = useStrings(serverStrings);
  const row = factsOf(listing);
  const facts = listingRules.listingFacts(row).filter((f) => f.value !== listingRules.NOT_LISTED && (f.key !== 'delivery' || buyable(listing)));
  const layout = listingRules.diskLayout(row);
  const words = listingRules.machineLine(row);
  const about = { server: listing.name.trim() || words, machine: words };
  return (
    <dl className={s.facts} aria-label={w('machine.facts', { name: machineName(listing) })}>
      {facts.map((f) => (
        <Fragment key={f.key}>
          <div>
            <dt>{f.label}</dt>
            <dd>{typeof f.value !== 'string' ? f.value.map((line) => <span key={line}>{line}</span>) : f.key === 'diskTotal' && !listing.isVm ? <StorageTotal value={f.value} {...about} /> : f.value}</dd>
          </div>
          {f.key === 'disks' && layout && <div><dt>{st('row.layout')}</dt><dd><RaidValue layout={layout} {...about} /></dd></div>}
        </Fragment>
      ))}
    </dl>
  );
}

export function GetServerWindow({ ask, banned }: { ask: Ask; banned: boolean }) {
  const w = useStrings(strings);
  const t = useStrings(billingStrings);
  const go = useGo();
  const plans = usePlans();
  const subs = useSubs();
  const free = useFreeServer();
  const usage = useUsage();
  const kinds = useServerKinds();
  const wallet = useBalance();
  const may = useMayBuy();
  const freeStatus = useFreePlanStatus();
  const status = freeStatus.status;
  const list = useListings();
  const bareCell = useBareFactsCell();
  const bare = useReadBareFacts(bareCell);

  const raw = useMemo(() => (plans.isError ? [] : (plans.data ?? [])), [plans.isError, plans.data]);
  const onSale = useMemo(() => comparison(raw).plans.filter((c) => checkoutPlan(c, raw)), [raw]);
  const saleIds = useMemo(() => onSale.map((c) => c.id), [onSale]);
  const regionReads = usePlansRegions(saleIds);
  useRereadGone(saleIds, regionReads, plans.refetch);
  const readOf = (id: string) => regionReads[onSale.findIndex((c) => c.id === id)];
  const full = (id: string): boolean => {
    const r = planRegions(readOf(id), refusedHere(readOf(id)?.error));
    return r.state === 'list' && !r.regions.length;
  };
  // An access key without the right to read them: nothing is known about room, so nothing is said about it.
  const locked = (id: string): boolean => refusedHere(readOf(id)?.error);

  // ── What one has ──
  const freeData = status && (status.holding || status.policy === 'legacy') ? (free.data ?? null) : null;
  const freeLabel = freeData ? freeName(usage.data, kinds.data ?? {}, kinds.placements) : null;
  const freeLeft = freeData?.max && free.used !== undefined ? freeData.max - free.used : 0;
  const paid = useMemo(() => paidServers(subs.data?.subs), [subs.data]);

  // ── Which server can become larger ──
  const readings = useMemo(() => {
    if (usage.isError || !usage.data || subs.isError || !subs.data || subs.data.partial) return [];
    const view = aiUsage(usage.data, subs.data.subs, raw, kinds.data ?? {}, kinds.placements);
    return view.truncated ? [] : view.servers;
  }, [usage.isError, usage.data, subs.isError, subs.data, raw, kinds.data, kinds.placements]);
  const able = useMemo(() => plansForSubs(subs.data?.subs).filter((x) => upgradeCandidates(x, raw).length > 0), [subs.data, raw]);
  const asked = subByWholeId(subs.data?.subs, ask.pick?.kind === 'up' ? ask.pick.sub : ask.sub);
  const busiest = readings.filter((r) => r.ok && r.sub && r.upPlan).sort((a, b) => Math.max(0, ...b.lanes.map((x) => x.pct ?? 0)) - Math.max(0, ...a.lanes.map((x) => x.pct ?? 0)))[0];
  const target = asked && upgradeState(asked) === 'ok' ? asked : ((ask.need === 'ai' && able.find((x) => x.id === busiest?.sub)) || able[0] || null);
  const upCards = useMemo(() => {
    if (!target) return [];
    const cols = comparison(raw.map(atListPrice)).plans;
    const ups = new Set(upgradeCandidates(target, raw).map((p) => p.id));
    return cols.filter((c) => checkoutPlan(c, raw) && columnMode(c, target, ups, cols, raw) === 'upgrade');
  }, [target, raw]);

  // ── What leads ──
  const newFit = planFit(t, onSale.filter((c) => !full(c.id) && !locked(c.id)), [], null, ask.months, freeData, free.used, subs.data && !subs.isError && !subs.data.partial ? paid : undefined);
  const upFit = target ? planFit(t, upCards, readings, target, null, freeData, free.used, undefined) : null;
  const machines = list.data?.listings ?? [];
  const choices: Choices = {
    plan: newFit?.id ?? null,
    plans: onSale.map((c) => c.id),
    ups: [...upCards].sort((a, b) => Number(b.id === upFit?.id) - Number(a.id === upFit?.id)).map((c) => c.id),
    upSub: target?.id ?? null,
    machines,
  };
  // Asked for one server by name: its larger plan leads, never a second server.
  const need = ask.sub && target && target === asked && upCards.length > 0 ? 'ai' : ask.need;
  const pick = shownOf(need, ask.pick, choices);
  const lead = shownOf(need, null, choices);
  const card = pick?.kind === 'plan' ? onSale.find((c) => c.id === pick.plan) : pick?.kind === 'up' ? upCards.find((c) => c.id === pick.plan) : undefined;
  const machine = pick?.kind === 'machine' ? (machines.find((l) => l.id === pick.id) ?? null) : null;
  const up = pick?.kind === 'up' ? target : null;
  const isLead = !!pick && !!lead && pickText(pick) === pickText(lead);
  // Opened on one certain thing that can still be had: nothing beside it.
  const only = !!ask.only && !!pick && !!ask.pick && !replaced(ask.pick, pick);

  // A city the address names goes on to the order, which says so when it has no room any more.
  const region = pick?.kind === 'plan' && !isStandalone() && !moneyInWebHub() ? ask.city : null;

  const here = (over: Partial<Ask> = {}): string => askHref({ ...ask, only, pick, ...over });
  const set = (over: Partial<Ask>) => go(here(over), { replace: true, keepScroll: true });
  const step = (to: Partial<Ask>) => go(here(to), { keepScroll: true });
  const close = () => go(closeTo(ask.from, { plan: card?.id, machine: pick?.kind === 'machine' }), { replace: true, gone: true });

  const term = card && !up ? cardTerm(card, ask.months) : null;
  const rental = machine ? termFor(machine, ask.days === null ? undefined : String(ask.days)) : null;
  const buy = () => {
    if (!pick) return;
    // Without "only": that address goes straight to the order, so closing the order would open it again. A plan's address
    // always does (GetServer.tsx): its order closes to the page this window was opened from.
    const from = here({ only: false });
    if (pick.kind === 'plan' && card)
      go(withRegion(links.checkout('buy', { view: 'plans', plan: card.id, exact: true, family: card.family, sale: !!card.sale, term: term?.term.termMonths ?? null, from: ask.from ?? links.view('plans') }), region));
    else if (pick.kind === 'up' && card) go(links.checkout('upgrade', { view: 'plans', sub: pick.sub, plan: card.id, exact: true, family: card.family, from }));
    else if (machine && rental) go((machine.kind === 'stock' ? links.rent : links.reserve)(machine.id, rental.days, from));
  };

  const amount = wallet.isError ? null : centsFromUsd(wallet.data?.general ?? '');
  const walletLine = amount === null || amount === undefined ? (wallet.isPending ? null : <span className={s.wallet}>{w(refusedHere(wallet.error) ? 'wallet.locked' : 'wallet.unread')}</span>) : <span className={s.wallet}>{w('wallet', { amount: cents(amount) })}</span>;
  const backButton = <Button variant="secondary" chip={false} onPress={() => go(here({ step: 'offer' }), { replace: true })}>{w('back')}</Button>;

  // ── All machines ──
  const looked = ask.step === 'machines' ? (machines.find((l) => ask.pick?.kind === 'machine' && l.id === ask.pick.id) ?? cheapestMonth(machines)?.listing ?? machines[0] ?? null) : null;

  // What was picked is not there: when the list it would be in could not be read, that is said, and nothing else is offered.
  const missing = missingIn(ask.pick, pick);
  const ofMachines = ask.need === 'vm' || missing === 'machines';
  const waiting = (ofMachines && list.isPending) || (ask.need !== 'vm' && (plans.isPending || (subs.isPending && !subs.isError)));
  const noMachines = ofMachines ? (list.error ?? (missing === 'machines' ? list.railError : null)) : null;
  const noPlans = ask.need !== 'vm' && plans.isError ? plans.error : null;
  const failed = noMachines ?? noPlans ?? (missing === 'servers' && subs.isError ? subs.error : null);
  const readAgain = () => void (noMachines ? list.refetch() : noPlans ? plans.refetch() : subs.refetch());

  // Nothing to decide first (no room left on the free server, no larger server or whole machine that would fit better): the
  // order opens at once, one window from the button to the server. The plan then stands in the address.
  const freeRead = !freeStatus.pending && (kinds.data !== undefined || kinds.isError);
  const straight = !ask.pick && !ask.sub && ask.step === 'offer' && !waiting && !failed && !banned && may.plan && freeRead && freeLeft <= 0
    && pick?.kind === 'plan' && !!card && !full(pick.plan) && !locked(pick.plan) ? here() : null;
  useEffect(() => {
    if (straight) go(straight, { replace: true, keepScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per address
  }, [straight]);

  /** What the server pays a month on the larger plan; null where only the order's quote can say, and then no price is shown. */
  const upMonth = (id: string): number | null => {
    const to = raw.find((x) => x.id === id);
    return target && to ? upgradeMonth(target, to, null, raw) : null;
  };

  /** The row of one of the other ways. */
  const row = (p: Pick) => {
    const key = pickText(p);
    const press = () => set({ pick: p, city: p.kind === 'plan' ? ask.city : null, days: null });
    if (p.kind === 'machine') {
      const l = machines.find((x) => x.id === p.id);
      const from = l ? fromTerm(l) : null;
      return l && from ? <ThingRow key={key} mark={<PickFlag code={l.country} place={placeLine(l)} />} name={machineName(l)} line={machineLine(w, l)} end={<Price big={money(from.totalCents)} per={w('days', { count: from.days })} />} onPress={press} /> : null;
    }
    const c = (p.kind === 'up' ? upCards : onSale).find((x) => x.id === p.plan);
    if (!c) return null;
    const computers = c.computers === null ? null : w('other.computers', { count: c.computers });
    const memory = memoryOf(c);
    const monthly = p.kind === 'up' ? upMonth(c.id) : (cardTerm(c, ask.months)?.term.effectiveCentsPerMonth ?? c.priceCents);
    const line = p.kind === 'up' ? computers && w('other.up', { plan: c.title, computers }) : computers && memory && w('other.plan', { computers, memory });
    return (
      <ThingRow key={key} mark={<span className={s.mini}><MachineArt kind={c.tier === 'plus' ? 'plus' : 'pro'} /></span>} name={p.kind === 'up' && target ? w('up.other', { server: hostLabel(target) }) : c.title} line={line || undefined}
        end={monthly === null ? undefined : <Price big={priceShort(monthly)} per={w('month')} />} onPress={press} />
    );
  };

  const forSale = machines.filter(buyable).length;
  const cheapest = cheapestMonth(machines);
  const ready = readyOf(w, machine);

  const lines = term ? cardTermLines(term, ask.months) : null;
  const setup = rental ? splitTerm(rental).setup : null;
  const setupLine = setup ? w('setup', { amount: money(setup) }) : null;

  const why = up && upGone(ask.pick, choices) ? w('up.gone', { server: hostLabel(up) }) : replaced(ask.pick, pick) ? w('gone') : up ? upFit?.id === card?.id && isLead ? upFit?.why : w('up.stops')
    : machine ? (cheapest?.listing.id === machine.id ? w('machine.why') : w('machine.chosen'))
      : card && newFit?.id === card.id ? newFit.why : (card?.desc || null);

  const plan = card && raw.find((x) => x.id === card.id);
  const bought: Bought | null = machine ? { machine } : plan ? { plan } : null;
  const upPrice = up && card ? upMonth(card.id) : null;

  const offer = pick && (card || machine) ? (
    <>
      <section className={s.lead} aria-label={machine ? machineName(machine) : card?.title}>
        <div className={s.say}>
          <div className={s.top}>
          <div>
          <div className={s.nameRow}>
            <h3>{up && card ? w('up.name', { server: hostLabel(up), plan: card.title }) : machine ? machineName(machine) : card?.title}</h3>
            <span className={s.kind}>{machine ? <InfoTip text={w('kind.whole.tip')} subject={w('kind.whole')}>{w('kind.whole')}</InfoTip> : <InfoTip text={w('kind.shared.tip')} subject={w('kind.shared')}>{w('kind.shared')}</InfoTip>}</span>
          </div>
          {why && (!only || up || machine) && <p className={s.why}>{why}</p>}
          </div>
          <div className={s.art}><MachineArt kind={machine ? 'bare' : card?.tier === 'plus' ? 'plus' : 'pro'} /></div>
          </div>
          {(!up || upPrice !== null) && (
            <p className={s.price}>
              <b>{machine ? (rental ? money(rental.totalCents) : w('machine.none')) : priceShort(up ? upPrice : (term?.term.effectiveCentsPerMonth ?? card?.priceCents))}</b>
              <span>{machine ? rental && w('days', { count: rental.days }) : w('month')}</span>
            </p>
          )}
          <p className={s.small}>{up ? <>{t('up.keeps')} {w('up.now')}</> : machine ? setupLine : lines ? <>{say(t, lines.note)}{lines.save && <em>{say(t, lines.save)}</em>}</> : null}</p>
          {bought && <WhatYouGet of={bought} whole />}
        </div>
        {(up || machine) && (
          <div className={s.place}>
            {/* An upgrade picks the server, never a city: it stays where it is. */}
            <span className={s.label}>{up ? w(able.length > 1 ? 'up.which' : 'where') : <InfoTip text={w('where.tip')} subject={w('where')}>{w('where')}</InfoTip>}</span>
            {place()}
          </div>
        )}
        {machine ? rental && <MustKnow of={{ kind: 'machine', holdDays: rental.holdDays, listing: machine }} /> : card && <MustKnow of={{ kind: up ? 'up' : 'plan', holdDays: card.holdDays }} />}
      </section>
      {bought && <div className={s.folds}><Folds t={t} of={bought} name={card?.title ?? ''} other={false} up={up && plan ? { sub: up, plan, quote: null } : null} facts={machine && <MachineFacts listing={machine} w={w} />} note={null} /></div>}
      {!only && <Rows label={w('others')}>
        {/* Under the upgrade of one certain server a plan of its own would look like a smaller or an equal upgrade. */}
        {othersOf(need, pick, choices).filter((p) => !(up && ask.sub) || p.kind !== 'plan').map(row)}
        {forSale > 0 && (
          <ThingRow mark={<span className={s.mini}><MachineArt kind="bare" /></span>} name={ask.need === 'vm' || machine ? w('other.machines') : w('other.machine')} line={w('other.machineLine', { count: forSale })}
            end={cheapest ? <Price big={w('other.from', { price: money(cheapest.term.totalCents) })} per={w('days', { count: 30 })} /> : undefined}
            onPress={() => step({ step: 'machines', pick: machine ? pick : null })} />
        )}
      </Rows>}
    </>
  ) : null;

  /** Where the machine stands, or the server that becomes larger. A plan's city is chosen in the order. */
  function place(): ReactNode {
    if (machine)
      return (
        <div className={s.fixed}>
          <PickFlag code={machine.country} />
          <b>{machine.city || localCountryName(machine.country)}</b>
          {machine.city && machine.city !== localCountryName(machine.country) && <span>{localCountryName(machine.country)}</span>}
        </div>
      );
    if (up) {
      const many = able.length > 1;
      return (
        <>
          {many && <PlainPick label={w('up.which')} value={up.id} onChange={(id) => {
            const to = upgradeCandidates(able.find((x) => x.id === id)!, raw);
            const plan = (to.find((p) => p.id === card?.id) ?? to[0])?.id;
            set({ sub: id, pick: plan ? { kind: 'up', sub: id, plan } : null });
          }} options={able.map((x) => ({ value: x.id, label: hostLabel(x) }))} />}
          <p className={s.small}>{subPlaceName(up) ? t('loc.stays', { server: hostLabel(up), place: subPlaceName(up) ?? '' }) : w('city.stays')}</p>
        </>
      );
    }
    return null;
  }

  const body = ask.step === 'machines' ? (
    <Machines read={list} selected={looked} onSelect={(id) => set({ pick: { kind: 'machine', id } })}>
      {looked && (
        <>
          <div className={s.detailHead}>
            <PlaceMap country={looked.country} others={[]} />
            <h3>{machineName(looked)}</h3>
            <p>{listingRules.locationLine(looked)}</p>
          </div>
          {!buyable(looked) && <p className={s.small}>{w('machine.notNow')}</p>}
          <MachineFacts listing={looked} w={w} />
        </>
      )}
    </Machines>
  ) : ask.step === 'details' ? (
    <div className={s.stack}>
      <BareFactsRead cell={bareCell} />
      <PlansCompare t={t} bare={bare} term={ask.months} listPrices={false} regions={Object.fromEntries(onSale.map((c) => [c.id, planRegions(readOf(c.id), refusedHere(readOf(c.id)?.error))]))} />
      {!banned && onSale.some((c) => c.sale !== undefined) && <CodeField t={t} onUsable={() => void plans.refetch()} />}
    </div>
  ) : failed ? (
    <ErrorState size="sm" title={w(noMachines ? 'find.error' : noPlans ? 'error' : 'error.servers')} error={failed} {...(refusedHere(failed) ? {} : { onRetry: readAgain })} />
  ) : waiting || straight || (!ask.pick && !freeRead) ? (
    <Skeleton variant="detail" />
  ) : (
    <div className={s.stack}>
      {!banned && <OpenNotice t={t} />}
      {freeLeft > 0 && ask.need !== 'vm' && ask.need !== 'ai' && (
        <div className={s.room} role="status">
          <span>{w('room', { count: freeLeft, server: freeLabel ?? w('room.free') })}</span>
          {ask.need === 'room' ? <Button size="sm" onPress={close}>{w('room.use')}</Button> : <Link variant="nav" href={computersLinks.create}>{w('room.use')}</Link>}
        </div>
      )}
      {offer && !banned && <CannotBuy of={machine ? 'machine' : 'plan'} />}
      {offer ?? <EmptyState size="sm" icon="market" title={ask.need === 'vm' ? w('none.vm') : w('none')} />}
    </div>
  );

  const primary = ask.step === 'machines'
    ? looked && { label: w('machine.take'), press: () => go(here({ step: 'offer', pick: { kind: 'machine', id: looked.id }, days: null }), { replace: true }), off: buyable(looked) ? null : w('machine.notNow') }
    : ask.step === 'offer' && offer && !failed && !waiting && (machine ? may.machine : may.plan)
      ? { label: up ? w('upgrade', { name: hostLabel(up) }) : machine ? w('machine.get') : w('get', { name: card?.title ?? '' }), press: buy, off: banned ? t('mkt.suspended') : pick?.kind === 'plan' && full(pick.plan) ? t('plans.regionsFull') : pick?.kind === 'plan' && locked(pick.plan) ? w('city.locked') : null }
      : null;

  return (
    <Dialog
      overlayId="billing-getserver"
      isOpen
      onOpenChange={(open) => { if (!open) close(); }}
      size="lg"
      sign="server"
      scene="server"
      title={w(ask.step === 'machines' ? 'machines.title' : ask.step === 'details' ? 'details.title' : up ? 'up.title' : 'title')}
      why={w(ask.step === 'machines' ? 'machines.why' : ask.step === 'details' ? 'details.why' : `why.${ask.need}`)}
      cancelLabel={w('notNow')}
      footer={ask.step === 'offer' ? <span className={s.foot}>{!up && !!offer && !failed && !waiting && !banned && (ready.tip ? <InfoTip text={ready.tip} subject={ready.text}>{ready.text}</InfoTip> : <span>{ready.text}</span>)}{walletLine}</span> : <span className={s.foot}>{backButton}</span>}
      {...(primary ? { primaryLabel: primary.label, onPrimary: primary.press, primaryDisabled: !!primary.off } : {})}
      {...(primary?.off ? { primaryDisabledReason: primary.off } : {})}
    >
      {body}
    </Dialog>
  );
}

function Price({ big, per }: { big: string; per: string }) {
  return <span className={s.end}><b>{big}</b><span>{per}</span></span>;
}
