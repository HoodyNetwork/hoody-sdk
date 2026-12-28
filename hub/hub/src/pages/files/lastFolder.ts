// The folder a person last opened themselves, for each computer (by its whole id) and each pane, remembered on this browser
// for the signed-in viewer (cleared at sign-out). Paths only, of the computers used last. A folder Files chose for a pane
// (chosen.ts) is never one of them.
import { localSetting, type LocalSetting } from '@core';
import { blockedPath, cleanPath, type PaneKey } from './logic';

export const LAST_FOLDER_KEY = 'hub.v3.pane.files.folders.{uid}';
/** The computers a folder is remembered for. */
export const LAST_FOLDER_MAX = 50;

type Folders = Partial<Record<PaneKey, string>>;

let setting: LocalSetting | null | undefined;
function foldersSetting(): LocalSetting | null {
  if (setting === undefined) {
    try {
      setting = localSetting(LAST_FOLDER_KEY, { account: true });
    } catch {
      setting = null;
    }
  }
  return setting;
}

const folderOf = (v: unknown): string | undefined => {
  const path = typeof v === 'string' && v ? cleanPath(v) : null;
  return path !== null && !blockedPath(path) ? path : undefined;
};

/** What a stored value holds, the computer used last at the end; anything not written here reads as nothing kept. */
export function foldersOf(raw: string | null): Map<string, Folders> {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? '[]');
  } catch {
    v = [];
  }
  const out = new Map<string, Folders>();
  for (const row of Array.isArray(v) ? v : []) {
    const [id, a, b] = Array.isArray(row) ? (row as unknown[]) : [];
    if (typeof id !== 'string' || !id || id.length > 64) continue;
    const at = { a: folderOf(a), b: folderOf(b) };
    if (at.a || at.b) out.set(id, { ...(at.a ? { a: at.a } : {}), ...(at.b ? { b: at.b } : {}) });
  }
  return out;
}

/** The stored value with this folder as the computer's last one in that pane. */
export function withFolder(raw: string | null, id: string, pane: PaneKey, path: string): string {
  const all = foldersOf(raw);
  const mine = { ...all.get(id), [pane]: path };
  all.delete(id);
  all.set(id, mine);
  return JSON.stringify([...all].slice(-LAST_FOLDER_MAX).map(([k, f]) => [k, f.a ?? '', f.b ?? '']));
}

/** The folder this computer was last left in, in that pane; null when none is known. */
export function lastFolder(id: string, pane: PaneKey): string | null {
  return foldersOf(foldersSetting()?.get() ?? null).get(id)?.[pane] ?? null;
}

export function rememberFolder(id: string, pane: PaneKey, path: string): void {
  const s = foldersSetting();
  if (!s) return;
  const was = s.get();
  const now = withFolder(was, id, pane, path);
  if (now !== was) s.set(now);
}
