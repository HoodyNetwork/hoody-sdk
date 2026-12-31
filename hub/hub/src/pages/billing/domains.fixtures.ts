// Sample domains for the wallet's forecast: those of the page Domains' own sample that are renewed within 60 days, at its
// dates and prices (pages/domains/fixtures.ts: `domain(1)`, `domain(2)`, `domain(4)`), and one that expires.
import { answers, reply, type FixtureRule } from '@core';
import { domainsRoute } from './domains.data';

const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const own = (n: number, name: string, ends: number, cents: number | null, over: Record<string, unknown> = {}) => ({
  id: `d0${n.toString(16).padStart(22, '0')}`, name, status: 'active', expires_at: iso(ends),
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: iso(ends - 35), charge_cents: cents, years: 1, will_renew: true, wallet_coverage: 'covers_term', ...over },
});
const OFF = { auto_renew: false, renews_at: null, will_renew: false };

/** `one`: a single domain the wallet covers. `ends`: one more whose auto-renew is off. `sameDay`: two on one day, and one whose
 *  price is not known. `fails`: the list cannot be read. `soon`: the first is paid tomorrow. */
export function domainRules(o: { one?: boolean; ends?: boolean; sameDay?: boolean; fails?: boolean; soon?: boolean } = {}): FixtureRule[] {
  return [reply(domainsRoute, () => {
    if (o.fails) return answers.refused(500, 'INTERNAL_ERROR');
    const items = [
      own(1, 'ada.dev', o.soon ? 36 : 49, 1699),
      ...(o.one ? [] : [own(2, 'acme-staging.com', 58, 1899), own(4, 'granite-labs.net', 76, 1999)]),
      ...(o.ends ? [own(5, 'borealis.dev', 20, 1699, OFF)] : []),
      ...(o.sameDay ? [own(6, 'atlas-notes.org', 49, 1799), own(7, 'cedar-builds.xyz', 52, null)] : []),
    ];
    return answers.ok({ data: { items, next_cursor: null } });
  })];
}
