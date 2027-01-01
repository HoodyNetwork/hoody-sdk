// Only an invalidation signal crosses tabs. Every realm reads its own projection again.
import { useSyncExternalStore } from 'react';
import type { Query } from '@tanstack/query-core';
import { snapshot } from './ctx';
import { hostEnv } from './host-env';
import { awaitReads, invalidateAfterChange, queryClient, useCore } from './query';
import { sourceReads } from './source';

const channel = 'hub-server-updates';
// Each post uses a new channel object, so the browser can deliver it to this tab's own listener.
const sender = Math.random().toString(36).slice(2) + Date.now().toString(36);
const labelReads = [
  sourceReads('computers', ['computers', 'accountComputers', 'importComputers', 'projectComputerList', 'snapRows',
    'servers', 'subscriptions', 'placeFacts', 'serverFact', 'serverFacts']),
  sourceReads('billing', ['subs', 'kinds', 'extendRentals']),
  sourceReads('bots', 'computers'),
  sourceReads('realms', 'computers'),
  sourceReads('scripts', 'containers'),
];
// Match list and detail routes exactly. AI usage, runtime and command reads keep their own cadence.
const labelRoute = /^GET (realm|base) \/((computers|servers|rentals|subserver-subscriptions)(\/:id)?|projects\/:pid\/computers)$/;

// Allowance is rate limited. Remember which cached reads need new names until their next
// request starts. An answer already on its way when the name changed cannot clear this mark.
const allowance = sourceReads('ai', 'allowance');
const pending = new Set<Query>();
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function markAllowances(account: string) {
  const cache = queryClient.getQueryCache();
  for (const q of cache.findAll({ predicate: ({ queryKey: k }) => k[1] === account && allowance(k) })) {
    if (pending.has(q)) continue;
    pending.add(q);
    const off = cache.subscribe((e) => {
      if (e.query !== q || !(e.type === 'removed' || (e.type === 'updated' && e.action.type === 'fetch'))) return;
      off();
      pending.delete(q);
      for (const listener of listeners) listener();
    });
  }
  for (const listener of listeners) listener();
}
export function useAllowanceNamesStale() {
  const { account, realm, gen } = useCore();
  const read = () => [...pending].some(({ queryKey: k }) => k[1] === account && k[2] === realm && k[3] === gen);
  return useSyncExternalStore(subscribe, read, read);
}

export function refreshServerNames(account: string | null): Promise<void> {
  if (!account || snapshot().account !== account) return Promise.resolve();
  markAllowances(account);
  return invalidateAfterChange(({ queryKey: k }) => {
    if (k[0] !== 'hub' || k[1] !== account) return false;
    if (k[4] === 'src') return labelReads.some((matches) => matches(k));
    if (typeof k[4] !== 'string' || !labelRoute.test(k[4])) return false;
    // The runtime-only projection shares the computer detail route but never renders a label.
    const query = k[6];
    return !(query && typeof query === 'object' && 'runtime' in query);
  });
}

// The reads that say how a computer stands: the lists, one computer, and the pages' own copies of them.
const standingReads = [
  sourceReads('computers', ['computers', 'accountComputers', 'projectComputerList']),
  sourceReads('bots', 'computers'),
  sourceReads('realms', 'computers'),
  sourceReads('scripts', 'containers'),
];
const standingRoute = /^GET (realm|base) \/(computers(\/:id)?|projects\/:pid\/computers)$/;
const saysStanding = (k: readonly unknown[]): boolean => (k[4] === 'src' ? standingReads.some((matches) => matches(k)) : typeof k[4] === 'string' && standingRoute.test(k[4]));

/** What the lists and the reads of these computers bring is waited for while something is under way there (they start, stop, restart or
 *  are being made), also long after the press. `of`: account and computer, asked with each answer. */
export function awaitComputers(of: () => readonly (readonly [account: string | null, id: string])[]): () => void {
  return awaitReads((k) => {
    const now = of().filter(([account]) => account !== null && k[0] === 'hub' && k[1] === account);
    if (!now.length) return false;
    const said = JSON.stringify(k);
    return saysStanding(k) || now.some(([, id]) => said.includes(id));
  });
}

/** A computer's state changed by itself (it finished starting): the lists that answered before `since` are read again, once.
 *  Only those on screen send a request; a list that already answered after it is left alone. */
export function refreshComputerLists(account: string | null, since: number): Promise<void> {
  if (!account || snapshot().account !== account) return Promise.resolve();
  return invalidateAfterChange(({ queryKey: k, state }) => {
    if (k[0] !== 'hub' || k[1] !== account || state.dataUpdatedAt >= since) return false;
    return saysStanding(k);
  });
}

export function serverNameChanged(account: string | null) {
  if (!account || snapshot().account !== account) return;
  try {
    const bus = hostEnv().channel(channel);
    bus?.post({ type: 'server.updated', account, sender });
    bus?.close();
  } catch { /* Cross-tab messaging can be disabled. */ }
  void refreshServerNames(account);
}

// Reuse owner events already read by the Hub. Reopening an old activity page should not refetch every list.
const observed = new Set<string>();
export function observeServerUpdates(account: string | null, raw: unknown) {
  if (!account || snapshot().account !== account) return;
  const events = (raw as { data?: { events?: unknown } } | null)?.data?.events;
  if (!Array.isArray(events)) return;
  let changed = false;
  for (const event of events) {
    if (event?.event_type !== 'server.updated' || typeof event.id !== 'string' || !event.id) continue;
    const key = JSON.stringify([account, event.id]);
    if (observed.has(key)) continue;
    observed.add(key);
    if (observed.size > 256) observed.delete(observed.values().next().value!);
    changed = true;
  }
  if (changed) serverNameChanged(account);
}

export function watchServerNames(account: string | null) {
  if (!account) return;
  try {
    const bus = hostEnv().channel(channel);
    const off = bus?.onMessage((raw) => {
      const event = raw as { type?: unknown; account?: unknown; sender?: unknown } | null;
      if (event?.type === 'server.updated' && event.account === account && event.sender !== sender) void refreshServerNames(account);
    });
    return () => { off?.(); bus?.close(); };
  } catch { /* No cross-tab support on this host. */ }
}
