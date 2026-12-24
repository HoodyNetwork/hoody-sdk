// When a server's room can grow: a free slice always (a paid plan
// exists for it), a paid shared slice only near or at its limit,
// a whole machine never (nothing bigger is sold for it). The kit UpgradeLink still decides who may see it.
import { UPGRADE_NEAR_PCT, upgradeProminence, type UpgradeAvailable, type UpgradeProminence } from '@kit';
import type { LaneReading } from '@core';
import { serverFull, serverKey, usageReadings, type UsageId } from '../logic';
import type { Computer, Server, Usage } from '../types';

export interface Upgrade {
  available: UpgradeAvailable;
  prominence: UpgradeProminence;
}

const NONE: Upgrade = { available: 'none', prominence: 'quiet' };
const finite = (p: number | null | undefined): p is number => typeof p === 'number' && Number.isFinite(p);

/** The room upgrade of a server: `full` as the page already reads it; `more` are other shares used (0-100) shown beside
 *  it (the server panel's CPU, memory and disk), so the piece turns near with whichever meter is highest. */
export function roomUpgrade(r: { free: boolean; kind?: Server['kind']; cap: Server['cap'] }, full: boolean, more: Array<number | null> = []): Upgrade {
  if (r.kind === 'metal') return NONE;
  const pcts = [r.cap && r.cap.max > 0 ? (r.cap.used / r.cap.max) * 100 : null, ...more].filter(finite);
  const prominence = upgradeProminence(pcts.length ? Math.max(...pcts) : null, full);
  return { available: r.free || prominence !== 'quiet' ? 'plan' : 'none', prominence };
}

/** A computer's CPU is read at one moment, and one short peak is no reason for a bigger plan: its CPU offers the upgrade
 *  only after this many reads in a row at or above the limit. One read below it, or without a figure, starts again. */
export const CPU_UPGRADE_READS = 3;
/** High reads closer together than this are one moment: only the first counts (Reload pressed a few times). */
export const CPU_READ_GAP_MS = 8000;
/** High reads further apart than this do not add up: an old peak and one of now are not a CPU that stayed high. Long
 *  enough for slow reads of a busy server. A count that already reached the limit stays until a lower read. */
export const CPU_READ_MAX_GAP_MS = 180_000;
/** How long the Overview waits before it reads a high CPU again by itself; longer than the gap, so that read counts. */
export const CPU_REREAD_MS = 10_000;

/** The high reads in a row (`n`) and when the last one was counted. */
export interface CpuHigh { n: number; at: number }

/** The count after a read at `now` that found `cpu`. `average` is the use since the computer started: when that is at the
 *  limit too, the CPU was busy all along and one read is enough. */
export function cpuHighReads(before: CpuHigh | undefined, cpu: number | null, average: number | null, now: number): CpuHigh {
  if (cpu === null || cpu < UPGRADE_NEAR_PCT) return { n: 0, at: now };
  if (average !== null && average >= UPGRADE_NEAR_PCT) return { n: CPU_UPGRADE_READS, at: now };
  if (before?.n && Math.abs(now - before.at) < CPU_READ_GAP_MS) return before;
  const stale = before !== undefined && before.n < CPU_UPGRADE_READS && Math.abs(now - before.at) > CPU_READ_MAX_GAP_MS;
  return { n: (stale ? 0 : before?.n ?? 0) + 1, at: now };
}

/** The readings of a usage sample as the upgrade rules take them: the shown ones, the CPU only once it stayed high. */
export function upgradeReadings(u: Usage): { id: UsageId; v: number | null }[] {
  return usageReadings(u).map((r) => ({ id: r.id, v: r.id === 'cpu' && (u.cpuHighReads ?? 0) < CPU_UPGRADE_READS ? null : r.v }));
}

/** The AI upgrade of a server card: only near or full (a lane at 75 % or more), never quiet. */
export function aiUpgrade(lanes: LaneReading[]): Upgrade {
  const pcts = lanes.filter((l) => !l.off).map((l) => l.pct).filter(finite);
  if (!pcts.length) return NONE;
  const top = Math.max(...pcts);
  const prominence = upgradeProminence(top, top >= 100);
  return prominence === 'quiet' ? NONE : { available: 'plan', prominence };
}

/** A computer's server in the servers list: by id, else by name (as the list's Plan filter joins them). */
export function serverOf(c: Computer, servers: readonly Server[] | undefined): Server | undefined {
  if (!servers) return undefined;
  const key = serverKey(c);
  if (!key || c.server_expired) return undefined;
  const live = servers.filter((s) => !['terminated', 'expired'].includes(s.status));
  if (c.server_id || c.server?.id) return live.find((x) => x.id === key);
  const matches = live.filter((x) => x.name === key);
  return matches.length === 1 ? matches[0] : undefined;
}

/** A computer's size upgrade is its server's: the server's room rule, turned near by the computer's own
 *  meters (`more`). An unknown server offers nothing. */
export function computerUpgrade(server: Server | undefined, more: Array<number | null> = []): Upgrade {
  return server ? roomUpgrade(server, serverFull(server), more) : NONE;
}

/** The near-only piece of a computer card: only near or full from the card's own meters, on a server
 *  that can grow; never quiet. */
export function cardUpgrade(server: Server | undefined, meters: Array<number | null>): Upgrade {
  if (!server || server.kind === 'metal') return NONE;
  const pcts = meters.filter(finite);
  if (!pcts.length) return NONE;
  const top = Math.max(...pcts);
  const prominence = upgradeProminence(top, top >= 100);
  return prominence === 'quiet' ? NONE : { available: 'plan', prominence };
}

/** The account's computer slots as the summary strip shows them: used and max summed over every server that
 *  reports its room, whole machines included. */
export function slotsOf(servers: readonly Server[] | undefined): { used: number; max: number } {
  return (servers ?? []).reduce((a, x) => (x.cap ? { used: a.used + x.cap.used, max: a.max + x.cap.max } : a), { used: 0, max: 0 });
}

/** The strip's room link, read from the same total the strip shows (so "Full" never sits beside room that is left). Offered
 *  only when a server that can grow is among them. Below 75 % it is quiet with a free slice among them and absent without
 *  one; near from 75 %, full when every slot is used. */
export function slotsUpgrade(servers: readonly Server[] | undefined): Upgrade {
  const rows = (servers ?? []).filter((x) => x.cap);
  const total = slotsOf(rows);
  if (total.max <= 0 || !rows.some((x) => x.kind !== 'metal')) return NONE;
  return roomUpgrade({ free: rows.some((x) => x.free), cap: total }, total.used >= total.max);
}

/** The create form's line under the server field: always quiet (a form, so it never competes with the primary),
 *  and only when a server that can grow is full or no room is left anywhere. */
export function createUpgrade(servers: readonly Server[] | undefined, roomLeft: number): Upgrade {
  const growable = (servers ?? []).filter((x) => (x.status === 'active' || !x.status) && x.kind !== 'metal');
  const show = growable.some((x) => serverFull(x)) || (servers !== undefined && roomLeft === 0 && growable.length > 0);
  return show ? { available: 'plan', prominence: 'quiet' } : NONE;
}
