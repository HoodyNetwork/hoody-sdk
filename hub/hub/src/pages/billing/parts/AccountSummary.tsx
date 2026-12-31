// The sheet at the top: one sentence (what is due when, and whether the wallet suffices), then the next 60 days as a list
// with what is left after each payment: servers, and the domains the same wallet renews. The terminal keeps its short list (AccountSummary.term.tsx).
import { Button, ErrorState, Icon, Link, PixelSign, Skeleton, useGo } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { Area } from '@kit/look';
import { formatShortDate } from '@kit/format';
import { type ReactNode, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useBalance } from '../data';
import { type Beside, NOTHING_BESIDE } from '../domains.pure';
import type { PlanRow, ServerRow } from '../inventory';
import { links } from '../links';
import { cents, displayHost, refusedHere, spendOf, utcMoment } from '../logic';
import { type HeldOne, HeldPay } from './Bands';
import type { T } from './Bits';
import { DAYS, type Due, type Entry, entries, statement, type Statement } from './Statement.pure';
import s from './Statement.module.css';

const SHOWN = 8;
/** How many payments a phone lists before the rest is asked for. */
const FIRST = 2;

export interface AccountSummaryProps {
  t: T;
  now: number;
  upcoming: readonly ServerRow[];
  /** The domains the wallet renews, and the credit that pays for servers only. */
  beside?: Beside;
  held?: HeldOne | null;
  /** A server's auto-renew switch, for the one that stops soon because it is off. */
  turnOn?: ((row: PlanRow) => { isDisabled: boolean; disabledReason?: string | undefined; onAction: () => void }) | undefined;
  /** The servers are still being read. */
  loading?: boolean;
  /** A list of servers could not be read, or not completely. */
  unread?: boolean;
  banned?: boolean;
  /** What the wallet pays for, its credits and this visit's receipts. */
  wallet?: ReactNode;
}

export function AccountSummary({ t, now, upcoming, beside = NOTHING_BESIDE, held, turnOn, loading, unread, banned, wallet }: AccountSummaryProps) {
  const balance = useBalance();
  const go = useGo();
  const spend = spendOf(balance.isError ? null : balance.data).spendableCents;
  const st = useMemo(() => statement(upcoming, spend, now, unread, beside), [upcoming, spend, now, unread, beside]);
  const failed = balance.isError || (!balance.isPending && spend === null);
  const plans = upcoming.filter((r) => r.kind === 'plan');
  const name = (r: Due['row']) => (r.kind === 'plan' ? (r.unnamed && r.title ? t(r.chip.k === 'subs.chipSettingUp' ? 'st.newServer' : 'st.unnamed', { plan: r.title }) : displayHost(r, t, plans)) : r.host || t('servers.unnamed'));
  // What is on hold, and what happens to it: said once, beside the button that pays it.
  const row = held && upcoming.find((r) => r.id === held.row.id);
  const waits = row?.kind === 'plan' && row.pay === 'pay' ? { name: name(row), date: row.deleteAt ? short(Date.parse(row.deleteAt), true) : null } : null;
  // Not renewed, and stopping soon: said first, unless another server already waits on hold.
  const stops = waits || many0(upcoming) ? [] : st.dues.filter((d) => d.kind === 'stops');
  const stop = stops.length === 1 && stops[0]!.row.kind === 'plan' ? stops[0]!.row : null;
  const turn = stop && !banned && stop.priceCents !== null && spend !== null && stop.short === 0 ? turnOn?.(stop) : undefined;
  const gone = stop?.deleteAt ? short(Date.parse(stop.deleteAt), true) : null;
  // Several wait: the first of their dates is the one that counts.
  const many = waits || banned ? [] : upcoming.flatMap((r) => (r.kind === 'plan' && r.pay === 'pay' && r.deleteAt ? [Date.parse(r.deleteAt)] : []));
  return (
    <Area title={t('st.title')} className={s.sheet}>
      <div className={s.flow}>
      <div className={s.top} data-card-title="">
        <div className={s.words}>
          {failed ? (
            <ErrorState size="sm" className={s.unread} title={t('balanceErr')} error={balance.error} {...(refusedHere(balance.error) ? {} : { onRetry: () => void balance.refetch(), retrying: balance.isFetching })} />
          ) : balance.isPending || loading || spend === null ? (
            <div className={s.wait}><Skeleton variant="text" rows={3} /></div>
          ) : (
            <Sentence t={t} st={st} spend={spend} name={name} stops={stops} />
          )}
          <div className={s.facts}>
            {waits && <span className={s.hold}><Lamp state="needs" size={12} />{waits.date ? t(st.dues.find((d) => (d.cents ?? 0) > 0)?.row.id === row?.id ? 'st.waitsBy' : 'st.waitsByFor', { name: waits.name, date: waits.date }) : t('st.waits', { name: waits.name })}</span>}
            {gone && <span className={s.hold}><Lamp state="needs" size={12} />{t('st.waitsBy', { date: gone })}</span>}
            {many.length > 0 && <span className={s.hold}><Lamp state="needs" size={12} />{t('st.waitsFirst', { date: short(Math.min(...many), true) })}</span>}
            {wallet && <div className={s.wallet}>{wallet}</div>}
          </div>
        </div>
        <div className={s.acts}>
          {held && <HeldPay t={t} held={held} />}
          {turn && stop && <Button variant="primary" literal aria-label={t('own.turnOnFor', { server: name(stop) })} isDisabled={turn.isDisabled} disabledReason={turn.disabledReason} onPress={turn.onAction}>{t('own.turnOn')}</Button>}
          <Button variant={!held && !turn && (st.missing > 0 || !!stop?.short) ? 'primary' : 'secondary'} icon="plus" aria-label={t('addFunds.name')} isDisabled={banned} disabledReason={t('mkt.suspended')} onPress={() => go(links.funds(links.view('wallet')))}>
            {t('addFunds')}
          </Button>
        </div>
      </div>
      {st.dues.length > 0 && <Line t={t} st={st} spend={spend} name={name} />}
      </div>
    </Area>
  );
}

type Name = (r: Due['row']) => string;
/** A domain of the account falls due or expires in the time shown: then the sentences speak of everything, not of servers. */
const ofDomain = (d: Due) => d.row.kind === 'domain';
const many0 = (rows: readonly ServerRow[]) => rows.some((r) => r.kind === 'plan' && r.pay === 'pay');
const short = (at: number, utc = false) => formatShortDate(at, { utc });
const dayOf = (d: Due) => short(d.at, d.kind === 'pay');

function Sentence({ t, st, spend, name, stops }: { t: T; st: Statement; spend: number; name: Name; stops: readonly Due[] }) {
  const next = st.dues.find((d) => (d.cents ?? 0) > 0);
  const have = cents(spend);
  const until = short(st.until);
  const end = st.dues.find((d) => d.kind === 'ends');
  // Everything that falls due on that same day counts together: one of three covered is not "covered".
  const same = next ? st.dues.filter((d) => (d.cents ?? 0) > 0 && dayOf(d) === dayOf(next)) : [];
  const last = same.at(-1);
  const total = same.reduce((sum, d) => sum + (d.cents ?? 0), 0);
  const said = next && { name: name(next.row), amount: cents(total), date: dayOf(next), have, count: same.length };
  const dated = next?.kind !== 'pay' || (next.row.kind === 'plan' && !!next.row.deleteAt);
  const short1 = !!st.short && same.includes(st.short);
  const mixed = same.some((d) => d.kind === 'pay');
  const wide = st.dues.some(ofDomain);
  if (stops.length > 0) {
    const { row } = stops[0]!;
    const amount = row.priceCents === null ? null : cents(row.priceCents);
    const lacks = stops.length === 1 && row.kind === 'plan' && row.short > 0;
    return (
      <p className={s.sentence}>
        {/* A span, not a bdi: a sentence that starts with a Latin name still runs in the page's own direction. */}
        {/* One server is chosen here, not by the plural: Japanese, Korean, Chinese and Indonesian have one form for every count. */}
        <span>{stops.length === 1 ? t('st.stopsNamed', { name: name(row), date: dayOf(stops[0]!) }) : t('st.stops', { count: stops.length, date: dayOf(stops[0]!) })}</span>{' '}
        <span className={s.then} data-short={lacks ? '' : undefined}>{stops.length > 1 || amount === null ? <>{t(stops.length > 1 ? 'st.stopsKeep' : 'st.stopsKeepIt')} {t('st.have', { have })}</> : lacks ? t('st.stopsShort', { have, amount }) : t('st.stopsCovered', { have, amount })}</span>
      </p>
    );
  }
  // What is covered is said first; only a payment the wallet cannot make leads with what it needs.
  const first = !said
    ? end ? t(ofDomain(end) ? 'st.onlyExpires' : 'st.onlyEnds', { name: name(end.row), date: dayOf(end) }) : t(st.unsure ? 'st.unread' : 'st.nothing', { days: DAYS })
    : same.length > 1 && same.some(ofDomain)
      ? t(short1 ? 'st.manyDue' : 'st.manyDueCovered', said)
    : same.length > 1
      ? t(mixed ? (short1 ? 'st.manyPay' : 'st.manyPayCovered') : short1 ? 'st.manyRenew' : 'st.manyRenewCovered', said)
    : next.kind === 'renew'
      ? t(short1 ? 'st.renews' : 'st.renewsCovered', said)
      : t(short1 ? (dated ? 'st.payBy' : 'st.pay') : dated ? 'st.payByCovered' : 'st.payCovered', said);
  const then = !said
    ? t('st.have', { have })
    : short1
      ? t('st.notEnough', { have })
      : next.kind === 'pay'
        ? t(st.short ? 'st.payLasts' : 'st.payLeaves', { left: cents(last?.after ?? 0), date: st.short ? dayOf(st.short) : until })
        : st.short
          ? t('st.lasts', { date: dayOf(st.short) })
          : t(st.unsure ? (wide ? 'st.coversKnownWide' : 'st.coversKnown') : wide ? 'st.coversWide' : 'st.coversAll', { date: until });
  return (
      <p className={s.sentence}>
        <span>{first}</span> <span className={s.then} data-short={short1 ? '' : undefined}>{then}</span>
      </p>
  );
}

/** The width of a box, 0 until it is drawn. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, width] as const;
}

/** The payments of the time shown, each with what is left after it (the owner took the drawn curve out, 2026-12-31). */
function Line({ t, st, spend, name }: { t: T; st: Statement; spend: number | null; name: Name }) {
  const [box, width] = useWidth();
  const list = width > 0 && width < 600;
  const [whole, setWhole] = useState(false);
  const all = entries(st, dayOf).sort((a, b) => a.at - b.at);
  // The first payment that falls short is always in sight, on a phone as well.
  const few = Math.min(SHOWN, Math.max(FIRST, all.findIndex((e) => !!st.short && e.dues.includes(st.short)) + 1));
  const cut = list && !whole && Math.min(all.length, SHOWN) > few;
  const shown = all.slice(0, cut ? few : SHOWN);
  const rest = all.slice(SHOWN).reduce((n, e) => n + e.dues.length, 0);
  // Several servers on one day are one entry; pressing it shows each with its price.
  const [open, setOpen] = useState<string | null>(null);
  const opened = shown.find((e) => e.key === open && e.dues.length > 1);
  const part = useId();
  // The exact moment of a deletion, or the day a rental's new time starts where the wallet pays it a day before.
  const hover = (d: Due) => d.follows ? t(d.kind === 'ends' ? 'st.followsEnds' : 'st.follows', { date: dayOf(d) }) : d.kind === 'pay' && d.row.kind === 'plan' && d.row.deleteAt ? utcMoment(d.row.deleteAt, true) ?? undefined
    : d.renews !== null && short(d.renews) !== dayOf(d) ? t('st.paysRenews', { paid: dayOf(d), date: short(d.renews) }) : undefined;
  const what = (d: Pick<Due, 'kind' | 'cents'>, domain: boolean) => d.kind === 'ends' ? t(domain ? 'st.expires' : 'st.ends') : d.kind === 'stops' ? t('st.stop') : d.cents === null ? t('st.noPrice') : `\u2212${cents(d.cents)}`;
  const isDomain = (e: Entry) => ofDomain(e.dues[0]!);
  const lack = (left: number) => t('st.short', { amount: cents(-left) });
  return (
    <div className={s.line} ref={box}>
      {spend !== null && st.missing > 0 && (
        <div className={s.need}>{t(st.dues.some(ofDomain) ? 'st.needsWide' : 'st.needs', { amount: cents(st.missing), date: short(st.until) })}</div>
      )}
      <ol className={s.list} data-phone={list ? '' : undefined} aria-label={t('st.next', { days: DAYS })}>
        {shown.map((e, i) => (
          <li key={e.key} title={e.dues.length > 1 ? undefined : hover(e.dues[0]!)}>
            <time dateTime={new Date(e.at).toISOString()}>{dayOf(e.dues[0]!)}</time>
            {e.dues.length > 1 ? (
              <button type="button" className={s.who} aria-expanded={opened === e} aria-controls={opened === e ? part : undefined} onClick={() => setOpen(opened === e ? null : e.key)}>
                {isDomain(e) && <Globe />}<span>{t(isDomain(e) ? 'st.domains' : 'subs.count', { count: e.dues.length })}</span><Icon name={opened === e ? 'chevron-up' : 'chevron-down'} size="sm" />
              </button>
            ) : <span className={s.who}><Named d={e.dues[0]!} name={name} /></span>}
            <span className={s.amount} data-price={e.cents !== null ? '' : undefined}><bdi>{what(e, isDomain(e))}</bdi></span>
            <span className={s.state} data-short={e.bad ? '' : undefined}>
              {st.short && e.dues.includes(st.short) &&<Lamp state="needs" size={12} />}
              {/* An earlier debit listed later would make the balance appear to rise. */}
              {e.after !== null && (e.cents ?? 0) > 0 && !(i > 0 && e.dues[0]!.tried) && (e.after < 0 ? lack(e.after) : t('st.left', { amount: cents(e.after) }))}
            </span>
            {opened === e && <Single id={part} e={e} name={name} what={what} hover={hover} />}
          </li>
        ))}
      </ol>
      {rest > 0 && !cut && <span className={s.more}>{t('st.more', { count: rest })}</span>}
      {cut && <div><Button size="sm" variant="secondary" chip={false} onPress={() => setWhole(true)}>{t('st.all', { count: Math.min(all.length, SHOWN) })}</Button></div>}
    </div>
  );
}

const Globe = () => <span className={s.globe}><PixelSign name="web" size={14} /></span>;
/** A server by its name; a domain with the globe, as a way to its own page. */
function Named({ d, name }: { d: Due; name: Name }) {
  return ofDomain(d) ? <><Globe /><Link href={links.domain(name(d.row))}><bdi title={name(d.row)}>{name(d.row)}</bdi></Link></> : <bdi>{name(d.row)}</bdi>;
}

/** The servers or domains of one entry, each with its name and price. */
function Single({ id, e, name, what, hover }: { id: string; e: Entry; name: Name; what: (d: Due, domain: boolean) => string; hover: (d: Due) => string | undefined }) {
  return (
    <div id={id} className={s.single}>
      <ul>
        {e.dues.map((d) => <li key={d.key} title={hover(d)}><span><Named d={d} name={name} /></span><bdi>{what(d, ofDomain(d))}</bdi></li>)}
      </ul>
    </div>
  );
}
