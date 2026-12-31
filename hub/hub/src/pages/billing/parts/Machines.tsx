// Wallet & usage, "Your servers": what each server costs, when it is due next and whether the wallet covers it, and how much
// of its Hoody AI is used. One row each, all on one grid; pressing a row opens how it is paid, its Hoody AI by kind and what
// can be changed, on the same columns. The servers themselves are the page Servers. From ten on the table takes over.
import { Button, CountryFlag, Icon, InfoTip, Link, Meter, PixelSign, useGo, useNow, useSearch, useStrings } from '@kit';
import { formatShortDate } from '@kit/format';
import { ServerHover } from '@kit';
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { links as computersLinks } from '../../computers/links';
import { useBalance, useFreeServer, useKindsRead, usePlans, useSubs } from '../data';
import type { Beside } from '../domains.pure';
import type { ServerRow } from '../inventory';
import { links } from '../links';
import { cents, laneLevel, laneWords, priceShort, spendOf, type UsageRow } from '../logic';
import { say, type T } from './Bits';
import { useEveryComputer } from './have/computers.data';
import { planPrice } from './have/facts';
import { TEN } from './have/Have';
import { MachineArt } from './have/MachineArt';
import { type Machine, machinesOf } from './have/room.pure';
import haveWords from './have/strings.en.json';
import { type Due, statement } from './Statement.pure';
import s from './Machines.module.css';

/** Up to this many stand as rows with their details; more are a table with search. */
export const FEW = TEN - 1;

export interface MachineAct {
  id: string;
  label: string;
  short?: string | undefined;
  isDisabled?: boolean | undefined;
  disabledReason?: string | undefined;
  onAction: () => void;
}

/** What is said and done about one server, as the section reads it. */
export interface MachineMore {
  name: string;
  kind: string;
  state: ReactNode;
  dates: ReactNode;
  price: ReactNode;
  renew: ReactNode;
  /** How a renewal is paid, only for a server that has the switch. */
  how: string | null;
  hint: ReactNode;
  usage: UsageRow | undefined;
  step: ReactNode;
  acts: readonly MachineAct[];
  /** Its auto-renew switch, off and still to be turned on. */
  turnOn: Omit<MachineAct, 'id' | 'label'> | null;
  /** Whether this sign-in may pay (a limited access key may not). */
  mayPay: boolean;
}

export interface MachinesProps {
  t: T;
  rows: readonly ServerRow[];
  beside: Beside;
  usage: readonly UsageRow[];
  banned: boolean;
  more: (row: ServerRow) => MachineMore;
}

export function Machines({ t, rows, beside, usage, banned, more }: MachinesProps) {
  const subs = useSubs();
  const plans = usePlans();
  const kinds = useKindsRead();
  const free = useFreeServer();
  const every = useEveryComputer();
  const balance = useBalance();
  const spend = spendOf(balance.isError ? null : balance.data).spendableCents;
  // A rental that ends within the week comes first, as on Servers.
  const now = useNow(true, 60_000);
  const machines = useMemo(() => machinesOf({
    rows, now, ended: true, subs: subs.data?.subs ?? [], plans: plans.isError ? [] : (plans.data ?? []), computers: every.rows,
    free: free.data ? { max: free.data.max, used: free.used } : null,
    rentals: Object.fromEntries((kinds.data?.servers ?? []).flatMap((x) => (x.rental ? [[x.rental.id, x.serverId]] : []))),
    ai: Object.fromEntries(usage.map((u) => {
      const read = u.lanes.map((l) => l.pct).filter((n): n is number => n !== null);
      return [u.id, read.length ? Math.max(...read) : null];
    })),
  }), [rows, now, usage, subs.data, plans.data, plans.isError, every.rows, free.data, free.used, kinds.data]);
  // The very payments of the line above, so that no date and no "covers it" can differ from it.
  const dues = useMemo(() => {
    const first = new Map<string, Due>();
    for (const d of statement(rows, spend, now, false, beside).dues) if (!first.has(d.row.id)) first.set(d.row.id, d);
    return first;
  }, [rows, spend, now, beside]);
  // One that stops tomorrow stands before everything but what is on hold.
  const rank = (m: Machine) => (m.next?.k === 'pay' ? 0 : dues.get(m.row.id)?.kind === 'stops' ? 1 : 2);
  const ordered = [...machines].sort((a, b) => rank(a) - rank(b));
  // An address may name one (links.walletOf); pressing takes over.
  const { server } = useSearch();
  const asked = server && machines.some((m) => m.row.id === server) ? server : null;
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  useEffect(() => setPicked(undefined), [server]);
  const chosen = picked === undefined ? asked : picked;
  return (
    <div className={s.box}>
      <div className={s.names} aria-hidden="true">
        <span>{t('col.server')}</span><span>{t('col.price')}</span><span>{t('own.due')}</span><span>{t('more.ai')}</span>
      </div>
      <ul className={s.list}>
        {ordered.map((m) => (
          <Row key={m.row.id} t={t} m={m} more={more(m.row)} due={dues.get(m.row.id)} banned={banned} open={chosen === m.row.id} linked={picked === undefined && asked === m.row.id}
            onPress={() => setPicked(chosen === m.row.id ? null : m.row.id)} />
        ))}
      </ul>
    </div>
  );
}

type Words = ReturnType<typeof useStrings<typeof haveWords>>;
const forMonths = (w: Words, amount: string, months: number) =>
  months === 1 ? w('price.month', { amount }) : months === 12 ? w('price.year', { amount }) : w('price.months', { amount, count: months });

/** The price in the short words the Servers page has; `says`: the whole sentence, where the short one leaves something out. */
function priceOf(w: Words, row: ServerRow): { price: string; says: string } | null {
  if (row.priceCents === null || !row.price) return null;
  const amount = priceShort(row.priceCents);
  if (row.kind === 'plan') return { price: planPrice(w, row), says: '' };
  const count = row.kind === 'metal' && typeof row.price.v?.count === 'number' ? row.price.v.count : null;
  return count === null ? null : { price: w('price.days', { amount, count }), says: w(row.price.k === 'servers.extension' ? 'price.upTo' : 'price.more', { amount, count }) };
}

/** How long a server opened by a link is kept in view: what stands above it is still being read, or a window is still closing. */
const FOLLOW_MS = 2000;

function Row({ t, m, more, due, banned, open, linked, onPress }: { t: T; m: Machine; more: MachineMore; due: Due | undefined; banned: boolean; open: boolean; linked: boolean; onPress: () => void }) {
  const { row } = m;
  const w = useStrings(haveWords);
  const cost = priceOf(w, row);
  const part = useId();
  const box = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!open || !box.current?.scrollIntoView) return;
    const show = () => box.current?.scrollIntoView({ block: 'nearest' });
    show();
    if (!linked) return;
    // The first scroll, press or key of the person ends it.
    const until = performance.now() + FOLLOW_MS;
    const ends = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    let frame = requestAnimationFrame(function step() {
      show();
      if (performance.now() < until) frame = requestAnimationFrame(step);
    });
    const stop = () => {
      cancelAnimationFrame(frame);
      for (const e of ends) window.removeEventListener(e, stop);
    };
    for (const e of ends) window.addEventListener(e, stop, { passive: true });
    return stop;
  }, [open, linked]);
  const art = row.kind === 'metal' ? 'bare' : row.kind === 'free' ? 'free' : /plus/i.test(more.kind) ? 'plus' : 'pro';
  const city = row.place?.split(',')[0]?.trim();
  const calls = m.next?.k === 'pay' || m.next?.k === 'extend' || m.next?.k === 'accept' || m.next?.k === 'renew' || m.next?.k === 'funds';
  const lanes = more.usage?.ok ? more.usage.lanes.filter((l) => !l.off && l.pct !== null) : [];
  const top = [...lanes].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0];
  return (
    <>
      <li className={s.row} data-open={open ? '' : undefined}>
        <div className={s.who}>
          {/* A server whose kind could not be read has no picture of a kind. */}
          <span className={s.art}>{more.kind ? <MachineArt kind={art} /> : <PixelSign name="server" />}</span>
          <div>
            <h3>
              <button type="button" aria-expanded={open} aria-controls={open ? part : undefined} onClick={onPress}>
                <bdi><ServerHover within server={m.serverId ?? undefined}>{more.name}</ServerHover></bdi><Icon name={open ? 'chevron-up' : 'chevron-down'} size="sm" />
              </button>
            </h3>
            <p>{more.kind}{more.kind && city ? ' · ' : ''}{city && <CountryFlag code={row.country}><bdi>{city}</bdi></CountryFlag>}</p>
          </div>
        </div>
        <div className={s.cell}><span className={s.label}>{t('col.price')}</span><bdi>{cost ? (cost.says ? <InfoTip text={cost.says} subject={t('col.price')}>{cost.price}</InfoTip> : cost.price) : more.price}</bdi></div>
        <div className={s.cell}>
          <span className={s.label}>{t('own.due')}</span>
          <DueWords t={t} row={row} due={due} calls={calls} more={more} />
        </div>
        <div className={s.cell}>
          <span className={s.label}>{t('more.ai')}</span>
          {top ? (
            <span className={s.used} title={say(t, laneWords(top))}>
              <Meter size="fill" value={top.pct ?? 0} label={t('more.ai')} tone="neutral" />
              <bdi data-level={laneLevel(top.pct ?? 0)}>{t('aiu.pct', { pct: top.pct ?? 0 })}</bdi>
            </span>
          ) : <span className={s.quiet}><InfoTip text={t('aiu.unknownWhy')} subject={t('more.ai')}>{t('aiu.unknown')}</InfoTip></span>}
        </div>
        <div className={s.do}>{!banned && <Do t={t} m={m} more={more} stops={due?.kind === 'stops'} />}</div>
      </li>
      {open && <li ref={box} id={part} className={s.more}><More t={t} m={m} more={more} banned={banned} /></li>}
    </>
  );
}

/** When it is due next and whether the wallet covers it, or what happens instead. */
function DueWords({ t, row, due, calls, more }: { t: T; row: ServerRow; due: Due | undefined; calls: boolean; more: MachineMore }) {
  if (row.kind === 'free' && row.chip.k !== 'subs.chipOnHold') return <span className={s.quiet}>{t('own.nothing')}</span>;
  if (!due) return <>{more.dates ? <span>{more.dates}</span> : more.state}</>;
  const mark = (calls || due.kind === 'stops') && <i className={s.mark} aria-hidden="true">!</i>;
  const date = <time dateTime={new Date(due.at).toISOString()}>{formatShortDate(due.at, { utc: due.kind === 'pay' })}</time>;
  if (due.kind === 'stops') return <><strong>{mark}{date}</strong><span className={s.quiet}>{t('own.stops')}</span>{row.short > 0 && <span className={s.lacks}>{t('st.short', { amount: cents(row.short) })}</span>}</>;
  if (due.kind === 'ends') return <><strong>{mark}{date}</strong><span className={s.quiet}>{t(row.kind === 'plan' ? 'own.endsOff' : 'own.ends')}</span></>;
  // A renewal says what the row itself lacks (missingOf): of two at the same moment, neither is covered for sure.
  const lacks = due.kind === 'renew' && !due.follows ? row.short : (due.cents ?? 0) > 0 && due.after !== null && due.after < 0 ? -due.after : 0;
  const dated = due.kind !== 'pay' || (row.kind === 'plan' && !!row.deleteAt);
  return (
    <>
      <strong>{mark}{dated ? date : t('subs.chipOnHold')}</strong>
      {due.cents !== null && due.after !== null && <span className={lacks ? s.lacks : s.quiet}>{lacks ? t('st.short', { amount: cents(lacks) }) : t('own.covered')}</span>}
      {due.kind === 'pay' && dated && <span className={s.quiet}>{t('own.deleted')}</span>}
    </>
  );
}

/** One button, only where something must be done. */
function Do({ t, m, more, stops }: { t: T; m: Machine; more: MachineMore; stops: boolean }) {
  const go = useGo();
  const { next, row } = m;
  if (next?.k === 'pay' && !more.mayPay) return null;
  if (next?.k === 'pay') return <Button size="sm" chip={false} aria-label={t('own.payFor', { server: more.name })} onPress={() => go(links.checkout('pay', { sub: row.id, view: 'wallet' }))}>{t(next.retry ? 'subs.retry' : 'subs.payNow')}</Button>;
  if (((stops && row.short === 0) || (next?.k === 'renew' && row.kind === 'plan' && !row.stopSoon)) && more.turnOn) return <Button size="sm" chip={false} aria-label={t('own.turnOnFor', { server: more.name })} isDisabled={more.turnOn.isDisabled} disabledReason={more.turnOn.disabledReason} onPress={more.turnOn.onAction}>{t('own.turnOn')}</Button>;
  if (next?.k === 'funds' || (stops && row.short > 0)) return <Button size="sm" chip={false} icon="plus" onPress={() => go(links.funds(links.view('wallet')))}>{t('addFunds')}</Button>;
  const act = next?.k === 'extend' || next?.k === 'accept' ? more.acts.find((a) => a.id === next.k) : undefined;
  return act ? <Button size="sm" chip={false} aria-label={act.label} isDisabled={act.isDisabled} disabledReason={act.disabledReason} onPress={act.onAction}>{act.short ?? act.label}</Button> : null;
}

/** On the row's own columns: the ways on under the name, the payment under price and date, Hoody AI under its bar. */
function More({ t, m, more, banned }: { t: T; m: Machine; more: MachineMore; banned: boolean }) {
  const w = useStrings(haveWords);
  const { usage } = more;
  const { serverId, up, next } = m;
  // What the row already has as its button is not offered a second time.
  const acts = more.acts.filter((a) => banned || !next || a.id !== next.k);
  const held = m.row.chip.k === 'subs.chipOnHold' || (m.row.kind === 'plan' && !!m.row.pay);
  // On hover: which plan, and what it costs for the server's own billing term.
  const label = (a: MachineAct) => {
    if (a.id !== 'upgrade' || up?.k !== 'to' || !up.name) return a.label;
    if (up.cents === null) return w('up.to', { server: more.name, plan: up.name });
    return w('up.toFor', { server: more.name, plan: up.name, price: forMonths(w, priceShort(up.cents), up.months) });
  };
  const lanes = usage?.ok ? usage.lanes.filter((l) => !l.off) : [];
  return (
    <>
      <div className={s.ways}>
        {serverId && <Link variant="nav" href={computersLinks.server(serverId)}>{t('more.open')}</Link>}
        <Link variant="nav" href={links.documents()}>{t('more.invoices')}</Link>
      </div>
      <div className={s.pay}>
        <h4>{t('more.pay')}</h4>
        {held && serverId ? <Link variant="plain" href={computersLinks.server(serverId)}>{more.state}</Link> : more.state}
        {/* Only where the row's short price leaves something out. */}
        {(m.row.kind === 'metal' || (m.row.kind === 'plan' && m.row.priceTag)) && more.price && <bdi>{more.price}</bdi>}
        {more.dates && <span>{more.dates}</span>}
        {more.renew}
        {more.hint && <span>{more.hint}</span>}
        {more.how && <span className={s.quiet}>{more.how}</span>}
        {more.step && <div className={s.step}>{more.step}</div>}
        {acts.length > 0 && (
          <div className={s.acts}>
            {acts.map((a) => (
              <Button key={a.id} size="sm" chip={false} nameTooltip aria-label={label(a)} isDisabled={a.isDisabled} disabledReason={a.disabledReason} onPress={a.onAction}>{a.short ?? a.label}</Button>
            ))}
          </div>
        )}
      </div>
      <div className={s.lanes}>
        <h4>{t('more.ai')}</h4>
        {lanes.length === 0 && <span className={s.quiet}>{t('aiu.unknown')}</span>}
        {lanes.map((l) => (
          <div key={l.lane} className={s.lane} title={say(t, laneWords(l))}>
            <span>{t(`aiu.lane.${l.lane}`)}</span>
            <Meter size="fill" value={l.pct ?? 0} label={t(`aiu.lane.${l.lane}`)} tone="neutral" />
            <bdi data-level={laneLevel(l.pct ?? 0)}>{l.pct === null ? '' : t('aiu.pct', { pct: l.pct })}</bdi>
          </div>
        ))}
      </div>
    </>
  );
}
