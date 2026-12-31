// How much a computer moves right now: over the network and on its disk, from the counters its terminal program gives.
//
// Contract, in plain words:
//   - The counters only grow. A speed is what came on top between two reads, by the time between them; the first read gives none.
//   - A counter that went back (the computer restarted) gives no speed for that step, never a wrong one.
//   - Network: the computer's own cards. A bridge or a container's card carries the same bytes once more, so it is not counted.
//   - Disk: the busiest device. A disk under another one (encryption, volumes) counts the same bytes again.
import { coreSource, defineRoute, subjectOf, targetOf, type Subject } from '@core';
import { useEffect, useState } from 'react';
import type { Computer } from '../../../types';

export const resourcesRoute = defineRoute({ method: 'GET', path: '/api/v1/system/resources', scope: 'kit', kit: 'terminal', index: 0, timeoutMs: 15000, maxBytes: 1 << 20 });
const EVERY_MS = 3000;

type Counters = Readonly<Record<string, readonly [number, number]>>;
export interface Counted { readonly net: Counters | null; readonly disk: Counters | null }
/** Bytes a second: in and out, or read and written. */
export type Speed = readonly [number, number];
export interface Traffic { readonly net: Speed | null; readonly disk: Speed | null }

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const listed = (v: unknown, name: string, a: string, b: string, unit: number): Counters | null => {
  if (!Array.isArray(v)) return null;
  const out: Record<string, readonly [number, number]> = {};
  for (const x of v as unknown[]) {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const id = r[name], one = count(r[a]), two = count(r[b]);
    if (typeof id === 'string' && one !== null && two !== null) out[id] = [one * unit, two * unit];
  }
  return Object.keys(out).length ? out : null;
};

export function countedOf(body: unknown): Counted {
  const r = (body && typeof body === 'object' ? body : {}) as { network?: unknown; disk?: unknown };
  const all = listed(r.network, 'name', 'rx_bytes', 'tx_bytes', 1);
  const cards = all && Object.fromEntries(Object.entries(all).filter(([name]) => /^(eth|en)/.test(name)));
  return { net: cards && Object.keys(cards).length ? cards : null, disk: listed(r.disk, 'device', 'read_sectors', 'write_sectors', 512) };
}

const steps = (was: Counters | null, now: Counters | null, seconds: number): Speed[] | null => {
  if (!was || !now) return null;
  const out: Speed[] = [];
  for (const [id, [a, b]] of Object.entries(now)) {
    const old = was[id];
    if (!old) continue;
    if (a < old[0] || b < old[1]) return null;
    out.push([(a - old[0]) / seconds, (b - old[1]) / seconds]);
  }
  return out.length ? out : null;
};

export function trafficOf(was: Counted, now: Counted, ms: number): Traffic {
  if (ms <= 0) return { net: null, disk: null };
  const net = steps(was.net, now.net, ms / 1000), disk = steps(was.disk, now.disk, ms / 1000);
  return {
    net: net && net.reduce<Speed>((sum, x) => [sum[0] + x[0], sum[1] + x[1]], [0, 0]),
    disk: disk && disk.reduce<Speed>((most, x) => (x[0] + x[1] > most[0] + most[1] ? x : most), [0, 0]),
  };
}

const source = coreSource('computers', {
  reads: {
    resources: {
      route: resourcesRoute,
      input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p) } : {}),
      select: (raw) => countedOf(raw),
    },
  },
});

/** Read every three seconds while it is shown. Null: not measured yet; undefined: this computer does not say it, or did not answer. */
export function useTraffic(c: Computer): { readonly net: Speed | null | undefined; readonly disk: Speed | null | undefined } {
  const subject = subjectOf(c);
  const on = !!subject.id && !!subject.project && !!subject.server;
  const q = source.useQuery<Counted, Subject>('resources', subject, { enabled: on, refetchInterval: EVERY_MS });
  const { data, dataUpdatedAt: at } = q;
  const [last, setLast] = useState<{ at: number; counted: Counted; traffic: Traffic } | null>(null);
  useEffect(() => {
    if (!data || !at) return;
    setLast((was) => (was?.at === at ? was : { at, counted: data, traffic: was ? trafficOf(was.counted, data, at - was.at) : { net: null, disk: null } }));
  }, [data, at]);
  const shown = (id: 'net' | 'disk') => (!on || q.isError || (data && !data[id]) ? undefined : last?.traffic[id] ?? null);
  return { net: shown('net'), disk: shown('disk') };
}
