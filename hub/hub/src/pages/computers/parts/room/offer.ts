// What can really be bought when a computer's server runs out of room. A paid shared server moves up to a larger plan in place;
// a free one, one on the largest plan and a whole machine can't grow, and no computer moves to another server.
import { commerce, commerceRules, coreSource } from '@core';
import { links as billing } from '../../../billing/links';
import { useSubscriptions } from '../../data';
import { subOf } from '../../logic';
import type { Computer, Server } from '../../types';
import { useServerOf } from '../useServerOf';

export type Offer =
  | { readonly k: 'up'; readonly plan: string; readonly diskGb: number; readonly ramGb: number; /** What it costs a month from the next renewal, only where that is certain. */ readonly price: string | null; readonly href: string }
  | { readonly k: 'none'; readonly why: 'free' | 'top'; readonly href: string };

interface Plan { id: string; price_cents_per_month: number; sale?: unknown; text?: { title?: string }; resources?: { disk_limit_gb?: number; ram_gb?: number } }

const locale = () => ({ zht: 'zh-TW', br: 'pt-BR' })[commerceRules.lang()] ?? commerceRules.lang();
const source = coreSource('computers-room', {
  reads: {
    plans: {
      route: commerce.commerceRoutes.plansRoute,
      input: () => ({ query: { locale: locale() } }),
      select: (raw): Plan[] => {
        const plans = (raw as { data?: { plans?: unknown } } | null)?.data?.plans;
        if (!Array.isArray(plans)) throw new Error('BAD_LIST');
        return plans as Plan[];
      },
    },
  },
});

type Sub = NonNullable<ReturnType<typeof subOf>>;

/** `need`: what has to become larger; a plan that keeps it as it is does not help. Null: not known, or nothing can be bought now. */
export function offerOf(server: Pick<Server, 'kind' | 'free'>, sub: Sub | null, plans: readonly Plan[] | undefined, need: 'disk' | 'memory', from: string, now?: number): Offer | null {
  const another = billing.getServer('servers', { from });
  if (server.free) return { k: 'none', why: 'free', href: another };
  if (server.kind === 'metal') return { k: 'none', why: 'top', href: another };
  if (!sub || !plans || commerceRules.upgradeGate(sub, now) !== 'ok') return null;
  const own = sub.plan;
  const key = need === 'disk' ? 'disk_limit_gb' : 'ram_gb';
  const has = own?.resources?.[key];
  if (typeof has !== 'number') return null;
  const next = commerceRules.upgradeCandidates(sub as Parameters<typeof commerceRules.upgradeCandidates>[0], plans)
    .filter((p) => (p.resources?.[key] ?? 0) > has)
    .sort((a, b) => a.price_cents_per_month - b.price_cents_per_month)[0];
  if (!next) return { k: 'none', why: 'top', href: another };
  const plan = next.text?.title?.trim();
  if (!plan) return null;
  const terms = sub.terms;
  const paid = own?.price_cents_per_month;
  // A sale (on the own plan too: it can go on for the larger one), a longer term or one that is not known changes the figure:
  // the order window asks for it.
  const certain = terms?.termMonths === 1 && (terms.nextTermMonths ?? 1) === 1 && !next.sale && plans.some((p) => p.id === (sub as { plan_id?: unknown }).plan_id && !p.sale && p.price_cents_per_month === paid) && typeof paid === 'number' && paid < next.price_cents_per_month;
  return {
    k: 'up', plan, diskGb: next.resources?.disk_limit_gb ?? 0, ramGb: next.resources?.ram_gb ?? 0,
    price: certain ? commerceRules.centsText(next.price_cents_per_month).replace(/\.00$/, '') : null,
    // The window opens on this server and this plan alone (its `gpick` and `gonly`), or it would lead with a new server while a
    // plan is on sale.
    href: `${billing.getServer('servers', { sub: sub.id, from })}&gpick=${encodeURIComponent(`up.${sub.id}.${next.id}`)}&gonly=1`,
  };
}

/** Reads the plans on sale only while `on`: room is running out. */
export function useOffer(c: Computer, need: 'disk' | 'memory', from: string, on: boolean): Offer | null {
  const server = useServerOf(c);
  const subs = useSubscriptions().data?.items;
  const sub = server ? subOf(server, subs) : null;
  const plans = source.useQuery<Plan[]>('plans', undefined, { enabled: on && !!sub });
  return on && server ? offerOf(server, sub, plans.data, need, from) : null;
}
