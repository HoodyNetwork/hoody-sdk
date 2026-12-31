// A pane window and its row travel in one navigation. The existing aopen/bopen
// requests from other pages remain one-shot and never become persistent windows.
import { useGo, useSearch } from '@kit';
import { links } from './hrefs';
import type { Entry, PaneKey } from './logic';

export interface PaneWindow {
  kind: string | undefined;
  selected: string | undefined;
  show: (kind: string | null, name?: string) => void;
}

export function usePaneWindow(pane: PaneKey, enabled: boolean): PaneWindow | undefined {
  const search = useSearch();
  const go = useGo();
  if (!enabled || search.aopen || search.bopen) return undefined;
  const prefix = `files-${pane}-`;
  const kind = search.win?.startsWith(prefix) ? search.win.slice(prefix.length) : undefined;
  const key = `${pane}sel`;
  return {
    kind,
    selected: search[key],
    show(next, name) {
      if (!next && !kind) return;
      const query = new URLSearchParams(search);
      if (next) query.set('win', prefix + next);
      else query.delete('win');
      if (name) query.set(key, name);
      else query.delete(key);
      go(`${links.list}?${query}`, { replace: !next || !!kind, keepScroll: true, gone: !next });
    },
  };
}

/** Resolve all names together. An incomplete or ambiguous selection never becomes
 * a smaller operation, and the URL supplies no file metadata. */
export function selectedEntries(raw: string | undefined, listed: readonly Entry[]): Entry[] {
  if (!raw) return [];
  let names: unknown;
  try { names = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(names) || names.length > listed.length || new Set(names).size !== names.length) return [];
  const byName = new Map(listed.map((entry) => [entry.name, entry]));
  if (byName.size !== listed.length) return [];
  const rows: Entry[] = [];
  for (const name of names) {
    const row = typeof name === 'string' && byName.get(name);
    if (!row) return [];
    rows.push(row);
  }
  return rows;
}
