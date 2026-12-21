import { serverDisplays, serverFragment, subscriptionPresentation, type ServerDisplay, type ServerPresentation } from '@core';
import { serverPresentation, pickRow, serverKey, subServerId, subView } from '../../logic';
import type { Computer, Server, Subscription } from '../../types';

export type Kind = 'free' | 'metal' | 'subserver' | 'other';

export interface Entry {
  key: string;
  name: string;
  shown?: ServerDisplay;
  place: string;
  cc?: string;
  kind: Kind;
  server?: Server;
  history: Server[];
  sub?: Subscription;
  machines?: Computer[];
  cap: Server['cap'];
  size: Pick<Server, 'cpu' | 'ram' | 'disk'>;
  attention: boolean;
}

const amount = (v: number | undefined) => v !== undefined && Number.isFinite(v) && v > 0 ? v : null;

export function planSize(sub?: Subscription) {
  const r = sub?.plan?.resources;
  return { cpu: amount(r?.cpu_cores), ram: amount(r?.ram_gb), disk: amount(r?.disk_limit_gb) };
}

/** The catalogue states a limit. It says nothing about current usage, including machines outside this realm. */
export function planLimit(entry: Entry) {
  const n = entry.sub?.plan?.resources?.max_computers;
  return entry.kind === 'subserver' && n && n > 0 && Number.isInteger(n) ? n : null;
}

function order(sub?: Subscription) {
  if (!sub) return 2;
  if (subView(sub).pay) return 0;
  return sub.state === 'held' || sub.state === 'past_due' ? 1 : 2;
}

/** Join on the server id only. The drawer still opens a particular rental. Never merge two subscriptions'
 *  payment actions or attach a closed subscription to a new server with a reused name. */
export function inventory(servers: readonly Server[], subscriptions: readonly Subscription[], computers: readonly Computer[] | undefined, placement: readonly Server[] | undefined): Entry[] {
  const machines = new Map<string, Computer[]>();
  for (const c of computers ?? []) {
    if (c.server_expired) continue;
    const id = serverKey(c);
    if (!id) continue;
    if (!machines.has(id)) machines.set(id, []);
    machines.get(id)!.push(c);
  }
  const rentals = new Map<string, Server[]>();
  const placed = new Map((placement ?? []).map((s) => [s.id, s]));
  for (const s of servers) {
    const key = s.id || s.rentalId || s.name;
    if (!rentals.has(key)) rentals.set(key, []);
    rentals.get(key)!.push(s);
  }
  const result: Entry[] = [];
  const presentations: ServerPresentation[] = [];
  const add = (server: Server | undefined, history: Server[], sub?: Subscription) => {
    const id = server?.id || (sub && subServerId(sub));
    const kind = server?.free ? 'free' : server?.kind ?? (sub ? 'subserver' : 'other');
    // A shared slice is sized by the plan version it pays for. A dedicated machine reports its own hardware.
    const historical = server && ['expired', 'terminated'].includes(server.status);
    const facts = id && !historical && !history.length ? placed.get(id) : undefined;
    const plan = subscriptionPresentation(sub);
    const limits = kind === 'subserver' ? planSize(sub) : undefined;
    const size = {
      cpu: limits?.cpu ?? server?.cpu ?? facts?.cpu ?? null,
      ram: limits?.ram ?? server?.ram ?? facts?.ram ?? null,
      disk: limits?.disk ?? server?.disk ?? facts?.disk ?? null,
    };
    const cap = server?.cap ?? facts?.cap ?? null;
    const city = serverFragment(server?.place || facts?.place || plan.city);
    presentations.push({ ...(server ? serverPresentation(server) : plan), ...size, city, plan: plan.plan,
      display: facts?.displayName || server?.displayName || plan.display });
    result.push({
      key: server ? server.rentalId ?? server.id : 'subscription-' + sub!.id,
      name: '',
      place: city,
      cc: server?.cc || sub?.region?.country,
      kind, server, history, sub, cap, size,
      machines: id && computers ? machines.get(id) ?? [] : undefined,
      attention: order(sub) < 2 || server?.status === 'hold',
    });
  };
  const plans = new Map<string, Subscription>();
  const unpaired: Subscription[] = [];
  for (const sub of [...subscriptions].sort((a, b) => order(a) - order(b))) {
    const id = subServerId(sub);
    if (id && rentals.get(id)?.some((r) => !['expired', 'terminated'].includes(r.status)) && !plans.has(id)) plans.set(id, sub);
    else unpaired.push(sub);
  }
  for (const entries of rentals.values()) {
    const current = pickRow(entries, () => true)!;
    add(current, entries.filter((r) => r !== current && r.rentalId && r.rentalId !== current.rentalId), plans.get(current.id));
  }
  for (const sub of unpaired) add(undefined, [], sub);
  serverDisplays(presentations).forEach((shown, i) => {
    const entry = result[i]!;
    entry.shown = shown;
    entry.name = shown.label;
  });
  const priority = (r: Entry) => r.attention ? Math.min(1, order(r.sub)) : r.server ? 2 : 3;
  return result.sort((a, b) => priority(a) - priority(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}
