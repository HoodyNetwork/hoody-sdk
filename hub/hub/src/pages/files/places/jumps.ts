// The folders a person opened last, on every computer, and the ones they pinned: kept on this browser for the signed-in viewer (cleared
// at sign-out). Paths and computer ids only. And which of two folders is the active one, for the page's title and its list of places.
import { localSetting, useLocalSetting, type LocalSetting } from '@core';
import { useSyncExternalStore } from 'react';
import { blockedPath, cleanPath, type PaneKey } from '../logic';

const KEY = 'hub.v3.pane.files.jumps.{uid}';
export const RECENT_MAX = 10;
const PINS_MAX = 30;

export interface Jump { readonly id: string; readonly path: string }
export interface Jumps { readonly pinned: readonly Jump[]; readonly recent: readonly Jump[] }

let setting: LocalSetting | null | undefined;
function jumpsSetting(): LocalSetting | null {
  if (setting === undefined) {
    try {
      setting = localSetting(KEY, { account: true });
    } catch {
      setting = null;
    }
  }
  return setting;
}
const NONE: LocalSetting = Object.freeze({ key: KEY, get: () => null, set: () => false, subscribe: () => () => undefined });

const listOf = (v: unknown, max: number): Jump[] => (Array.isArray(v) ? v : []).flatMap((x: unknown) => {
  const [id, raw] = Array.isArray(x) ? (x as unknown[]) : [];
  const path = typeof raw === 'string' && raw ? cleanPath(raw) : null;
  return typeof id === 'string' && id && id.length <= 64 && path !== null && !blockedPath(path) ? [{ id, path }] : [];
}).slice(0, max);

/** What a stored value holds; anything not written here reads as nothing kept. */
export function jumpsOf(raw: string | null): Jumps {
  let v: { p?: unknown; r?: unknown } | null;
  try {
    v = JSON.parse(raw ?? 'null') as { p?: unknown; r?: unknown } | null;
  } catch {
    v = null;
  }
  return { pinned: listOf(v?.p, PINS_MAX), recent: listOf(v?.r, RECENT_MAX) };
}
const written = (j: Jumps): string => JSON.stringify({ p: j.pinned.map((x) => [x.id, x.path]), r: j.recent.map((x) => [x.id, x.path]) });
const without = (list: readonly Jump[], j: Jump) => list.filter((x) => x.id !== j.id || x.path !== j.path);

export function rememberJump(j: Jump): void {
  const s = jumpsSetting();
  if (!s) return;
  const was = jumpsOf(s.get());
  if (was.recent[0]?.id === j.id && was.recent[0].path === j.path) return;
  s.set(written({ ...was, recent: [j, ...without(was.recent, j)].slice(0, RECENT_MAX) }));
}

export function useJumps(): Jumps & { pin: (j: Jump, on: boolean) => void } {
  const [raw, set] = useLocalSetting(jumpsSetting() ?? NONE);
  const now = jumpsOf(raw);
  return { ...now, pin: (j, on) => { set(written({ ...now, pinned: [...(on ? [j] : []), ...without(now.pinned, j)].slice(0, PINS_MAX) })); } };
}

let active: PaneKey = 'a';
const told = new Set<() => void>();
export function setActivePane(k: PaneKey): void {
  if (k === active) return;
  active = k;
  told.forEach((f) => f());
}
/** Of two folders side by side, the one the person used last. */
export const useActivePane = (): PaneKey => useSyncExternalStore((f) => { told.add(f); return () => told.delete(f); }, () => active, () => active);
