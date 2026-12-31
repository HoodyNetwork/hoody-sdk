// What the top bar, the bell and Home say of money and of the Hoody AI allowance: only when something is due or nearly used
// up, and whether the account pays for a server (shell/plansPaid.tsx). The shell loads this file by itself (shell/bar/money.tsx).
// Each of the lists is read once, never on a timer.
import { laneWords, readLanes } from '@core';
import { useNow, useStrings } from '@kit';
import { useBalance, usePaysForServer, useSubs, useUsage } from './data';
import { cents, centsFromUsd, day, displayHost, heldRows, utcMoment } from './logic';
import { links } from './links';
import { mattersOf, stopName, type Matter } from './stops.pure';
import strings from './strings.en.json';

/** From this much used on, the bar says what is left. */
const AI_SAYS_FROM = 80;

/** One thing to do about money. `renew`: a server stops because its auto-renew is off; `payment`: money is missing or owed. */
export interface BarDue { text: string; href: string; about: 'payment' | 'renew' }
export interface BarMoney {
  /** The first read of the plans or the wallet is still out: a number that counts what is due would still change. */
  reading: boolean;
  /** The plans and the wallet were both read, and the last read of each answered. Neither `reading` nor `known`: a read
   *  failed. Then nothing due means "not known", never "nothing is due"; what was known before still stands in `due`. */
  known: boolean;
  /** What comes first: an unpaid server, one that stops, or a renewal the wallet does not cover. `also`: the second matter,
   *  when there are two. */
  due?: BarDue & { also?: BarDue };
  /** The chat allowance of the server the chosen computer runs on. */
  ai?: { left: number; text: string };
  /** What the wallet holds, as an amount (the account menu's head); absent while it is not known. */
  wallet?: string;
  /** The account pays for a server of any kind, also one whose payment is due; absent while that is not known. */
  pays?: boolean;
}

export function useBarMoney(server: { name: string; host?: string } | undefined): BarMoney {
  const t = useStrings(strings);
  const balance = useBalance();
  const subs = useSubs();
  const usage = useUsage();
  const pays = usePaysForServer();
  const now = useNow(true, 60_000);
  // A refresh that failed keeps the answer before it: what was due stays said until a read says otherwise.
  const general = centsFromUsd(balance.data?.general);
  const wallet = general === null ? null : general + (centsFromUsd(balance.data?.referral) ?? 0);
  const stops = stopName(subs.data?.subs);
  /** Which server is on hold and when it is deleted, in the words of Billing's own band; of several their number and the first day. */
  const onHold = (count: number): string => {
    const rows = heldRows(subs.data?.subs ?? [], null, now).filter((r) => r.pay === 'pay');
    const date = utcMoment(rows.flatMap((r) => r.deleteAt ?? []).sort((a, b) => Date.parse(a) - Date.parse(b))[0]);
    if (!date) return t('subs.heldMany', { count });
    return rows.length === 1 ? t('subs.heldBandDate', { name: displayHost(rows[0]!, t), date }) : t('subs.heldManyDate', { count, date });
  };
  const say = (m: Matter): BarDue => {
    switch (m.kind) {
      case 'stops': return { about: 'renew', href: m.short ? links.funds(links.subscriptions) : links.subscriptions, text: stops ? t('balance.stopsNamed', { name: stops, date: day(m.date) ?? '' }) : t('balance.stops', { count: m.count, date: day(m.date) ?? '' }) };
      case 'held': return { about: 'payment', href: links.subscriptions, text: onHold(m.count) };
      case 'due': return { about: 'payment', href: links.subscriptions, text: t('balance.lowDue', { amount: cents(m.cents) }) };
      case 'renewal': return { about: 'payment', href: links.subscriptions, text: t('balance.lowRenewal', { amount: cents(m.cents), date: day(m.date) ?? '' }) };
    }
  };
  const [due, also] = mattersOf(subs.data?.subs, wallet, now).map(say);
  // A server is found by its exact name, else by the name people see, and only when that names one server.
  const list = usage.isError ? [] : (usage.data?.servers ?? []).filter((r) => r.status === 'ok');
  const exact = server?.host ? list.filter((r) => r.server?.name === server.host) : [];
  const found = exact.length ? exact : server ? list.filter((r) => r.server?.display_name === server.name) : [];
  const chat = found.length === 1 ? readLanes(found[0]!.lanes).find((l) => l.lane === 'chat') : undefined;
  const words = chat && !chat.off && chat.pct !== null && chat.pct >= AI_SAYS_FROM ? laneWords(chat) : undefined;
  return {
    known: [balance, subs].every((r) => r.data !== undefined && !r.isError),
    reading: [balance, subs].some((r) => r.data === undefined && !r.isError),
    ...(due ? { due: { ...due, ...(also ? { also } : {}) } } : {}),
    ...(wallet === null ? {} : { wallet: cents(wallet) }),
    ...(pays === null ? {} : { pays }),
    ...(words ? { ai: { left: 100 - chat!.pct!, text: t(words.k, words.v) } } : {}),
  };
}
