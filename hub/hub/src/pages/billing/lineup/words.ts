// An offer's figures in words, the same on the cards, in the list and in the question to the agent.
import { byLocale, formatMemory, formatNumber, formatStorage, type Translate } from '@kit';
import { listingRules } from '@core';
import { factsOf, money, saleEnds, termRates, withoutCode, type Delivery, type Term, type TermCode } from '../servers/logic';
import { localCountryName } from '../servers/parts/words';
import { BARE_AI, drivesOf, machineCount, type Offer, type Spot } from './offers.pure';
import type strings from './strings.en.json';

export type W = Translate<typeof strings>;

/** "Singapore" once, else "Falkenstein, Germany". */
export function spotName(p: Spot): string {
  const country = p.country ? localCountryName(p.country) : '';
  return !p.city || p.city === country || p.city.includes(country) ? p.city || country : country ? `${p.city}, ${country}` : p.city;
}

const and = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
/** "The servers are in: Germany (Falkenstein, Nuremberg) and Singapore."; the countries alone where that is more than a hover takes. */
export function placesLine(w: W, places: readonly Spot[]): string {
  const codes = [...new Set(places.map((x) => x.country).filter(Boolean))];
  const named = codes.map((code) => {
    const country = localCountryName(code);
    const cities = [...new Set(places.filter((x) => x.country === code && x.city && x.city !== country).map((x) => x.city))];
    return cities.length ? `${country} (${cities.join(', ')})` : country;
  });
  const said = w('places.in', { list: and().format(named) });
  return said.length > 200 ? countriesLine(w, codes) : said;
}
/** The countries in one sentence; their number where the names would be more than a hover takes (200 characters). */
export function countriesLine(w: W, codes: readonly string[]): string {
  const said = w('places.in', { list: and().format(codes.map(localCountryName)) });
  return said.length > 200 ? w('places.many', { count: codes.length }) : said;
}

/** In stock and for sale: only such a machine is delivered at once. A pre-order never is, whatever hours it lists. */
export const isInstant = (o: Offer): boolean => o.onSale && !!o.listing && listingRules.isInstant(o.listing);
export function readyWords(w: W, o: Offer): string {
  const d: Delivery = o.ready;
  if (!o.listing) return w('ready.plan');
  if (isInstant(o)) return w('ready.now');
  return d.k === 'now' ? w('ready.hours', { count: 1 }) : d.k === 'unknown' ? w('ready.unknown') : w(`ready.${d.k}`, { count: d.n });
}
export const diskLine = (o: Offer): string => (o.listing ? listingRules.disksLine(factsOf(o.listing)) : o.diskGb ? formatStorage(o.diskGb) : '');

/** The drives in one short line: "2 × 1 TB NVMe", "1 NVMe drive", "2 NVMe + 2 HDD". */
export function drivesLine(w: W, o: Offer): string {
  const groups = o.listing?.disks ?? [];
  if (drivesOf(o) === null || groups.some((d) => !d.type)) return diskLine(o);
  if (groups.length > 1) return groups.map((d) => `${d.count} ${d.type}`).join(' + ');
  return groups[0]?.count === 1 ? w('drive', { type: groups[0].type ?? '' }) : diskLine(o);
}

/** "5% off with your code"; the percent alone where this session may not see the code. */
export const codeLine = (w: W, code: Pick<TermCode, 'percentOff' | 'name'>): string => w(code.name === null ? 'sale.off' : 'sale.code', { pct: formatNumber(code.percentOff) });

/** The renewal with the code, where the listing's own offer makes today cheaper still: "$95 for 30 more days". */
const renewLine = (w: W, code: TermCode, days: number | null): string => w('open.more', { count: days ?? 0, amount: money(code.renewCents) });

/** The code beside a term's price in words alone, for the terminal: "5% off with your code · Usually $100", or what the next
 *  term costs with it. */
export function codeSaid(w: W, usually: string, term: Term): string {
  if (!term.code) return '';
  const was = withoutCode(term);
  return was !== null ? `${codeLine(w, term.code)} · ${usually} ${money(was)}` : `${renewLine(w, term.code, term.days)} · ${codeLine(w, term.code)}`;
}

/** What is paid today and what follows, in one line. */
export function payLine(w: W, o: Offer): string {
  if (o.firstCents === null) return '';
  const first = money(o.firstCents);
  if (o.kind !== 'whole') return o.months === 12 ? w('pay.year', { first }) : o.months && o.months > 1 ? w('pay.months', { first, count: o.months }) : w('pay.plan', { first });
  // The code lowers the renewal here, not today's price: its words follow this line. Today's is said only where the month beside it is not the same.
  if (o.code && !o.code.today) {
    const renew = renewLine(w, o.code, o.firstDays);
    return o.setupCents ? setupLine(w, o) : o.firstCents === o.monthCents ? renew : `${w(o.firstDays === 30 ? 'pay.today' : 'pay.term', { first, count: o.firstDays ?? 0 })} · ${renew}`;
  }
  if (saleEnds(o.listing?.terms ?? [])) return o.firstDays === 30 ? w('pay.sale', { first }) : w('pay.saleTerm', { first, count: o.firstDays ?? 0 });
  if (o.setupCents && o.monthCents !== null && o.firstDays === 30) return w('pay.setup', { first, setup: money(o.setupCents), renew: money(o.monthCents) });
  return o.firstDays === 30 ? w('pay.same', { first }) : w('pay.term', { first, count: o.firstDays ?? 0 });
}

/** What is paid today with a setup in it, for how many days where that is not the month beside it, and that a sale ends. */
export function setupLine(w: W, o: Offer): string {
  const sale = saleEnds(o.listing?.terms ?? []), v = { first: money(o.firstCents ?? 0), setup: money(o.setupCents ?? 0) };
  if (o.code && !o.code.today) return `${w(o.firstDays === 30 ? 'pay.setupToday' : 'pay.setupTerm', { ...v, count: o.firstDays ?? 0 })} · ${renewLine(w, o.code, o.firstDays)}`;
  if (o.firstDays === 30 || !o.firstDays) return w(sale ? 'pay.saleSetup' : 'pay.setupToday', v);
  return w(sale ? 'pay.saleSetupTerm' : 'pay.setupTerm', { ...v, count: o.firstDays });
}

/** "No yearly price":the price beside it is another term's than the switch asks for. */
export const notForLine = (w: W, o: Offer): string => (o.notFor === null ? '' : o.notFor === 12 ? w('notFor.year') : w('notFor', { count: o.notFor }));

/** What the term shown saves: a plan in dollars against paying by the month, a machine in percent against its shortest term. */
export function termSaving(w: W, o: Offer): string | null {
  if (o.listing) {
    const pct = o.firstDays === null || o.firstDays === 30 ? null : termRates(o.listing.terms).get(o.firstDays)?.savePercent;
    return pct ? w('open.less', { pct }) : null;
  }
  const saved = o.plan?.terms.find((x) => x.termMonths === o.months)?.savingsCents ?? 0;
  return saved > 0 ? w('pay.saved', { amount: money(saved) }) : null;
}

/** Where the cheapest machine is not rented for the switch's term: how many are, and what that saves at most. */
export function longerLine(w: W, sale: readonly Offer[]): string {
  const own = sale.filter((o) => o.listing && o.notFor === null && o.firstDays !== null);
  const days = own[0]?.firstDays;
  if (!days) return '';
  const pct = Math.max(0, ...own.map((o) => termRates(o.listing!.terms).get(days)?.savePercent ?? 0));
  return w(pct ? 'longer.less' : 'longer', { count: machineCount(own), all: machineCount(sale), pct, days });
}

/** The longest saving by the offer's own prices, where there is no switch that shows it. */
export function saving(w: W, o: Offer): string | null {
  if (o.listing) {
    const best = [...termRates(o.listing.terms).values()].filter((r) => r.savePercent !== null).sort((a, b) => (b.savePercent ?? 0) - (a.savePercent ?? 0))[0];
    return best ? w('save', { pct: best.savePercent ?? 0, count: best.days }) : null;
  }
  const month = o.plan?.priceCents ?? 0;
  const best = [...(o.plan?.terms ?? [])].sort((a, b) => a.effectiveCentsPerMonth - b.effectiveCentsPerMonth)[0];
  // In whole cents: (1 - 900 / 1000) * 100 is 9.99… and would read 9% beside the switch's 10%.
  const pct = best && month ? Math.floor(((month - best.effectiveCentsPerMonth) * 100) / month) : 0;
  return best && pct >= 1 ? w('save.months', { pct, count: best.termMonths }) : null;
}

/** The ready question for the side chat: every offer with its figures and what one has. The person reads it and sends it. */
export function question(w: W, offers: readonly Offer[], have: readonly string[]): string {
  const line = (o: Offer): string => [
    o.name,
    o.monthCents === null ? '' : `${money(o.monthCents)} ${w('month')}`,
    o.firstCents !== null && (o.firstCents !== o.monthCents || o.code?.today === false) ? payLine(w, o) : '',
    o.code ? codeLine(w, o.code) : '',
    o.cores ? (o.kind === 'shared' ? w('vcpu', { n: o.cores }) : w('cores', { count: o.cores })) : '',
    o.ramGb ? w('ram', { size: formatMemory(o.ramGb) }) : '',
    `${diskLine(o)}${o.listing && listingRules.diskLayout(factsOf(o.listing)) ? ' (RAID 0)' : ''}`,
    o.computers ? w('computers', { count: o.computers }) : '',
    w('ai.times', { n: o.plan?.mult ?? (o.kind === 'whole' ? BARE_AI : 1) }),
    o.places.map(spotName).join(' / '),
    readyWords(w, o),
  ].filter(Boolean).join(', ');
  const list = (kind: Offer['kind']) => offers.filter((o) => o.onSale && o.kind === kind).sort((a, b) => (a.monthCents ?? 0) - (b.monthCents ?? 0)).map((o) => `- ${line(o)}`);
  return [
    w('ask.first'), '', w('ask.have'), ...(have.length ? have.map((h) => `- ${h}`) : [`- ${w('ask.none')}`]),
    '', w('ask.shared'), ...list('shared'), '', w('ask.whole'), ...list('whole'), '', w('ask.last'),
  ].join('\n');
}
