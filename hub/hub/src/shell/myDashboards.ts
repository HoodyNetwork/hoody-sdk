// myDashboards.ts: the kept themes handed to the pages as dashboards (core/dashboards.ts provideDashboards).
// Only with __HUB_DESIGNER__ on.
//
// - The rows come from the list alone (core/hubThemes.ts). A document is read when its dashboard is opened, once per
//   version of it, and again when a newer version is kept while something draws dashboards.
// - Drafts and deleted ones are no dashboards. One whose document is gone, does not read or was made by a newer Hub
//   stays a row that says so.
// - An opened document that could not be loaded says so in its row ('unloaded'), and again() reads it once more. One that
//   was read before stays on the screen until its newer version was read.
import { placedTiles, type Dashboard, type DashboardRead, type DashboardRow, type DashboardStore, type DashboardTrouble } from '@core/dashboards';
import { connectTheme, hubThemes, onHubThemes, openTheme, refreshHubThemes } from '@core/hubThemes';
import { ownIdOf, themeWordOf } from '@core/hubReadyTheme';
import type { KeptEntry } from '@kit/theme/v3/kept';
import type { Json } from '@kit/theme/v3/walk';
import { homeDocument, onOwnTheme, type HomeDocument } from './myThemes';
import { recordedReadyTheme } from './readyTheme';
import { shellThemeOf } from './shellTheme';

type Doc = Omit<Dashboard, 'id' | 'name' | 'place' | 'active'>;
interface Held { readonly at: number; readonly doc: Doc | null; readonly trouble: DashboardTrouble | null }
const EMPTY: DashboardRead = Object.freeze({ list: null, failed: false, open: {} });

export function createDashboardStore(): DashboardStore {
  const held = new Map<string, Held>();
  const asked = new Map<string, number>();
  const listeners = new Set<() => void>();
  let now = EMPTY;
  let off: (() => void) | null = null;
  const kept = (): readonly KeptEntry[] => hubThemes().list?.entries.filter((e) => e.gone === null && !e.draft) ?? [];
  const on = (): string | null => {
    const v = recordedReadyTheme()?.read;
    return v?.kind === 'value' ? ownIdOf(themeWordOf(v)) : null;
  };
  const rowOf = (e: KeptEntry, active: string | null): DashboardRow => {
    const h = held.get(e.id);
    // One whose newer version could not be loaded still shows the one read before.
    const trouble = h?.trouble === 'unloaded' && h.doc ? null : h?.trouble;
    return { id: e.id, name: e.name, place: e.place, ...(e.id === active ? { active: true } : {}), ...(trouble ? { trouble } : {}) };
  };

  function build(): void {
    const k = hubThemes();
    const entries = kept();
    const failed = k.s === 'failed' || k.s === 'broken' || k.s === 'right';
    const active = on();
    const open: Record<string, Dashboard> = {};
    for (const e of entries) {
      // Home's own was read to be drawn: it is here together with its layout.
      const home = e.id === active && !held.has(e.id) && !asked.has(e.id) ? homeDocument(e.id, e.at) : null;
      if (home) held.set(e.id, { at: e.at, doc: dashboardOf(home), trouble: null });
      const doc = held.get(e.id)?.doc;
      if (doc) open[e.id] = { ...doc, ...rowOf(e, active) };
    }
    const list = k.list === null ? (k.s === 'none' ? [] : null) : entries.map((e) => rowOf(e, active));
    now = { list, failed, open };
    for (const l of [...listeners]) l();
  }
  async function readOne(id: string, at: number): Promise<void> {
    asked.set(id, at);
    const r = await documentOne(id);
    if (asked.get(id) !== at) return; // a newer version was asked for since, or everything was let go
    asked.delete(id);
    const doc = typeof r === 'string' ? (r === 'unloaded' ? held.get(id)?.doc ?? null : null) : r;
    held.set(id, { at, doc, trouble: typeof r === 'string' ? r : null });
    build();
  }
  /** The opened ones whose version here is not the list's. */
  function follow(): void {
    if (hubThemes().s === 'idle') {
      held.clear();
      asked.clear();
    }
    for (const e of kept()) {
      const at = asked.get(e.id) ?? held.get(e.id)?.at;
      if (at !== undefined && at !== e.at) void readOne(e.id, e.at);
    }
    build();
  }
  const openOne = (id: string): void => {
    const e = kept().find((x) => x.id === id);
    if (e && asked.get(id) !== e.at && held.get(id)?.at !== e.at) void readOne(id, e.at);
  };

  // Home's own document was read: here before its tiles draw for the first time, so none of them asks to be connected.
  onOwnTheme(() => { if (!off) build(); });
  return {
    read: () => now,
    subscribe(l) {
      listeners.add(l);
      if (!off) {
        off = onHubThemes(follow);
        follow();
      }
      return () => {
        listeners.delete(l);
        if (listeners.size > 0 || !off) return;
        off();
        off = null;
      };
    },
    open: openOne,
    async connect(dashboard, own, to) {
      const r = await connectTheme(dashboard, own, to);
      if (!r.ok) return false;
      const e = kept().find((x) => x.id === dashboard);
      if (e) await readOne(dashboard, e.at);
      return true;
    },
    again() {
      const lost = [...held].flatMap(([id, h]) => (h.trouble === 'unloaded' ? [id] : []));
      for (const id of lost) if (!held.get(id)?.doc) held.delete(id);
      void refreshHubThemes().then(() => {
        follow();
        for (const id of lost) openOne(id);
      });
    },
  };
}

async function documentOne(id: string): Promise<Doc | DashboardTrouble> {
  const o = await openTheme(id);
  if (!o.ok) return o.why === 'gone' ? 'missing' : o.why === 'broken' ? 'unreadable' : o.why === 'newer' ? 'newer' : 'unloaded';
  if (o.newer) return 'newer';
  try {
    const { documentOf } = await import('@kit/theme/v3/kept');
    const r = documentOf(o.theme.document);
    return r.ok ? dashboardOf({ value: r.value, connections: o.theme.connections, everConnected: o.theme.everConnected }) : 'unreadable';
  } catch {
    return 'unloaded'; // the reader's code did not load
  }
}
function dashboardOf({ value, connections, everConnected }: HomeDocument): Doc {
  const { layout } = shellThemeOf(value, false);
  const { tiles = [], own = [] } = layout;
  const placed = placedTiles(layout.pages?.home, tiles);
  const reason = value.reason;
  return {
    ...placed, density: placed.density ?? (layout.density as string | undefined), look: value.look as Json, own, connections, everConnected,
    ...(typeof reason === 'string' ? { reason } : {}),
  };
}
