// One server of a person in short (ServerFacts.tsx), in words: every figure and date comes with the row (inventory.ts).
import { useStrings } from '@kit';
import { cents, day, priceShort } from '../../logic';
import { useCannotBuy, useMayBuy } from '../MayBuy';
import type { ArtKind } from './MachineArt';
import type { ServerFact } from './ServerFacts';
import type { ServerRow } from '../../inventory';
import { aiGone, endsItself, namesThatFit, needsYou, setupFailed, startsAgain, stateUnknown, stopsSoon, uncovered, type Machine } from './room.pure';
import strings from './strings.en.json';

export type Words = ReturnType<typeof useStrings<typeof strings>>;

/** "$25 a month", "$250 a year": the price of one billing term. */
export const priceFor = (w: Words, amount: string, months: number): string =>
  months === 1 ? w('price.month', { amount }) : months === 12 ? w('price.year', { amount }) : w('price.months', { amount, count: months });

/** "Dec 30"; any other year than today's stays, else a rental until 2036 reads as one that ended this month. */
export const noYear = (date: string, now: number = Date.now()): string => date.replace(/(?:,| de)? (\d{4})$/, (all, year: string) => (Number(year) === new Date(now).getFullYear() ? '' : all));
const shortDay = (iso: string): string => noYear(day(iso) ?? '');
/** "Dec 30" of "Dec 30, 2026, 06:11 UTC", its year by the same rule. */
const noTime = (moment: string): string => noYear(moment.replace(/( \d{4}), .*$/, '$1'));

/** null: its kind could not be read, so no picture of one stands for it. */
export const artOf = ({ row }: Machine): ArtKind | null => (row.kind === 'metal' ? 'bare' : row.kind === 'free' ? 'free' : row.kind !== 'plan' ? null : /plus/i.test(row.title) ? 'plus' : 'pro');
export const planOf = (w: Words, { row }: Machine): string => (row.kind === 'plan' ? row.title : row.kind === 'free' ? w('plan.free') : row.kind === 'metal' ? w('plan.whole') : '');
/** A new server has no name of its own until it is set up. */
export const nameOf = (w: Words, { row }: Machine): string => (row.kind === 'plan' && row.unnamed && row.tone === 'busy' ? w('plan.new', { plan: row.title }) : row.host);

/** Why it needs the person, in one line; empty where there is nothing to say. */
function whyOf(w: Words, m: Machine, date: string | null, held: boolean): string {
  const { row, next } = m;
  if (setupFailed(m)) return w('failed');
  if (row.kind === 'plan' && stateUnknown(row)) return w('unknown');
  if (stopsSoon(m)) {
    if (m.reading) return '';
    if (!(next || m.unsure) || !date) return w('stop.renewing');
    const v = { date: noTime(date) }, deletes = row.dates?.k === 'subs.stopSoonDelete';
    return next?.k === 'funds' ? w(deletes ? 'stop.deletes.short' : 'stop.short', { ...v, amount: cents(next.short) }) : w(deletes ? 'stop.deletes' : 'stop', v);
  }
  if (row.kind === 'plan' && row.pay && row.deleteAt) return w('held.deleted', { date: shortDay(row.deleteAt) });
  if (row.kind === 'plan' && row.pay === 'retry') return w('held.retry');
  if (held) return w(row.kind === 'metal' ? 'held.extend' : row.kind === 'free' ? 'held' : 'held.plain');
  if (next?.k === 'accept' && next.unread) return date ? w('accept.unread.by', { date: noYear(date) }) : w('accept.unread');
  if (next?.k === 'accept') return date ? w('accept.by', { date: noYear(date) }) : w('accept');
  if (next?.k === 'extend' && row.kind === 'metal' && row.paused && date) return w('paused', { date: noYear(date) });
  if (next?.k === 'extend' && date) return row.dates?.k === 'servers.ended' ? w('ended.on', { date: noYear(date) }) : w('ends', { date: row.paidThrough ? shortDay(row.paidThrough) : date });
  if (next?.k === 'renew' && date) return w('ends.off', { date: noYear(date) });
  if (next?.k === 'funds') return date ? w('short.by', { amount: cents(next.short), date: noYear(date) }) : w('short', { amount: cents(next.short) });
  return '';
}

/** The months a plan's price is for: the renewal's own term, or one month while a payment is owed or nothing renews it. Its
 *  price in words names them (logic.ts rowPrice). */
export function monthsOf(row: ServerRow): number {
  if (row.kind !== 'plan' || !row.price) return 1;
  const count = row.price.v?.count;
  return row.price.k === 'term.short.year' ? 12 : row.price.k === 'term.short.months' && typeof count === 'number' ? count : 1;
}
/** A plan's price with the months it is for. Where its switch does not work (a change being finished, a hold that is paid),
 *  `priceCents` is one month's price, so the amount is the one its price in words has; without those words it is not known. */
export function planPrice(w: Words, row: ServerRow): string {
  if (row.kind !== 'plan' || row.priceCents === null || !row.price) return '';
  const said = !row.renewable && typeof row.price?.v?.price === 'string' ? row.price.v.price.replace(/\.00$/, '') : '';
  return priceFor(w, said || priceShort(row.priceCents), monthsOf(row));
}

/** The day of a server's next payment, or of its end: "Jan 19"; empty: not known. */
export function dayOf({ row }: Machine): string {
  const date = typeof row.dates?.v?.date === 'string' ? row.dates.v.date : row.paidThrough ? day(row.paidThrough) : null;
  return date ? noYear(date) : '';
}

/** `summed`: the list says once what the wallet lacks for all renewals, so the line itself keeps to its day. */
export function useFact(m: Machine, summed = false): ServerFact {
  const w = useStrings(strings);
  const noPay = useCannotBuy('pay'), noExtend = useCannotBuy('extend'), seesPrices = useMayBuy().prices;
  const { row, next, used, max } = m;
  // A change that is being finished, or a server that is being deleted, is on its way as well.
  const busy = row.tone === 'busy' || row.chip.k === 'subs.chipFinishing' || row.chip.k === 'subs.chipDeleting';
  const held = next?.k === 'pay' || row.chip.k === 'subs.chipOnHold';
  const stops = stopsSoon(m);
  const date = typeof row.dates?.v?.date === 'string' ? row.dates.v.date : row.paidThrough ? day(row.paidThrough) : null;
  // The price is the next payment's. For an extension by hand it is the most that is charged.
  const days = row.kind === 'metal' && typeof row.price?.v?.count === 'number' ? row.price.v.count : null;
  const amount = row.priceCents === null ? '' : priceShort(row.priceCents);
  const price = row.kind === 'free' || !amount ? '' : row.kind === 'plan' ? planPrice(w, row) : days ? w('price.days', { amount, count: days }) : amount;
  const once = summed && uncovered(m);
  const why = once ? '' : whyOf(w, m, date, held);
  const gone = aiGone(m) && !busy;
  const renews = row.kind === 'plan' ? row.renewOn && row.renewable : row.dates?.k === 'servers.renewsOn';
  // Being started again, stopped or deleted: the day it was paid until lies behind it and says nothing.
  const past = busy && row.chip.k !== 'subs.chipSettingUp' && row.chip.k !== 'subs.chipFinishing';
  const when = row.kind === 'free' ? w('on.free') : past || (stops && m.reading) ? '' : !date ? (price ? '' : w('unread.price')) : w(row.dates?.k === 'servers.ended' ? 'on.ended' : endsItself(row) ? 'on.end' : renews ? (once ? 'on.uncovered' : 'on.renews') : 'on.paid', { date: noYear(date) });
  // A limited access key that may not pay or extend reads who can.
  const cannot = next?.k === 'pay' || next?.k === 'renew' ? noPay : next?.k === 'extend' || next?.k === 'accept' ? noExtend : null;
  // A longer term the wallet does not cover on its last day is renewed for one month instead, where it covers that.
  const month = next?.k === 'funds' && monthsOf(row) > 1 ? ` ${w('short.month')}` : '';
  const kept = row.kind === 'plan' && row.holdDays === 1;
  const nextTip = cannot ? cannot
    : once ? w(m.far ? 'uncovered.far' : 'uncovered') + month
    : setupFailed(m) ? w('failed.tip')
    : next?.k === 'accept' ? w(!next.unread ? 'accept.tip' : seesPrices ? 'accept.unread.tip' : 'accept.unseen.tip')
    : next?.k === 'extend' && row.kind === 'metal' && row.paused ? w('paused.tip')
    : stops && date ? w(row.dates?.k === 'subs.stopSoonDelete' ? 'stop.deletes.more' : 'stop.more', { date }) + month
      : next?.k === 'funds' && date ? w('short.why', { date: noYear(date) }) + month
        // The price of the extension, then what comes without it.
        : next?.k === 'extend' ? [amount && days ? w(row.price?.k === 'servers.extension' ? 'price.upTo' : 'price.more', { amount, count: days }) + '.' : '', w(held ? 'held.extend.tip' : 'ends.tip')].filter(Boolean).join(' ')
          : (!why || next?.k === 'renew') && !busy && row.kind === 'plan' && !renews ? w(kept ? 'paid.tip.deletes' : 'paid.tip') : '';
  const named = namesThatFit(m.computers.map((c) => c.name));
  const names = named.join(', '), rest = m.computers.length - named.length;
  const upTo = typeof max === 'number' ? w('count.upTo', { count: max }) : '';
  // After a payment it starts again, an unpaid one is being stopped, a new one is set up.
  const doing = () => w(startsAgain(m) ? 'starting' : row.chip.k === 'subs.chipStopping' ? 'stopping' : row.chip.k === 'subs.chipSettingUp' ? 'setting' : row.chip.k === 'subs.chipDeleting' ? 'deleting' : 'changing');
  return {
    name: nameOf(w, m), plan: planOf(w, m), city: row.place?.split(',')[0]?.trim() ?? '', country: row.country,
    art: artOf(m), pale: busy, soon: busy,
    use: busy ? doing() : setupFailed(m) ? '' : used === undefined ? upTo : typeof max === 'number' ? w('says', { used, max, count: max }) : w('count', { count: used }),
    // Hoody AI used up stands in the place of the bar: the number over it says the same as the bar.
    useNote: busy ? upTo : gone ? w('ai.gone') : max === null ? w('noLimit') : '', noteTip: gone ? w('ai.tip') : '',
    full: !busy && !gone && used !== undefined && typeof max === 'number' && max > 0 ? used / max : null,
    useTip: busy ? '' : used === 0 ? w('names.none') : !names ? '' : rest > 0 ? w('names.more', { names, count: rest }) : w('names', { names }),
    price, next: why || when, nextTip,
    needs: needsYou(m) || (held && !busy),
  };
}
