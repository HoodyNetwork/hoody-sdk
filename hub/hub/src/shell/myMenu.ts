// myMenu.ts: the person's own dashboards as rows of the menu, under their own names, in its first group ("Workspace") right
// after Home, or at that group's end where it has no Home. From the list alone (core/hubThemes.ts): no document is read for a row. Only with __HUB_DESIGNER__ on.
//
// - A row for each kept dashboard with a page of its own (with or without the menu). One that stands in Home's place is
//   the Home row; a draft or a deleted one has no row.
// - A theme's own menu gets them too: it cannot name them, and a dashboard without a row would not be found again.
// - The phone's drawer leaves out what its bar shows, so its first group may be gone; the rows then make one.
import { hubThemes, onHubThemes } from '@core/hubThemes';
import { GROUP_LABEL_KEYS } from '@kit/theme/v3/catalogue';
import type { KeptEntry } from '@kit/theme/v3/kept';
import type { PageManifest } from '@kit/page';
import { useMemo, useSyncExternalStore } from 'react';
import type { DrawnEntry, DrawnGroup } from './navDoc';

const NONE: readonly KeptEntry[] = [];
const never = (): (() => void) => () => {};
const entriesNow = (): readonly KeptEntry[] => hubThemes().list?.entries ?? NONE;

export function withDashboards(groups: readonly DrawnGroup[], pages: readonly PageManifest[], entries: readonly KeptEntry[]): readonly DrawnGroup[] {
  const page = pages.find((p) => p.id === 'dashboards');
  const shown = page ? entries.filter((e) => e.gone === null && !e.draft && e.place !== 'home') : [];
  if (!page || shown.length === 0) return groups;
  const rows = shown.map((e): DrawnEntry => ({
    id: `dashboards/${e.id}`, page, href: `${page.path}/${encodeURIComponent(e.id)}`, exact: true, label: { text: { en: e.name } }, icon: 'hoody-overview',
  }));
  const at = groups.findIndex((g) => g.kind === 'main' || g.kind === 'generic');
  if (at < 0) return [{ key: 'main-own', kind: 'main', label: { key: GROUP_LABEL_KEYS.main }, entries: rows }, ...groups];
  // Right after Home where the group has it: a person asks for a page "next to my Home", and looks for it there.
  const after = (entries: readonly DrawnEntry[]): number => { const i = entries.findIndex((e) => e.id === 'home'); return i < 0 ? entries.length : i + 1; };
  return groups.map((g, i) => (i === at ? { ...g, entries: [...g.entries.slice(0, after(g.entries)), ...rows, ...g.entries.slice(after(g.entries))] } : g));
}

/** `groups` with the person's dashboards; the same object without the switch or without any. */
export function useWithDashboards(groups: readonly DrawnGroup[], pages: readonly PageManifest[]): readonly DrawnGroup[] {
  const entries = useSyncExternalStore(__HUB_DESIGNER__ ? onHubThemes : never, __HUB_DESIGNER__ ? entriesNow : () => NONE, () => NONE);
  return useMemo(() => (__HUB_DESIGNER__ ? withDashboards(groups, pages, entries) : groups), [groups, pages, entries]);
}
