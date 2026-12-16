import { formatMemory } from '@kit';
import { cardTerm, hostLabel, laneLevel, type PlanCard, type UsageRow } from '../logic';
import type { RawSub } from '../types';
import type { T } from './Bits';
import type { FreeServer } from '../data';

/** Keep purchase and upgrade decisions separate. Never infer load from a capacity limit.
 * A usage reading only recommends changing its own server, never buying another one. */
export function planFit(t: T, available: readonly PlanCard[], readings: readonly UsageRow[],
  target: RawSub | null, term: number | null, free: FreeServer | null | undefined,
  used: number | undefined, paid: readonly RawSub[] | undefined) {
  let busiest: { row: UsageRow; lane: UsageRow['lanes'][number]; pct: number; plan: PlanCard } | undefined;
  for (const row of readings) {
    if (!target || !row.ok || row.sub !== target.id) continue;
    const plan = available.find((c) => c.id === row.upPlan);
    if (!plan) continue;
    for (const lane of row.lanes) {
      if (lane.off || lane.pct === null || laneLevel(lane.pct) === 'low') continue;
      if (!busiest || lane.pct > busiest.pct) busiest = { row, lane, pct: lane.pct, plan };
    }
  }
  const monthly = (c: PlanCard) => (!target ? cardTerm(c, term)?.term.effectiveCentsPerMonth : null) ?? c.priceCents ?? Infinity;
  const entry = available.reduce<PlanCard | undefined>((best, c) => !best || monthly(c) < monthly(best) ? c : best, undefined);
  // Compare only complete, positive catalogue values. Cross products avoid rounding
  // a per-computer price. No derived price is passed to checkout or shown as a charge.
  if (!target && available.length > 1 && available.every((c) =>
    c.computers && c.computers > 0 && Number.isSafeInteger(monthly(c)) && monthly(c) > 0)) {
    const better = (a: PlanCard, b: PlanCard) =>
      BigInt(monthly(a)) * BigInt(b.computers!) < BigInt(monthly(b)) * BigInt(a.computers!);
    const best = available.reduce((a, b) => better(b, a) ? b : a);
    if (available.every((x) => x === best || better(best, x))) return { id: best.id, why: t('story.value') };
  }
  if (!entry || !Number.isFinite(monthly(entry))) return null;
  if (target) {
    const server = hostLabel(target);
    if (busiest) return { id: busiest.plan.id, why: t('fit.limit', { server, lane: t(`aiu.lane.${busiest.lane.lane}`), pct: busiest.pct }) };
    return { id: entry.id, why: t('fit.step', { server }) };
  }
  const why = free?.max && used === free.max ? t('fit.full')
    : paid?.length === 0 ? t('fit.start') : t('fit.rate');
  return { id: entry.id, why };
}

/** Compare the subscribed terms themselves, including a retired version. No price differences. */
export function gain(t: T, target: RawSub, next: PlanCard) {
  const before = target.plan?.resources?.max_computers;
  const ram = target.plan?.resources?.ram_gb;
  const after = next.rows.find((r) => r.id === 'ram')?.gb;
  if (before && Number.isSafeInteger(before) && before > 0 && next.computers && next.computers > before) {
    return t('fit.change', { server: hostLabel(target), before, after: next.computers });
  }
  return ram && Number.isSafeInteger(ram) && ram > 0 && after && after > ram
    ? t('fit.memory', { before: formatMemory(ram), after: formatMemory(after) }) : undefined;
}
