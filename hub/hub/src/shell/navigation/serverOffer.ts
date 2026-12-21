// The billing:free top-bar part already reads both account-wide lists. Watch the
// answers it holds, including its purchase/focus cutoff, without mounting a second reader.
import { useSyncExternalStore } from 'react';
import { defineQuery, fixtureModeActive, queryClient, serversRoute, subsListRoute, useCan, useCore } from '@core';


function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// Ownership follows Billing's Free badge. A held or provisioning plan can still
// belong to the account even when it cannot take a new computer.
export function noPaidServer(servers: unknown, subscriptions: unknown): boolean {
  if (!record(servers) || !Array.isArray(servers.data) || !record(subscriptions) || !Array.isArray(subscriptions.data)) return false;
  if (subscriptions.total !== subscriptions.data.length || (subscriptions.offset != null && subscriptions.offset !== 0)) return false;
  if (servers.total != null && servers.total !== servers.data.length) return false;
  return servers.data.some(s => record(s) && s.is_free_tier === true && s.status === 'active') && servers.data.every((s) => record(s) && (s.is_free_tier === true || s.status === 'expired' || s.status === 'terminated'))
    && subscriptions.data.every((s) => record(s) && (s.state === 'terminated' || s.state === 'host_wiped'));
}

const FRESH_MS = 150_000; // Billing refreshes these two reads every two minutes.
function billingList(key: readonly unknown[]): boolean {
  return key[4] === 'src' && key[5] === 'billing' && (key[6] === 'freeServers' || key[6] === 'freeSubs');
}

function subscribe(notify: () => void) {
  const off = queryClient.getQueryCache().subscribe(({ type, query }) => {
    if ((type === 'updated' || type === 'removed' || type === 'observerAdded' || type === 'observerRemoved') && billingList(query.queryKey)) notify();
  });
  const timer = setInterval(notify, 30_000);
  return () => { off(); clearInterval(timer); };
}

function cachedOffer({ account, realm, gen }: ReturnType<typeof useCore>): boolean {
  const lists = queryClient.getQueryCache().findAll({ queryKey: ['hub', account, realm, gen, 'src', 'billing'], type: 'active', predicate: (q) => billingList(q.queryKey) });
  if (lists.length !== 2) return false;
  const servers = lists.find((q) => q.queryKey[6] === 'freeServers');
  const subs = lists.find((q) => q.queryKey[6] === 'freeSubs');
  if (!servers || !subs) return false;
  const a = servers.queryKey[7];
  const b = subs.queryKey[7];
  if (!record(a) || !record(b) || typeof a.g !== 'number' || a.g !== b.g) return false;
  if (lists.some(({ state }) => state.status !== 'success' || state.isInvalidated || Date.now() - state.dataUpdatedAt > FRESH_MS)) return false;
  return noPaidServer(servers.state.data, subs.state.data);
}

// The lab answers the two core route objects, not the base-scope routes owned
// by the badge. Use those fixture answers only under the fixture transport.
const useFixtureOffer = __HUB_FIXTURES__ ? (() => {
  const servers = defineQuery(serversRoute);
  const subs = defineQuery(subsListRoute, { input: () => ({ query: { limit: 200, offset: 0 } }) });
  return function usePreview(enabled: boolean) {
    const a = servers.use(undefined, { enabled });
    const b = subs.use(undefined, { enabled });
    return enabled && a.isSuccess && b.isSuccess && noPaidServer(a.data, b.data);
  };
})() : () => false;

/** Selects the upgrade offer available to the current account. */
export function useUpgradeOffer(enabled: boolean): boolean {
  const core = useCore();
  const account = useCan('account') && enabled && core.account !== null && !core.loggingOut;
  const preview = fixtureModeActive();
  const demo = useFixtureOffer(account && preview);
  const offer = useSyncExternalStore(subscribe, () => account && !preview && cachedOffer(core), () => false);
  return preview ? demo : offer;
}
