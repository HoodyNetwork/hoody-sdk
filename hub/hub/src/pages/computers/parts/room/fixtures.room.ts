// Samples of the room left: borealis on Bright Lynx (Plus, paid) with its disk fine, low, full or not to be read, on a free server
// and on the largest plan. The states stand in ../../fixtures.ts and are laid over its `world`.
import { answers, commerce, computerStatsRoute, keepRoom, noteMemory, reply, subsListRoute, type FixtureRule } from '@core';
import type { Subscription } from '../../types';
import { resourcesRoute } from '../inside/overview/traffic';

const GB = 1024 ** 3;
const DAY = 86_400_000;

const plan = (id: string, title: string, cents: number, o: { cpu: number; ram: number; disk: number; places: number; tier: string; sort: number }) => ({
  id, family_id: id, price_cents_per_month: cents, hold_days: 7, ai_tier: o.tier, sort_order: o.sort, max_proxy_aliases: o.places * 4, max_bot_urls: o.places * 2,
  resources: { cpu_cores: o.cpu, ram_gb: o.ram, disk_limit_gb: o.disk, max_computers: o.places, snapshots_per_computer: 25 * o.sort, ai_multiplier: o.sort * 2 },
  text: { title, type_label: 'Shared server', description: '' },
});
const PLUS = plan('plan-plus-v2', 'Plus', 1000, { cpu: 3, ram: 6, disk: 75, places: 12, tier: 'plus', sort: 1 });
const PRO = plan('plan-pro-v2', 'Pro', 2500, { cpu: 6, ram: 16, disk: 200, places: 30, tier: 'pro', sort: 2 });

const on = (p: typeof PLUS) => ({ plan_id: p.id, plan: { ...p, title: p.text.title } });

export function roomRules(o: { computer: string; server: string; subs: () => Subscription[]; /** null: the read fails. */ usedGb: number | null; plan?: 'plus' | 'pro'; totalGb?: number; noMemory?: boolean; /** The other computers on the server. */ beside?: readonly string[] }): FixtureRule[] {
  const own = o.plan === 'pro' ? PRO : PLUS;
  const total = (o.totalGb ?? own.resources.disk_limit_gb) * GB, beside = o.beside ?? [];
  // The neighbours hold next to nothing, so the figure is the same with and without the Hub's own list of computers.
  const disk = { total, usage: Math.round((o.usedGb ?? 0) * GB) };
  return [
    reply(computerStatsRoute, o.usedGb === null ? answers.refused(502, 'COMPUTER_HOST_COMMAND_FAILED') : () => {
      keepRoom(beside.map((id) => ({ id, disk: { root: { total, usage: GB / 100 } } })));
      return answers.ok({
        data: {
          id: o.computer, processes: 64, started_at: new Date(Date.now() - 3 * DAY).toISOString(), started_at_exact: true, hoody_programs: null,
          cpu: { usage_percent: 6, current_usage_percent: 9 }, memory: { usage: 2.1 * GB, total: own.resources.ram_gb * GB }, disk: { root: disk },
        },
      });
    }, { when: (r) => r.path.includes(o.computer) }),
    // Almost no memory for the last 40 minutes: the earlier readings are put before this one.
    ...(o.noMemory ? [reply(resourcesRoute, () => {
      const total = own.resources.ram_gb * GB, used = 0.95 * total, now = Date.now();
      for (const ago of [40, 20]) noteMemory(o.computer, { at: now - ago * 60_000, used, total });
      return answers.ok({ network: [], disk: [], memory: { total_kb: total / 1024, available_kb: Math.round((total - used) / 1024) } });
    })] : []),
    reply(commerce.commerceRoutes.plansRoute, answers.ok({ data: { plans: [PLUS, PRO] } })),
    reply(subsListRoute, () => {
      const rows = o.subs().map((x) => (x.server_id === o.server ? { ...x, ...on(own), state: 'active', billing_term_months: 1, next_billing_term_months: null, active_operation_id: null, hold_stop_at: null, delete_at: null, auto_renew: true, paid_through: new Date(Date.now() + 18 * DAY).toISOString() } : x));
      return answers.ok({ data: rows, total: rows.length, limit: 50, offset: 0 });
    }),
  ];
}
