// Which of the page's three views is drawn (Computers, Servers, Projects), and how a view is chosen. The route always
// wins over the theme: Servers and Projects are sub-paths (/computers/servers), a computer
// (`sel`), Get a computer (`new`, `get`) or an alias ask (`alias`) means Computers. Only when the route says nothing does
// the theme's default view apply, then the page's own. Choosing a view writes today's URL under FULL (Computers is the
// bare page path); when the theme opens another view by default, choosing Computers writes `?view=computers`, so the
// theme's view never comes back on its own. A view a deep link implied while the theme's default is another one is
// pinned the same way at once, so closing the computer or dropping a consumed key keeps Computers. Under FULL nothing
// is ever written that today's page does not write.
import { PAGE_SPECS, shownView, useGo, useSearchParam, usePageArrangement, writeView } from '@kit';
import { useCallback, useEffect, useMemo } from 'react';
import type { View } from './parts/ViewSwitch';

const SPEC = PAGE_SPECS.computers!;
const ROUTE = SPEC.route!;
const VIEWS: readonly string[] = ['computers', 'servers', 'projects'] satisfies readonly View[];
const asView = (v: string): View => (VIEWS.includes(v) ? (v as View) : 'computers');

export interface ComputersView {
  /** The view drawn. */
  view: View;
  /** The person chose a view in the view switch. */
  choose: (view: View) => void;
}

/** The search keys the route reads (the marker and the deep-link keys), each read on its own so the page re-renders
 *  for them only, as it did before (viewRoute.test.ts pins the list against the catalogue's route). */
export const ROUTE_KEYS = ['view', 'sel', 'new', 'get', 'alias'] as const;

/** `sub`: the sub-path below /computers, as the view reads it (a view, or an old computer path the page redirects). */
export function useComputersView(sub: readonly string[]): ComputersView {
  const go = useGo();
  const [marker, setMarker] = useSearchParam('view');
  const [sel] = useSearchParam('sel');
  const [wantNew] = useSearchParam('new');
  const [wantGet] = useSearchParam('get');
  const [alias] = useSearchParam('alias');
  const themeView = usePageArrangement('computers').view;
  const sub0 = sub[0];
  const shown = useMemo(() => {
    const search = new URLSearchParams();
    const vals = { view: marker, sel, new: wantNew, get: wantGet, alias } satisfies Record<(typeof ROUTE_KEYS)[number], string | undefined>;
    for (const [k, v] of Object.entries(vals)) if (v !== undefined) search.set(k, v);
    return shownView(ROUTE, SPEC.defaultView, { search, sub: sub0 === undefined ? [] : [sub0] }, themeView);
  }, [marker, sel, wantNew, wantGet, alias, sub0, themeView]);
  const choose = useCallback(
    (view: View) => {
      const change = writeView(ROUTE, SPEC.defaultView, view, themeView);
      const path = change.sub ? `/computers/${change.sub}` : '/computers';
      go(change.param && change.param[1] !== undefined ? `${path}?${new URLSearchParams({ [change.param[0]]: change.param[1] })}` : path);
    },
    [go, themeView],
  );
  // A deep link's view, pinned while the theme would open another one without it (never under FULL: every deep link
  // means Computers, FULL's own view).
  // (Every implicit key means the page's default view, the one the marker names.)
  const pin = shown.source === 'implicit' && shown.view !== themeView && shown.view === SPEC.defaultView;
  useEffect(() => {
    if (pin) setMarker(ROUTE.explicitDefault.value, { replace: true });
  }, [pin, setMarker]);
  return { view: asView(shown.view), choose };
}
