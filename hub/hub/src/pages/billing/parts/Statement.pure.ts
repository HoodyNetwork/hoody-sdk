// What the wallet has to pay in the next 60 days, in order, and what is left after each payment. Every date and amount is
// the row's own (inventory.ts). What is monthly from its next payment on, and a rental renewed by itself, come round again
// inside the time shown, so each is counted every time it falls due, also after a payment that is still to be made; a longer
// term is counted once. A domain is renewed once in that time. The sum may never be too small: a person adds what it says.
import { type Beside, type DomainRow, NOTHING_BESIDE } from '../domains.pure';
import type { ServerRow } from '../inventory';
import { stillNeeded } from './missing.pure';

export const DAYS = 60;
const DAY = 86_400_000;

export interface Due {
  key: string;
  /** Epoch ms. */
  at: number;
  /** pay: on hold and waiting for its payment. renew: paid from the wallet by itself. ends: nothing is charged.
   *  stops: its renewal was not paid and auto-renew is off, so its computers stop then. */
  kind: 'pay' | 'renew' | 'ends' | 'stops';
  row: ServerRow | DomainRow;
  /** What it costs; null: it ends, or its price is not known. */
  cents: number | null;
  /** What the wallet holds after it, below zero when it does not suffice; null while the wallet is not known. */
  after: number | null;
  /** The wallet's own money and the referral credit just before it; not there while the wallet is not known. */
  before?: { own: number; credit: number };
  /** The wallet does not cover it. */
  bad: boolean;
  /** A rental's payment: when its paid time ends and the new one starts, a day after `at`; null: the same moment. */
  renews: number | null;
  /** The wallet is being asked for it already, again and again until `at`: it takes what is there before anything later. */
  tried?: true;
  /** Falls due only once the payment before it is made, a month after that: counted from today, the earliest day. */
  follows?: true;
}

export interface Statement {
  until: number;
  dues: Due[];
  /** The first payment the wallet does not cover. */
  short: Due | null;
  /** How much is missing for everything in the time shown. */
  missing: number;
  /** A payment falls due whose amount is not known, or a server's payments could not be read: nothing is promised about
   *  the whole time. */
  unsure: boolean;
}

const months = (from: number, n: number): number => {
  const d = new Date(from), day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
};

/** The states of a paid plan that runs again by itself or with "Start it again". */
const RETURNS: ReadonlySet<string> = new Set(['subs.chipResumeFailed', 'subs.chipResuming', 'subs.chipFinishing']);

type Asked = Omit<Due, 'after' | 'renews' | 'bad'> & { renews?: number };

function domainDues(row: DomainRow, now: number, until: number): Asked[] {
  const at = Date.parse((row.renewOn ? row.renewsAt : row.expiresAt) ?? '');
  // One the wallet could not pay is tried again every day, so a day that has passed is today; one past its end is over.
  if (Number.isNaN(at) || at > until || (!row.renewOn && at <= now)) return [];
  return [{ key: row.id, at: Math.max(at, now), kind: row.renewOn ? 'renew' : 'ends', row, cents: row.renewOn ? row.priceCents : null }];
}
/** It is renewed, but the API does not say when (its owner is being changed), and that may be in the time shown. */
const undated = (row: DomainRow, until: number): boolean => row.renewOn && !row.renewsAt && (!row.expiresAt || Date.parse(row.expiresAt) - row.leadDays * DAY <= until);

function duesOf(row: ServerRow, now: number, until: number): Asked[] {
  const paid = row.paidThrough ? Date.parse(row.paidThrough) : NaN;
  if (row.kind === 'plan') {
    if (row.pay === 'pay') {
      const at = Math.max(row.deleteAt ? Date.parse(row.deleteAt) : now, now);
      if (at > until) return [];
      // The API starts the new month on the day of the payment, and what is paid here is one month.
      const out: Asked[] = [{ key: row.id, at, kind: 'pay', row, cents: row.priceCents }];
      // Without auto-renew it ends after that month.
      for (let i = 1; i < (row.renewOn ? 3 : 2); i++) {
        const next = months(now, i);
        if (next > until) break;
        out.push({ key: `${row.id}-${i}`, at: Math.max(next, at), kind: row.renewOn ? 'renew' : 'ends', row, cents: row.renewOn ? row.priceCents : null, follows: true });
      }
      return out;
    }
    // Paid, and about to run again: it renews like any other, though its switch does not work until it runs.
    const back = !row.renewable && row.renewOn && RETURNS.has(row.chip.k);
    if (!(row.renewable || back) || Number.isNaN(paid) || paid > until || (paid <= now && !row.stopSoon)) return [];
    if (!row.renewOn && row.stopAt) return [{ key: row.id, at: Math.max(Date.parse(row.stopAt), now), kind: 'stops', row, cents: null }];
    if (!row.renewOn) return [{ key: row.id, at: Math.max(paid, now), kind: 'ends', row, cents: null }];
    // Monthly from this renewal on: it is already, or it changes to monthly, or its longer term is no longer sold.
    const again = row.priceTag === 'monthlyNext' || (row.nextTermMonths ?? row.termMonths ?? 1) === 1;
    // The price of a longer term is read only with its switch.
    const price = back && !again ? null : row.priceCents;
    const out: Asked[] = [];
    for (let i = 0; i < 3; i++) {
      const at = i ? months(paid, i) : Math.max(paid, now);
      if (at > until || (i && !again)) break;
      out.push({ key: `${row.id}-${i}`, at, kind: 'renew', row, cents: price });
    }
    return out;
  }
  if (row.kind !== 'metal' || row.chip.k === 'subs.chipOnHold' || Number.isNaN(paid) || paid <= now) return [];
  const next = row.renew?.on && !row.renew.needsConfirm && row.renew.nextAt ? Date.parse(row.renew.nextAt) : NaN;
  if (Number.isNaN(next)) return paid > until ? [] : [{ key: row.id, at: paid, kind: 'ends', row, cents: null }];
  const step = (row.renew?.termDays ?? 0) * DAY;
  const out: Asked[] = [];
  // The day the money leaves, as the row says it (inventory.ts): a day before the paid time ends. When the wallet did not
  // suffice then, it is asked again until that end, which is the day named from there on. The end is said beside it.
  const lead = Math.max(0, paid - next);
  for (let end = paid, i = 0; i <= DAYS; end += step, i++) {
    const tried = i === 0 && next <= now;
    const at = tried ? end : end - lead;
    if (at > until) break;
    out.push({ key: `${row.id}-${i}`, at, kind: 'renew', row, cents: row.priceCents, ...(at < end ? { renews: end } : {}), ...(tried ? { tried } : {}) });
    if (step <= 0) break;
  }
  return out;
}

/** From when on it takes money from the wallet: the order of the payments, while `at` is the day that is named. */
const taken = (d: Pick<Due, 'at' | 'tried'>, now: number): number => (d.tried ? now : d.at);

/** What is due "now" by the API's clock can stand a little after this browser's. */
const SOON = 15 * 60_000;
/** Until when a payment named for `at` can still be asked for: a plan that was not paid is tried until it stops. */
const lastTry = (row: Due['row'], at: number): number => Math.max(at, (row.kind === 'plan' && row.stopSoon && row.stopAt && Date.parse(row.stopAt)) || 0) + SOON;

/** `unread`: a list of servers or of domains could not be read, or not completely. */
export function statement(rows: readonly ServerRow[], spendable: number | null, now: number, unread = false, beside: Beside = NOTHING_BESIDE): Statement {
  const until = now + DAYS * DAY;
  // A server takes the referral credit first; a domain takes none of it, unless the API says that it is paid all the same.
  const { domains } = beside;
  const allowed = spendable !== null && domains.some((d) => d.covered && (d.priceCents ?? 0) > spendable - beside.creditCents);
  let credit = spendable === null || allowed ? 0 : beside.creditCents;
  let own = spendable === null ? null : spendable - credit;
  const asked = [...rows.flatMap((r) => duesOf(r, now, until)), ...domains.flatMap((d) => domainDues(d, now, until))];
  const dues = asked.sort((a, b) => taken(a, now) - taken(b, now)).map((d): Due => {
    if (own === null) return { ...d, renews: d.renews ?? null, after: null, bad: false };
    const before = { own, credit };
    const cost = d.cents ?? 0, gift = d.row.kind === 'domain' ? 0 : Math.min(credit, cost);
    credit -= gift;
    own -= cost - gift;
    // What the API says the wallet does not pay now, it does not pay later either.
    const bad = cost > gift && (own < 0 || (d.row.kind === 'domain' && d.row.covered === false));
    return { ...d, renews: d.renews ?? null, after: own < 0 ? own : own + credit, bad, before };
  });
  const left = own as number | null;
  return {
    until, dues,
    short: dues.find((d) => d.bad) ?? null,
    missing: left !== null && left < 0 ? -left : 0,
    unsure: unread || domains.some((d) => undated(d, until)) || rows.some((r) => r.kind === 'unpriced' || (r.kind === 'plan' && r.renewOn && RETURNS.has(r.chip.k) && (!r.paidThrough || Date.parse(r.paidThrough) <= now))) || dues.some((d) => (d.kind === 'pay' || d.kind === 'renew') && d.cents === null),
  };
}

/** What stands under the line as one: a payment, or all of one day that are of the same kind. */
export interface Entry {
  key: string;
  at: number;
  kind: Due['kind'];
  /** In the order they fall due; more than one: it can be opened. */
  dues: Due[];
  cents: number | null;
  /** What the wallet holds after the last of them. */
  after: number | null;
  /** The wallet does not cover them. */
  bad: boolean;
}

/** Payments of the same `day` and kind are one entry. Those the wallet covers and those it does not never share one, and
 *  the first it does not cover, like one whose price is not known, always stands alone. */
export function entries(st: Statement, day: (d: Due) => string): Entry[] {
  const out = new Map<string, Entry>();
  for (const d of st.dues) {
    const { bad } = d;
    const alone = d === st.short || (d.kind !== 'ends' && d.cents === null);
    // Domains and servers are never counted together.
    const key = alone ? d.key : `${d.row.kind === 'domain'} ${d.kind} ${day(d)} ${bad}`;
    const e = out.get(key);
    if (!e) out.set(key, { key, at: d.at, kind: d.kind, dues: [d], cents: d.cents, after: d.after, bad });
    else {
      e.dues.push(d);
      e.after = d.after;
      if (d.cents !== null) e.cents = (e.cents ?? 0) + d.cents;
    }
  }
  return [...out.values()];
}

/** What each server's next renewal still needs, after everything that leaves the wallet before it: "add $16.50 before this
 *  renewal" must be enough on that day, not only when it were the only server. By row; without the wallet nothing is said. */
export function missingOf(rows: readonly ServerRow[], spendable: number | null, now: number, beside: Beside = NOTHING_BESIDE): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  if (spendable === null) return out;
  const { dues, until } = statement(rows, spendable, now, false, beside);
  for (const d of dues) {
    if (d.kind !== 'renew' || d.follows || d.after === null || out.has(d.row.id)) continue;
    // Of several that fall due while this one is being asked for, any may be paid first. Its own next payment comes after it.
    const same = dues.filter((x) => taken(x, now) >= taken(d, now) && taken(x, now) <= lastTry(d.row, d.at) && (x === d || x.row.id !== d.row.id));
    const pays = (x: Due) => ({ cents: x.cents ?? 0, domain: x.row.kind === 'domain' });
    // A domain the wallet does not pay today counts as well: with the money that is added it may be paid, and first.
    const others = same.filter((x) => x !== d && x.cents !== null);
    const { own, credit } = same[0]!.before!;
    out.set(d.row.id, stillNeeded(pays(d), others.map(pays), own, credit));
  }
  // Not renewing yet: what it would need if auto-renew were on.
  for (const r of rows) {
    if (r.kind !== 'plan' || !r.renewable || r.renewOn || r.priceCents === null || !r.paidThrough) continue;
    const at = Math.max(Date.parse(r.paidThrough), now);
    if (at <= until) out.set(r.id, Math.max(0, r.priceCents - (dues.findLast((d) => taken(d, now) <= lastTry(r, at))?.after ?? spendable)));
  }
  return out;
}
