// What must still be added to the wallet so that one payment surely goes through, when others fall due at the same moment.
// Nobody knows which is tried first, and one the wallet can't pay takes nothing. So the amount has to be enough after every
// group of the others the wallet could then pay: money that is added may let a dearer one go first.

export interface Payment {
  cents: number;
  /** A domain takes no referral credit. */
  domain?: boolean;
}

/** More different sums than this are not gone through: then all the others count, which is never too little. */
const SUMS_MAX = 5_000;

/** Every sum a group of these can come to, ascending, 0 for none of them; null: too many. */
function sumsOf(cents: readonly number[]): number[] | null {
  let all = new Set([0]);
  for (const c of cents) {
    if (c <= 0) continue;
    all = new Set([...all, ...[...all].map((x) => x + c)]);
    if (all.size > SUMS_MAX) return null;
  }
  return [...all].sort((a, b) => a - b);
}

/** The largest of `sums` (ascending, from 0) that is not over `most`. */
function upTo(sums: readonly number[], most: number): number {
  let low = 0, high = sums.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (sums[mid]! <= most) low = mid;
    else high = mid - 1;
  }
  return sums[low]!;
}

/** The cents still needed for `asked`: the least that is enough in whatever order it and `others` are paid. `own`: what the
 *  wallet holds before this moment, below zero when something earlier is not covered; `credit`: the referral credit then left,
 *  which servers take first. A domain the API reports as not covered belongs in `others` too: with the added money it may be paid first. */
export function stillNeeded(asked: Payment, others: readonly Payment[], own: number, credit = 0): number {
  const part = (domain: boolean): number[] => others.filter((x) => !!x.domain === domain).map((x) => x.cents);
  const total = (of: readonly number[]): number => of.reduce((n, x) => n + Math.max(0, x), 0);
  if (asked.cents <= 0) return 0;
  /** What the wallet has to hold so that `asked` is paid after servers and domains of these sums. */
  const enough = (servers: number, domains: number): number =>
    asked.cents + domains + (asked.domain ? Math.max(0, servers - credit) : servers - credit);
  const servers = sumsOf(part(false)), domains = sumsOf(part(true));
  if (!servers || !domains) return Math.max(0, enough(total(part(false)), total(part(true))) - own);
  // As long as some group the wallet can pay leaves too little, no amount below what that group asks for is enough either.
  for (let wallet = own; ;) {
    const has = Math.max(0, wallet);
    let need = wallet;
    for (const s of servers) {
      const left = has - Math.max(0, s - credit);
      if (left < 0) break;
      need = Math.max(need, enough(s, upTo(domains, left)));
    }
    if (need === wallet) return wallet - own;
    wallet = need;
  }
}
