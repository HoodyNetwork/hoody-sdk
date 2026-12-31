// The account's domains as the wallet's forecast needs them (GET /domains): when each is renewed from the wallet and for how
// much, or when it expires. Every date and amount is the API's own.

export interface DomainRow {
  kind: 'domain';
  id: string;
  host: string;
  /** The API renews it by itself; else it only has an end. */
  renewOn: boolean;
  /** The day the wallet is charged; null: not said (its owner is being changed). */
  renewsAt: string | null;
  /** What the whole renewal costs; null: not said. */
  priceCents: number | null;
  expiresAt: string | null;
  /** How many days before the end the wallet is charged. */
  leadDays: number;
  /** Whether the wallet pays that price now, as the API says; null: not said. */
  covered: boolean | null;
}

export interface DomainsRead {
  rows: readonly DomainRow[];
  /** The account has more than one answer holds. */
  more: boolean;
}

/** What else the wallet pays besides servers, and how much of it only servers can use. */
export interface Beside {
  domains: readonly DomainRow[];
  /** Referral credit: it is part of the wallet, but pays for a domain only when the account allows it. */
  creditCents: number;
}
export const NOTHING_BESIDE: Beside = { domains: [], creditCents: 0 };

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null);
const time = (x: unknown): string | null => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? x : null);
const count = (x: unknown): number | null => (typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : null);

/** null: not a list of domains, so the read failed. A domain that is not the account's any more, not registered yet, past
 *  its end, or whose renewal is already paid and under way, asks nothing of the wallet. */
export function parseDomains(raw: unknown): DomainsRead | null {
  const answer = obj(raw);
  if (!answer || !Array.isArray(answer.items)) return null;
  const rows: DomainRow[] = [];
  for (const item of answer.items) {
    const d = obj(item);
    if (!d || typeof d.id !== 'string' || typeof d.name !== 'string' || typeof d.status !== 'string') return null;
    const r = obj(d.renewal);
    if (d.status !== 'active' || !r || r.renewing === true) continue;
    rows.push({
      kind: 'domain', id: `domain-${d.id}`, host: d.name, renewOn: r.will_renew === true, renewsAt: time(r.renews_at),
      priceCents: count(r.charge_cents), expiresAt: time(d.expires_at), leadDays: count(r.renew_lead_days) ?? 35,
      covered: r.wallet_coverage === 'covers_term' ? true : r.wallet_coverage === 'covers_nothing' ? false : null,
    });
  }
  return { rows, more: typeof answer.next_cursor === 'string' };
}
