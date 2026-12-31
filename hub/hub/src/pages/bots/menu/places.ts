// Only row identities live here. Names, states and permissions always come from the current lists.
import { capture, hostEnv, partitioned, useCore, type Partitioned } from '@core';
import { useMemo, useSyncExternalStore } from 'react';

const key = 'hub_bots_open_row';
type Identity = { key: string; uid: string };
interface Places { last?: Identity; pins: string[] }

function storage(): Partitioned | undefined {
  try {
    return partitioned(key, { scope: 'account+realm', purge: true });
  } catch {
    return undefined;
  }
}

function places(raw: unknown): Places {
  const value = raw as Partial<Places> | null;
  const last = value?.last;
  return {
    last: typeof last?.key === 'string' && typeof last.uid === 'string' ? last : undefined,
    pins: Array.isArray(value?.pins) ? value.pins.filter((v) => typeof v === 'string') : [],
  };
}

export function lastBot(realm: string) {
  return places(storage()?.get(realm)).last;
}

export function rememberBot(account: string, realm: string, bot: Identity) {
  const current = capture();
  if (account !== current.account || realm !== current.realm) return;
  storage()?.update((entry) => {
    const state = places(entry.s === 'ok' ? entry.v : null);
    if (state.last?.key === bot.key && state.last.uid === bot.uid) return null;
    return { set: { ...state, last: { key: bot.key, uid: bot.uid } } };
  }, { part: realm });
}

const listeners = new Set<() => void>();
let revision = 0;
function changed() {
  revision++;
  for (const listen of listeners) listen();
}
function subscribe(listen: () => void) {
  listeners.add(listen);
  const off = hostEnv().onExternalChange((area, name) => {
    if (area === 'local' && (name === null || name === key)) changed();
  });
  return () => { listeners.delete(listen); off(); };
}

/** The frame puts matching rows first. An absent row is never manufactured from a pin. */
export function useBotPins(): readonly string[] {
  const { account, realm } = useCore();
  const rev = useSyncExternalStore(subscribe, () => revision, () => 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- account and rev select the current stored value
  return useMemo(() => places(storage()?.get(realm)).pins, [account, realm, rev]);
}

export function pinBot(account: string | null, realm: string, botKey: string, pin: boolean): boolean {
  const current = capture();
  if (!account || account !== current.account || realm !== current.realm) return false;
  const result = storage()?.update((entry) => {
    const state = places(entry.s === 'ok' ? entry.v : null);
    const pins = state.pins.filter((id) => id !== botKey);
    if (pin) pins.unshift(botKey);
    return { set: { ...state, pins } };
  }, { part: realm });
  if (result !== 'ok') return false;
  changed();
  return true;
}
