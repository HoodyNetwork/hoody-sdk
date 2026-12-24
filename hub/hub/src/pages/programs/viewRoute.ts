// Which of the page's three tabs is drawn, and how a tab is chosen. The route always wins over the theme: `tab=` names the tab (an unknown one draws Running, as before), and a program (`sel`) or New program
// (`new`) means Running. Only when the route says nothing does the theme's default tab apply, then the page's own.
// Choosing a tab writes today's URL under FULL (Running is "no tab"); when the theme opens another tab by default,
// choosing Running writes `tab=running`, so the theme's tab never comes back on its own. A tab a deep link implied
// (a program or New program while the theme's default is another tab) is pinned the same way at once, so closing the
// program or dropping `new` keeps Running. Under FULL nothing is ever written that today's page does not write.
import { PAGE_SPECS, shownView, useSearchParam, usePageArrangement, writeView } from '@kit';
import { useCallback, useEffect, useMemo } from 'react';
import type { ProgramsTab } from './parts/PortsTab';

const SPEC = PAGE_SPECS.programs!;
const ROUTE = SPEC.route!;
const TABS: readonly string[] = ['running', 'apps', 'ports'] satisfies readonly ProgramsTab[];
const asTab = (v: string): ProgramsTab => (TABS.includes(v) ? (v as ProgramsTab) : 'running');
type Opts = { replace?: boolean };

export interface ProgramsView {
  /** The tab drawn. */
  tab: ProgramsTab;
  /** The person chose a tab in the tab bar. */
  choose: (tab: ProgramsTab, opts?: Opts) => void;
}

/** The search keys the route reads (the tab, which is also the marker, and the deep-link keys), each read on its own so
 *  the page re-renders for them only, as it did before (viewRoute.test.ts pins the list against the catalogue's route). */
export const ROUTE_KEYS = ['tab', 'sel', 'new'] as const;

export function useProgramsView(): ProgramsView {
  const [tabParam, setTab] = useSearchParam('tab');
  const [sel] = useSearchParam('sel');
  const [wantNew] = useSearchParam('new');
  const themeView = usePageArrangement('programs').view;
  const shown = useMemo(() => {
    const search = new URLSearchParams();
    const vals = { tab: tabParam, sel, new: wantNew } satisfies Record<(typeof ROUTE_KEYS)[number], string | undefined>;
    for (const [k, v] of Object.entries(vals)) if (v !== undefined) search.set(k, v);
    return shownView(ROUTE, SPEC.defaultView, { search, sub: [] }, themeView);
  }, [tabParam, sel, wantNew, themeView]);
  const choose = useCallback(
    (tab: ProgramsTab, opts?: Opts) => {
      const change = writeView(ROUTE, SPEC.defaultView, tab, themeView);
      if (change.param) setTab(change.param[1], opts);
    },
    [setTab, themeView],
  );
  // A deep link's tab, pinned while the theme would open another one without it (never under FULL: both deep links
  // mean Running, FULL's own tab).
  const pin = shown.source === 'implicit' && shown.view !== themeView;
  useEffect(() => {
    if (!pin) return;
    const change = writeView(ROUTE, SPEC.defaultView, shown.view, themeView);
    if (change.param) setTab(change.param[1], { replace: true });
  }, [pin, shown.view, themeView, setTab]);
  return { tab: asTab(shown.view), choose };
}
