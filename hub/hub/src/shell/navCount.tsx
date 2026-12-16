// A page's count on its left-menu item (its manifest's navCount; the Board's programs). The shell
// loads the page's count reader on its own, never the page, and boxes it: while the reader loads, if its load fails or
// it throws, and while it answers null (not known yet), the item draws as it would without a count, and so it does at
// 0. The reader follows the page's own context (realm, account), so the count moves with a switch by itself.
// Jump to reads the same reader's `items` (the page's named things, the Board's named Boards) through NavItemsProbes:
// the same load, the same box, nothing read on the wire.
import { createContext, use, useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import type { NavCount, PageManifest } from '@kit/page';
import { lazyReaders, ReaderBox } from './lazyReader';

type Reader = () => NavCount | null;
// One load per page. A load that failed stays failed until the Hub reloads (as a top-bar part's does).
const readerOf = lazyReaders<Reader>();

function Probe({ load, page, onTotal }: { load: () => Promise<{ default: Reader }>; page: PageManifest; onTotal: (n: number | null) => void }) {
  const useCount = use(readerOf(page, load));
  const count = useCount();
  const total = count && Number.isFinite(count.total) && count.total > 0 ? Math.floor(count.total) : null;
  // Before paint, so a count that is known draws with the item's first frame after it. The cleanup clears it whenever
  // the probe goes: it unmounts (a failure, or the item left the menu) or Suspense hides it (the reader suspends again).
  useLayoutEffect(() => {
    onTotal(total);
    return () => onTotal(null);
  }, [onTotal, total]);
  return null;
}

/**
 * Reads the page's count for its menu item and hands `onTotal` the total when it is known and above 0, else null. It
 * renders nothing itself, so the item beside it never remounts as the reader loads (focus on it stays). `onTotal` must
 * be stable (a state setter).
 */
export function NavCountProbe({ page, onTotal }: { page: PageManifest; onTotal: (n: number | null) => void }) {
  const load = page.navCount?.load;
  if (!load) return null;
  return (
    <ReaderBox>
      <Probe load={load} page={page} onTotal={onTotal} />
    </ReaderBox>
  );
}

function PageProbe({ page, onCount }: { page: PageManifest; onCount: (id: string, n: number | null) => void }) {
  const id = page.id;
  const onTotal = useCallback((n: number | null) => onCount(id, n), [id, onCount]);
  return <NavCountProbe page={page} onTotal={onTotal} />;
}

/**
 * The counts of every page in `pages` with a navCount, by page id (only the known totals above 0), and the probes that
 * read them: mount `probes` anywhere beside what shows the counts (they render nothing). The web shell's menus share one
 * set (NavTotalsProvider); the terminal's sidebar and page list each read their own.
 */
export function useNavTotals(pages: readonly PageManifest[]): { totals: Readonly<Record<string, number>>; probes: ReactNode } {
  const [totals, setTotals] = useState<Readonly<Record<string, number>>>({});
  const onCount = useCallback((id: string, n: number | null) => {
    setTotals((prev) => {
      if (n === null) {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return prev[id] === n ? prev : { ...prev, [id]: n };
    });
  }, []);
  // Readers follow their own stores. Route changes leave the set of mounted probes alone.
  const probes = useMemo(() => pages.map((p) => (p.navCount ? <PageProbe key={p.id} page={p} onCount={onCount} /> : null)), [pages, onCount]);
  return { totals, probes };
}

/** The pages whose count is of unread items (their manifest navCount's `unread`: Email, Support): the ones the phone bar's
 *  More dot and the terminal's page lists show. */
export const unreadCounted = (pages: readonly PageManifest[]): PageManifest[] => pages.filter((p) => p.navCount?.unread === true);

// The web shell's one set of totals (AppShell): its sidebar and its phone bar both show them, from one set of probes,
// so a reader's own observers (Support's focus re-read) are registered once, not once per menu.
const SharedTotals = createContext<Readonly<Record<string, number>> | null>(null);

/** Reads every page's count once for all the menus under it (useSharedNavTotals); the probes render nothing. */
export function NavTotalsProvider({ pages, children }: { pages: readonly PageManifest[]; children: ReactNode }) {
  const { totals, probes } = useNavTotals(pages);
  return (
    <SharedTotals value={totals}>
      {probes}
      {children}
    </SharedTotals>
  );
}

/** The totals of NavTotalsProvider above, with no probes of its own; outside one (a menu drawn alone), its own
 *  useNavTotals(pages). */
export function useSharedNavTotals(pages: readonly PageManifest[]): { totals: Readonly<Record<string, number>>; probes: ReactNode } {
  const shared = use(SharedTotals);
  const own = useNavTotals(shared ? NONE : pages);
  return shared ? { totals: shared, probes: null } : own;
}
const NONE: readonly PageManifest[] = [];

/** One named thing of a page for Jump to (kit/page NavCount.items). */
export type NavItem = NonNullable<NavCount['items']>[number];
type OnItems = (page: string, items: readonly NavItem[] | null) => void;

/** The reader's items that are usable: an id, a name and a route at or below the page's own path, all strings. */
function usable(page: PageManifest, items: unknown): NavItem[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((x: unknown) => {
    const { id, label, to } = (x ?? {}) as Partial<Record<keyof NavItem, unknown>>;
    if (typeof id !== 'string' || typeof label !== 'string' || typeof to !== 'string' || !id || !label.trim()) return [];
    return to === page.path || to.startsWith(`${page.path}?`) || to.startsWith(`${page.path}/`) ? [{ id, label, to }] : [];
  });
}

function ItemsProbe({ load, page, onItems }: { load: () => Promise<{ default: Reader }>; page: PageManifest; onItems: OnItems }) {
  const useCount = use(readerOf(page, load));
  const items = usable(page, useCount()?.items);
  // By value: a reader that builds a new array each render reports once.
  const key = items.length > 0 ? JSON.stringify(items) : '';
  const id = page.id;
  useLayoutEffect(() => {
    onItems(id, key ? (JSON.parse(key) as NavItem[]) : null);
    // Gone (Jump to's field emptied or it closed, a failure, Suspense hid it): the page names nothing.
    return () => onItems(id, null);
  }, [onItems, id, key]);
  return null;
}

/** Reads, for each page with a navCount, the named things its reader holds now and hands them to `onItems` (null: none,
 *  or not known). It renders nothing and fails open like the count. `onItems` must be stable. */
export function NavItemsProbes({ pages, onItems }: { pages: readonly PageManifest[]; onItems: OnItems }) {
  return pages.map((page) => {
    const load = page.navCount?.load;
    if (!load) return null;
    return (
      <ReaderBox key={page.id}>
        <ItemsProbe load={load} page={page} onItems={onItems} />
      </ReaderBox>
    );
  });
}
