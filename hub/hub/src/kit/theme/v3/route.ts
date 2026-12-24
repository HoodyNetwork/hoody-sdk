// Route precedence for a page's view. The route always wins; a
// theme's default view applies only when the route names no view, explicitly or implicitly. Today Programs' Running
// is "no tab" (programs/view.tsx:675 setTab(undefined) on Running), so under an Apps-default theme choosing Running
// would reopen Apps: the page WRITES its default view explicitly (tab=running; Computers view=computers) whenever
// the theme's default view is another one, and keeps today's URL when it is not (Full parity). A one-shot key the page
// consumes (Programs ?new=, Computers ?get=) is removed with consumeKey, which writes the marker when the key is
// what holds the view. Pure: the page applies the changes.
import type { PageSpec, RouteSpec } from './catalogue';

export interface RouteIn {
  search: URLSearchParams;
  /** Sub-path segments below the page path (useSubPath). */
  sub: readonly string[];
}
export type ViewSource = 'route' | 'implicit' | 'theme' | 'page';
/** A URL change: set (or, with undefined, delete) one parameter, set the sub-path (null: none), delete parameters;
 *  `clear`: every parameter is dropped first (a new page address, as a sub-path view switch navigates today). */
export interface RouteChange {
  param?: [string, string | undefined];
  sub?: string | null;
  remove?: string[];
  clear?: true;
}

/** The view to draw and why. `themeView` is the resolved arrangement's `view` (already "default" -> the page default). */
export function shownView(route: RouteSpec, pageDefault: string, url: RouteIn, themeView: string): { view: string; source: ViewSource } {
  const byValue = Object.entries(route.values);
  // 1. The route names a view (its own spelling, or the explicit default marker).
  const named = 'param' in route.by ? url.search.get(route.by.param) : (url.sub[0] ?? null);
  if (named !== null) {
    const hit = byValue.find(([, val]) => val === named);
    if (hit) return { view: hit[0], source: 'route' };
    // Today an unknown tab draws the default (programs/view.tsx:579), and an unknown sub-path is the legacy
    // /computers/<id> link the page turns into ?sel= (computers/view.tsx:274-276): the route named one, so the theme
    // stays out.
    return { view: pageDefault, source: 'route' };
  }
  if (url.search.get(route.explicitDefault.param) === route.explicitDefault.value) return { view: pageDefault, source: 'route' };
  // 2. A deep link implies its view (programs ?sel= / ?new= are Running; computers ?sel= / ?new= / ?get= / ?alias=).
  for (const imp of route.implicit) if (url.search.has(imp.key)) return { view: imp.view, source: 'implicit' };
  // 3. The theme's default view, then the page's.
  if (themeView !== pageDefault && byValue.some(([v]) => v === themeView)) return { view: themeView, source: 'theme' };
  return { view: pageDefault, source: 'page' };
}

/** The URL change for choosing `view` in the page's view switch. Full (theme view = page default): exactly today's
 *  change; otherwise the page default is written explicitly so the theme's view never comes back. A sub-path switch
 *  is a new address, as today (computers/view.tsx useViewSwitch: go('/computers/<view>')): the selection, the tab and
 *  any old marker go, and only the marker the switch needs is written. */
export function writeView(route: RouteSpec, pageDefault: string, view: string, themeView: string): RouteChange {
  const val = route.values[view] ?? null;
  const explicit = view === pageDefault && themeView !== pageDefault;
  if ('param' in route.by) {
    if (explicit) return { param: [route.explicitDefault.param, route.explicitDefault.value] };
    return { param: [route.by.param, val ?? undefined] };
  }
  if (explicit) return { clear: true, sub: null, param: [route.explicitDefault.param, route.explicitDefault.value] };
  return { clear: true, sub: val };
}

/** Apply a RouteChange (for the page and the tests: the page's own navigation does the same). */
export function applyChange(url: RouteIn, c: RouteChange): RouteIn {
  const search = new URLSearchParams(c.clear ? '' : url.search);
  for (const key of c.remove ?? []) search.delete(key);
  if (c.param) {
    if (c.param[1] === undefined) search.delete(c.param[0]);
    else search.set(c.param[0], c.param[1]);
  }
  const sub = c.sub === undefined ? url.sub : c.sub === null ? [] : [c.sub];
  return { search, sub };
}

/** The page consumes a one-shot key (Programs ?new=, newAsk.ts:33-42; Computers ?new= / ?get=,
 *  view.tsx:279-288). The change removes it and keeps the view on screen: when the key is what holds the view
 *  (it implies the page default under a theme whose default view is another one), the explicit marker is written in
 *  the same change, so the theme's view can't reopen. Under Full the change is the removal alone (today's URL). */
export function consumeKey(route: RouteSpec, pageDefault: string, url: RouteIn, key: string, themeView: string): RouteChange {
  const before = shownView(route, pageDefault, url, themeView).view;
  const removed: RouteChange = { remove: [key] };
  if (shownView(route, pageDefault, applyChange(url, removed), themeView).view === before) return removed;
  const val = route.values[before] ?? null;
  if (before === pageDefault) return { remove: [key], param: [route.explicitDefault.param, route.explicitDefault.value] };
  return 'param' in route.by ? { remove: [key], param: [route.by.param, val ?? undefined] } : { remove: [key], sub: val };
}

/** Which screen of `view` is drawn, by the page's facts (catalogue ScreenRules, first match wins; a view with no rule
 *  has one screen). Home: `setup`; Computers: `empty` before `sel` (view.tsx:493). */
export function shownScreen(spec: PageSpec, view: string, facts: ReadonlySet<string>): string {
  for (const r of spec.screens[view] ?? []) if (r.when === null || facts.has(r.when)) return r.screen;
  return Object.keys(spec.views[view] ?? {})[0]!;
}
