// What comes after "Get Plus", "Get Pro" or "Get this machine": one calm list from the choice to the price, then how far the
// server is. The Checkout drawer owns the purchase (its states, its key, its send); here is only how it looks. Every amount is
// the quote's own; the prices on the terms are the plan's or the machine's.
import { Button, CountryFlag, Disclosure, Icon, InfoTip, OutcomeBanner, Skeleton, formatDate, useStrings } from '@kit';
import { PickFlag, PickTiles, Pick as Dropdown } from '../../../kit/pick';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import type { CheckoutKind, CheckoutQuote, CheckoutResult } from '../checkout-logic';
import { useKindsRead, useSubs, type Listing as MarketListing } from '../data';
import { useMustKnow, type MustKnowLine, type MustKnowOf } from '../getserver/MustKnow';
import { Machine, type MachineKind } from '../lineup/Machine';
import lineupStrings from '../lineup/strings.en.json';
import { codeLine } from '../lineup/words';
import { cents, termName, termOffer } from '../logic';
import { say, type T } from '../parts/Bits';
import { walletAfter, walletNow, paidLater } from '../parts/BuyPlan';
import { awaitServer } from '../parts/have/awaited';
import type { LocationFieldProps } from '../parts/LocationField';
import { placeName, placeParts } from '../plans-regions';
import { delivery, splitTerm, termFor, termRates, type Listing } from '../servers/logic';
import type { BillingTerm, Word } from '../types';
import { Folds, WhatYouGet, type Bought } from './Included';
import { RenewLine } from './Renew';
import strings from './strings.en.json';
import s from './order.module.css';

/** The web's own look; the terminal has none (Order.term.tsx). */
export const ORDER: boolean = true;
export const orderWindow: string | undefined = s.window;

/** The machine itself in the window's picture, on the ground line of the head. */
export function OrderArt({ kind }: { kind: MachineKind }) {
  return <span className={s.art} data-kind={kind} aria-hidden="true"><Machine kind={kind} /></span>;
}

/** `under`: a sentence, which stands under its name over the whole width. */
function Line({ name, tip, children, strong, bad, under }: { name: string; tip?: string | undefined; children: ReactNode; strong?: boolean; bad?: boolean; under?: boolean }) {
  return (
    <div data-strong={strong ? '' : undefined} data-bad={bad ? '' : undefined} data-under={under ? '' : undefined}>
      <dt>{tip ? <InfoTip text={tip} subject={name}>{name}</InfoTip> : name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A fact that costs data or money later, the details behind its name. */
const Must = ({ m, children }: { m: MustKnowLine; children: ReactNode }) => (
  <div data-under={m.id === 'unpaid' ? '' : undefined}>
    <dt><InfoTip text={m.tip} subject={m.name} {...(m.link ? { link: m.link } : {})}>{m.name}</InfoTip></dt>
    <dd>{m.more ? <span className={s.fact}>{children}<small>{m.more}</small></span> : children}</dd>
  </div>
);

/** One of the two halves of the order, under its title. */
function Half({ title, of, children }: { title: string; of: 'what' | 'pay'; children: ReactNode }) {
  return <section className={s.half} data-half={of}><h3>{title}</h3><div>{children}</div></section>;
}

const AUTO = 'auto';
const cityId = (region: string): string => `r:${region}`;

/** The place as one dropdown; a plan with one place says it. */
function Place({ t, value, onChange, read, place, note, refused, focusRef, disabled }: LocationFieldProps & { t: T }) {
  const w = useStrings(strings);
  const box = useRef<HTMLSpanElement>(null);
  useFocusTo(box, focusRef, disabled);
  const list = read.isError ? [] : (read.data ?? []);
  // A place that was just refused is no settled fact: the choice stands there again and takes the focus.
  const one = list.length === 1 && list[0]!.available && !note && !refused ? list[0]! : null;
  const picked = value ? list.find((r) => r.region === value.code) : undefined;
  const allFull = list.length > 0 && !list.some((r) => r.available);
  // The refusal is said on top, once. That the choice went back to Automatic since is another fact, and is said here.
  const said = refused && (value || !note) ? null
    : value ? (picked && !picked.available ? t('loc.fullNow') : place && place.region !== value.code ? t('loc.answerSays', { place: placeName(place) }) : null)
      : note ? t(note === 'reset' ? 'loc.reset' : 'loc.dropped') : read.isError ? t('loc.listErr') : read.isPending ? t('loc.loading') : allFull ? t('plans.regionsFull') : null;
  return (
    <Line name={w('where')} tip={w('where.tip')}>
      <span ref={box} className={s.place}>
        {one ? <Spot country={one.country} name={placeName(one)} /> : (
          <Dropdown
            label={w('where')} plain sign="map" memory="server-city" fieldBits={[]} isDisabled={disabled}
            value={value ? cityId(value.code) : AUTO}
            onChange={(id) => {
              if (id === AUTO) return onChange(null);
              const r = list.find((x) => cityId(x.region) === id);
              if (r?.available) onChange({ code: r.region, name: placeName(r), country: r.country });
            }}
            rows={[
              { id: AUTO, name: !value && !refused && place ? w('where.autoNow', { place: place.city || placeName(place) }) : w('where.auto'), ...(allFull ? {} : { bits: [{ text: w('where.autoBit') }] }) },
              ...(value && !picked ? [{ id: cityId(value.code), name: value.name, flag: value.country }] : []),
              ...list.map((r) => {
                const { city, country } = placeParts(r);
                return { id: cityId(r.region), name: city || placeName(r), flag: r.country, ...(city && country ? { bits: [{ text: country }] } : {}), keywords: [r.region, r.country], ...(r.available ? {} : { disabledReason: w('where.full') }) };
              }),
            ]}
          />
        )}
        {said && <span className={s.said} role="status">{said} {read.isError && <Button size="sm" variant="ghost" onPress={() => void read.refetch()}>{w('wallet.again')}</Button>}</span>}
      </span>
    </Line>
  );
}

const Spot = ({ country, name }: { country: string; name: string }) => <span className={s.spot}>{country && <PickFlag code={country} />}{name}</span>;

/** "Move the focus to the choice", asked for by a refusal; it waits while the form is locked. */
function useFocusTo(box: { current: HTMLElement | null }, ref: MutableRefObject<(() => void) | null> | undefined, off: boolean) {
  const wanted = useRef(false);
  const now = () => {
    const el = box.current?.querySelector<HTMLElement>('input:checked:not(:disabled), button:not([disabled])') ?? null;
    el?.scrollIntoView?.({ block: 'nearest' });
    el?.focus();
    wanted.current = !el || el.ownerDocument.activeElement !== el;
  };
  useEffect(() => {
    if (!ref) return;
    ref.current = now;
    if (wanted.current && !off) now();
    return () => { ref.current = null; };
  });
}

export interface OrderTerm {
  value: number;
  onChange: (n: number) => void;
  /** A plan's terms in months, or a machine's days. */
  months?: readonly { term: BillingTerm; gone?: boolean }[];
  days?: readonly number[];
  note?: string | undefined;
  focusRef?: MutableRefObject<(() => void) | null>;
  disabled: boolean;
}

function Terms({ t, term, machine }: { t: T; term: OrderTerm; machine: Listing | null }) {
  const w = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  useFocusTo(box, term.focusRef, term.disabled);
  const rates = machine ? termRates(machine.terms) : null;
  const options = term.months
    ? term.months.map(({ term: x, gone }) => {
        const offer = termOffer(x);
        return { value: String(x.termMonths), label: say(t, termName(x.termMonths)), aside: { text: cents(x.chargeCents), ...(offer && !gone ? { tag: say(t, offer) } : {}) }, ...(gone ? { disabledReason: t('buy.termNoLonger') } : {}) };
      })
    : (term.days ?? []).map((d) => {
        const own = machine?.terms.find((x) => x.days === d);
        const pct = rates?.get(d)?.savePercent;
        return { value: String(d), label: w('term.days', { count: d }), ...(own ? { aside: { text: cents(own.totalCents), ...(pct ? { tag: w('term.less', { pct }) } : {}) } } : {}) };
      });
  return (
    <div ref={box} className={s.terms}>
      {options.length > 1 && <PickTiles<string> label={w('term')} options={options} value={String(term.value)} onChange={(v) => term.onChange(Number(v))} isDisabled={term.disabled} />}
      {term.note && <p className={s.said} role="status">{term.note}</p>}
    </div>
  );
}

/** `on`: what the subscriptions say now. `change`: the switch is offered here. Only for a server on hold: one that still runs past its date is charged by the switch itself, within a minute, beside this payment. */
export interface RenewOff { id: string; name: string; on: boolean; change: boolean }

export interface OrderBodyProps {
  t: T;
  kind: CheckoutKind;
  /** null: being read, or not readable (`failed` says so). */
  q: CheckoutQuote | null;
  /** What stands over the order: the price moved, sold out, a refusal. */
  top: ReactNode;
  failed: ReactNode;
  term: OrderTerm | null;
  location: (LocationFieldProps & { key?: string }) | null;
  /** An upgrade's or a payment's server, which stays where it is. */
  stays: { country: string; name: string } | null;
  /** The market's row of this machine; null while unread or for a plan. */
  machine: Listing | null;
  listing: MarketListing | null;
  holdDays: number | null;
  /** The normal price in cents beside a reduced one. */
  was: number | null;
  short: number;
  /** The last read of the wallet failed. */
  onReload: (() => void) | null;
  onFunds: (() => void) | null;
  lock: boolean;
  /** The discount code's note, then "Have a code?". */
  code: ReactNode;
  /** The plan or the machine whose list of what it includes is shown; null when paying for a server one has. */
  bought: Bought | null;
  /** The plan's or the machine's name. */
  name: string;
  /** Every fact of the plan or the machine. */
  facts: ReactNode;
  extra: readonly Word[];
  freeLine: string | null;
  renew: ReactNode;
  /** Paying for a server whose auto-renew was off: the payment leaves it off, so that is said with the date, or the switch stands there. */
  renewOff: RenewOff | null;
  /** The box about drives nobody counts. */
  drives: ReactNode;
  /** The agreement: that there is no refund stays in sight, however long the order is. */
  consent: ReactNode;
}

export function OrderBody({ t, kind, q, top, failed, term, location, stays, machine, listing, holdDays, was, short, onReload, onFunds, lock, code, bought, name, facts, extra, freeLine, renew, renewOff, drives, consent }: OrderBodyProps) {
  const w = useStrings(strings);
  const l = useStrings(lineupStrings);
  const market = kind === 'rent' || kind === 'reserve';
  const own = machine && term ? termFor(machine, String(term.value)) : null;
  // The machine's own read carries the days too, where the list of all machines is not read.
  const hold = market ? (own ? own.holdDays : term ? (listing?.holds?.[String(term.value)] ?? null) : null) : holdDays;
  const of: MustKnowOf = market
    ? { kind: 'machine', holdDays: hold, layout: listing?.layout ?? null, server: listing?.name ?? '', machine: listing?.machine ?? '' }
    : { kind: kind === 'upgrade' ? 'up' : 'plan', holdDays: hold };
  // A machine says in plain sight that the rental ends by itself, after the days chosen here, then what happens to it.
  const ends = market && term ? `${w('ends', { count: term.value })} ${hold === null ? w('ends.some') : hold < 1 ? w('ends.none') : hold === 1 ? w('ends.day') : w('ends.days', { days: hold })}` : null;
  const must = useMustKnow(of).map((m) => (m.id === 'unpaid' && ends ? { ...m, text: ends } : m));

  const at = q ? q.lines.findIndex((l) => l.strong) : -1;
  // With a code the struck price of the same term says it all: the sum above it would start from the reduced monthly price.
  const parts = q && at > 0 && (market || was === null) ? q.lines.slice(0, at).filter((l) => l.cents !== 0) : [];
  const split = parts.length > 1 || parts.some((l) => l.note) ? parts : [];
  const partName = (label: string, vars?: Word['v']) => (label === 'mkt.bdRental' ? w('part.rental') : label === 'mkt.bdSetup' ? w('part.setup') : t(label as Word['k'], vars));
  const now = q ? walletNow(q) : null;
  const after = q ? walletAfter(q) : null;
  const credit = q?.lines.find((l) => l.label === 'buy.referral');
  // What a price read warns of stands with what is paid later (an upgrade that ends yearly billing). "Ready" and "No way back" say the other two.
  const later = [
    ...(q?.warnings ?? []).filter((n) => n.k !== 'up.downtime' && n.k !== 'up.oneWay'),
    ...(q?.notes ?? []).filter((n) => paidLater(n) || n.k.startsWith('up.') || n.k === 'subs.payLine'),
  ];
  const rental = own ? splitTerm(own).rental : null;
  // At once only from stock: a pre-order that lists no wait at all says one hour.
  const instant = kind === 'rent' && (!machine || machine.kind === 'stock') && !!listing?.instant;
  const when = machine && !instant ? delivery(machine.deliveryHours) : null;
  const ready = !market ? null : instant ? w('ready.now') : !when || when.k === 'unknown' ? w('ready.unknown') : when.k === 'now' ? w('ready.hours', { count: 1 }) : w(`ready.${when.k}`, { count: when.n });

  const mustKnow = q && (
    <dl className={`${s.lines} ${s.must}`} aria-label={w('facts')}>
      {must.filter((m) => m.id !== 'unpaid').map((m) => <Must key={m.id} m={m}>{m.text}</Must>)}
    </dl>
  );
  const what = (
    <>
      {!market && bought && <WhatYouGet of={bought} />}
      {kind !== 'pay' && <dl className={s.lines} aria-label={w('facts')}>
        {location ? <Place {...location} t={t} /> : stays ? <Line name={w('where')} tip={w('where.tip')}><Spot {...stays} /></Line> : null}
        <Line name={w('ready')} tip={market && instant ? w('ready.now.tip') : undefined}>
          {kind === 'upgrade' ? w('ready.up') : ready ?? w('ready.plan')}
        </Line>
      </dl>}
      {/* Said before paying, not only on hover. */}
      {kind === 'reserve' && <p className={s.said}>{w('ready.offer.tip')}</p>}
      {market && !failed && mustKnow}
      {market && bought && <WhatYouGet of={bought} />}
    </>
  );
  const money = (
    <>
      {failed ?? (!q ? <div role="status" aria-label={w('reading')}><Skeleton variant="rows" rows={3} /></div> : (
        <>
          <dl className={s.lines} aria-label={w('today')}>
            {split.map((l) => <Line key={l.label} name={partName(l.label, l.vars)}>{l.tone === 'ok' ? '−' : ''}{cents(l.cents)}{l.note ? ` (${say(t, l.note)})` : ''}</Line>)}
            <Line name={w('today')} tip={w('today.tip', { amount: cents(q.chargeCents) })} strong>{was !== null && <><del>{cents(was)}</del> </>}{cents(q.chargeCents)}{market && was !== null && own?.code && <em className={s.code}>{codeLine(l, own.code)}</em>}</Line>
            {/* Used first, so it stands before the wallet, whose line already counts it. */}
            {credit && !!credit.cents && <Line name={w('credit')}>{cents(credit.cents)}</Line>}
            <Line name={w('wallet')} bad={short > 0}>
              {/* What is missing is known without the split between the wallet and the Referral credit. */}
              {short > 0 && q.balanceCents !== null ? <>{now !== null && <span>{cents(now)},</span>}<b>{w('wallet.missing', { amount: cents(short) })}</b></>
                : q.balanceCents === null || now === null ? <span>{w('wallet.unread')}</span>
                  : after !== null ? w('wallet.after', { now: cents(now), after: cents(after) }) : cents(now)}
              {short > 0 && onFunds && <Button size="sm" icon="plus" isDisabled={lock} onPress={onFunds}>{w('wallet.add')}</Button>}
              {q.balanceCents === null && onReload && <Button size="sm" isDisabled={lock} onPress={onReload}>{w('wallet.again')}</Button>}
            </Line>
            {market ? (own && (
              <Line name={w('then.machine')} tip={w(kind === 'reserve' && renew ? 'then.tip.renew' : 'then.tip')}>
                {own.sale && !own.code ? w('then.sale') : w('then.days', { count: own.days, amount: cents(own.code?.renewCents ?? rental ?? own.totalCents) })}
                {own.code && !own.code.today && <em className={s.code}>{codeLine(l, own.code)}</em>}
              </Line>
            )) : later.length > 0 && <Line name={w('then')} under>{later.map((n) => <span key={n.k} className={s.sentence}>{say(t, n).replace(/\.$/, '')}</span>)}{renewOff && !renewOff.change && !renewOff.on && <span className={s.sentence}>{w('then.off')}</span>}</Line>}
            {renewOff?.change && <RenewLine t={t} {...renewOff} lock={lock} />}
            {/* What happens without a renewal stands beside it, as one more fact of the order. */}
            {must.filter((m) => m.id === 'unpaid').map((m) => <Must key={m.id} m={m}><span className={s.sentence}>{kind === 'buy' && later.length > 0 && w('renew.may')} {m.text}</span></Must>)}
          </dl>
          {/* Its later price stands with the other prices, never under the agreement that stays at the foot. */}
          {renew && <div className={s.agree}>{renew}</div>}
          {!market && mustKnow}
          {/* Beside what is paid, never only in the closed list (owner, 2026-12-31). */}
          {freeLine && <p className={s.said}>{freeLine}</p>}
        </>
      ))}
    </>
  );
  // Over the whole window: a comparison needs the width.
  const every = bought ? (
    <Folds t={t} of={bought} name={name} other={kind === 'buy' && !lock} facts={facts}
      note={market ? <p className={s.said}>{w('same')} {w('adds')}</p> : kind === 'buy' && <p className={s.said}>{w('adds')}</p>} />
  ) : facts && <Disclosure title={w('more')}>{facts}</Disclosure>;

  return (
    <div className={s.order} aria-busy={lock || undefined}>
      {top}
      {term && <Terms t={t} term={term} machine={machine} />}
      {/* What one gets beside what it costs, in one frame; everything in it folds out below both, where a comparison has the width. */}
      {market || bought ? (
        <div className={s.frame} data-window-broad="">
          <Half of="what" title={market ? l('open.machine') : w('get')}>{what}</Half>
          <Half of="pay" title={l('open.pay')}>{money}</Half>
          {every && <div className={s.every}>{every}</div>}
        </div>
      ) : <>{what}{money}</>}
      <div className={s.folds}>{code}{!market && !bought && every}</div>
      {extra.map((n) => <p key={n.k} className={s.said}>{say(t, n)}</p>)}
      {q && drives && <div className={s.agree}>{drives}</div>}
      {q && <div className={s.consent}>{consent}</div>}
    </div>
  );
}

/** How far a paid server is, as the account's own lists say it. */
export type Setup = 'setup' | 'ready' | 'failed';

const EVERY = 15_000;
/** A machine from stock is there in seconds, so it is looked for more often until it is late. */
const EVERY_INSTANT = 5_000;
const LATE = 60_000;

/** `on`: the purchase went through. The lists are read again until the server runs. */
export function useSetup(on: boolean, r: Pick<CheckoutResult, 'sub' | 'serverId' | 'setupFailed'> | null): Setup {
  const subs = useSubs();
  const kinds = useKindsRead();
  const sub = r?.sub ? subs.data?.subs.find((x) => x.id === r.sub) : undefined;
  // A plan runs when its own subscription is active with a server and nothing in progress; a machine when the account's
  // list has it with an active rental. Anything not read yet counts as still being set up.
  const machine = !r?.sub && r?.serverId ? kinds.data?.servers?.find((x) => x.serverId === r.serverId) : undefined;
  const runs = r?.sub
    ? !!sub && sub.state === 'active' && !!sub.server_id && !sub.active_operation_id
    : machine?.rental?.status === 'active';
  // Once seen running it stays ready: a later read that fails or comes back empty takes nothing back.
  const id = r?.sub ?? r?.serverId ?? null;
  const ran = useRef<string | null>(null);
  if (runs && id) ran.current = id;
  const state: Setup = r?.setupFailed || sub?.state === 'delivery_failed' || sub?.state === 'change_stuck' ? 'failed'
    : runs || (id !== null && ran.current === id) ? 'ready' : 'setup';
  const again = useRef(() => {});
  again.current = () => { void subs.refetch(); void kinds.refetch(); };
  const wait = on && state === 'setup' && !!(r?.sub || r?.serverId);
  // The list of servers goes on looking for it when this window is closed before.
  useEffect(() => { if (wait && id) awaitServer(id); }, [wait, id]);
  const late = useLate(wait);
  const every = r?.sub || late ? EVERY : EVERY_INSTANT;
  useEffect(() => {
    if (!wait) return;
    const timer = setInterval(() => again.current(), every);
    return () => clearInterval(timer);
  }, [wait, every]);
  return state;
}

/** Waited for longer than a minute. */
function useLate(waiting: boolean): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setLate(true), LATE);
    return () => { clearTimeout(timer); setLate(false); };
  }, [waiting]);
  return late;
}

export interface OrderDoneProps {
  t: T;
  kind: CheckoutKind;
  name: string;
  result: CheckoutResult | null;
  already: boolean;
  setup: Setup;
  /** The normal price in cents beside a reduced one. */
  was: number | null;
  /** What was charged, in one sentence, when no amount is known. */
  charged: string;
}

/** After the payment: paid, being set up, ready. */
export function OrderDone({ t, kind, name, result: r, already, setup, was, charged }: OrderDoneProps) {
  const w = useStrings(strings);
  const date = (v: string | null | undefined) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? formatDate(d) : null; };
  const booked = kind === 'reserve';
  const ready = setup === 'ready' && !booked;
  const by = date(r?.readyBy);
  const until = date(r?.until);
  const late = useLate(setup === 'setup' && !booked);
  // How long a purchase of before has been waiting is not known here, so no time is promised for it.
  const takes = kind !== 'rent' ? 'done.setup.time' : already ? 'done.setup.before' : late ? 'done.setup.long' : 'done.setup.instant';
  const steps: { id: string; name: string; value: string; state: 'done' | 'now' | 'next' | 'bad' }[] = [
    { id: 'paid', name: w(already ? 'done.paid.before' : 'done.paid'), value: r?.chargedCents == null ? '' : cents(r.chargedCents), state: 'done' },
    ...(booked ? [] : [{ id: 'setup', name: w('done.setup'), value: setup === 'failed' ? w('done.setup.failed') : ready ? w('done.setup.ok') : w(takes), state: setup === 'failed' ? 'bad' as const : ready ? 'done' as const : 'now' as const }]),
    { id: 'ready', name: w('done.ready'), value: booked ? (by ? w('done.ready.by', { date: by }) : '') : '', state: ready ? 'done' : booked ? 'now' : 'next' },
  ];
  if (setup === 'failed') return <OutcomeBanner kind="failed" title={t('buy.failedTitle')} body={charged} /* noDetails: the server's own state, no rejection */ />;
  return (
    <div className={s.order} data-outcome={already ? 'already' : 'done'}>
      {/* The head shows it; a screen reader hears each change here. */}
      <span className={s.heard} role="status">{w(booked ? 'done.title.booked' : ready ? 'done.title.ready' : 'done.title.setup', { name })}</span>
      {already && <p className={s.said}>{charged}</p>}
      <ol className={s.steps} aria-label={w('done.steps')}>
        {steps.map((x) => (
          <li key={x.id} data-state={x.state} aria-current={x.state === 'now' ? 'step' : undefined}>
            <span className={s.mark} aria-hidden="true">{x.state === 'done' && <Icon name="check" size="sm" />}</span>
            <span>{x.name}</span>
            <span>{x.id === 'paid' && was !== null && <><del>{cents(was)}</del> </>}{x.value}</span>
          </li>
        ))}
      </ol>
      <dl className={s.lines}>
        {r?.place && <Line name={w('where')}><span className={s.spot}><CountryFlag code={r.place.country} quiet />{placeName(r.place)}</span></Line>}
        {until && <Line name={w('done.until')}>{until}</Line>}
      </dl>
      {r?.chargedCents == null && !already && <p className={s.said}>{charged}</p>}
    </div>
  );
}
