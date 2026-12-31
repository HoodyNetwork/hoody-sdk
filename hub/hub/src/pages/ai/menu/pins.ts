// The chats a person pinned, kept on this device per account. The menu's list and an open chat's menu share them: one store, one
// key. A pin is `<computer id>|<realm>/<session id>`, the same under "This computer" and "All computers".
import { useMemo, useSyncExternalStore } from 'react';
import { hostEnv, useCore } from '@core';

const KEY = 'hub.v3.ai.list';
const PINS_MAX = 40;
const NONE: readonly string[] = [];
const heard = new Set<() => void>();
const cache = new Map<string, readonly string[]>();

function kept(account: string): Record<string, unknown> {
  try {
    const x: unknown = JSON.parse(hostEnv().local?.getItem(`${KEY}.${account}`) ?? '{}');
    return typeof x === 'object' && x !== null ? x as Record<string, unknown> : {};
  } catch { return {}; }
}
function read(account: string): readonly string[] {
  const had = cache.get(account);
  if (had) return had;
  const { pins } = kept(account);
  const got = Array.isArray(pins) ? pins.filter((p): p is string => typeof p === 'string').slice(0, PINS_MAX) : NONE;
  cache.set(account, got);
  return got;
}
const listen = (fn: () => void) => { heard.add(fn); return () => { heard.delete(fn); }; };

export function useChatPins(): { pinned: (id: string) => boolean; togglePin: (id: string) => void } {
  const account = useCore().account ?? '';
  const pins = useSyncExternalStore(listen, () => read(account), () => NONE);
  return useMemo(() => ({
    pinned: (id: string) => pins.includes(id),
    togglePin: (id: string) => {
      const now = read(account);
      const next = now.includes(id) ? now.filter((p) => p !== id) : [id, ...now].slice(0, PINS_MAX);
      cache.set(account, next);
      // The rest of what is kept under this key stays as it is.
      try { hostEnv().local?.setItem(`${KEY}.${account}`, JSON.stringify({ ...kept(account), pins: next })); } catch { /* not remembered */ }
      for (const fn of heard) fn();
    },
  }), [account, pins]);
}
