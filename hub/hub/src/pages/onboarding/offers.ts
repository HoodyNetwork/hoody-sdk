// The two ways to a paid server a new account is shown (Offers.tsx): the cheapest shared plan and the cheapest whole
// machine, each only from its own live read. Pure: which one it is, what it costs and what must be said beside the
// price. No price is worked out here: the plan's figures are the catalogue's (logic.ts planOffers, shownTerm), the
// machine's the market's (billing's cheapestMonth, the rule behind the Plans page's "From").
import { cheapestMonth, splitTerm, type Listing } from '../billing/links';
import { rankOffers, shownTerm, type PlanOffer, type ShownTerm } from './logic';

/** What a read says about its offer: not answered yet, failed, answered with nothing on sale, or the offer. */
export type OfferRead<T> = { state: 'pending' | 'failed' | 'none' } | { state: 'offer'; offer: T };

export interface SharedOffer {
  plan: PlanOffer;
  /** The term the price is for: monthly, else the plan's own shortest. */
  term: ShownTerm;
}

export interface MetalOffer {
  machine: Listing;
  /** The rental for 30 days, without the setup fee. */
  monthCents: number;
  /** A one-time setup fee on the first payment, when there is one. */
  setupCents: number | null;
  /** A sale cuts the first payment and no code of the account lowers the next ones: renewals cost the list price. */
  sale: boolean;
  /** The price is this account's code's: its percent and the normal price. */
  code?: { percentOff: number; listCents: number };
}

interface Answer<T> { data: T | undefined; isError: boolean }

/** The cheapest plan a month. One sold monthly goes first: "a month" is then what is really paid. */
export function sharedOffer(read: Answer<readonly PlanOffer[]>): OfferRead<SharedOffer> {
  if (read.isError) return { state: 'failed' };
  if (!read.data) return { state: 'pending' };
  const monthly = read.data.filter((o) => o.monthlyCents !== null);
  const plan = rankOffers(monthly.length ? monthly : read.data, 1)[0];
  return plan ? { state: 'offer', offer: { plan, term: shownTerm(plan, 1) } } : { state: 'none' };
}

/** The cheapest machine to rent for 30 days. Only a whole market read names one: with a rail missing the cheapest could
 *  be on it. A virtual machine is no whole machine, and a machine with none left is not on sale. */
export function metalOffer(stock: Answer<readonly Listing[]>, offers: Answer<readonly Listing[]>): OfferRead<MetalOffer> {
  if (stock.isError || offers.isError) return { state: 'failed' };
  if (!stock.data || !offers.data) return { state: 'pending' };
  const best = cheapestMonth([...stock.data, ...offers.data].filter((l) => l.isVm !== true && l.stockLeft !== 0));
  if (!best) return { state: 'none' };
  const setup = splitTerm(best.term).setup;
  const { code, sale } = best.term;
  return { state: 'offer', offer: { machine: best.listing, monthCents: best.term.priceCents, setupCents: setup !== null && setup > 0 ? setup : null, sale: sale === true && !code, ...(code?.today ? { code: { percentOff: code.percentOff, listCents: code.listCents } } : {}) } };
}
