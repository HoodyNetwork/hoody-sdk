// OwnAddress: a page's view beside another page, on an address of its own. What the view keeps in the address (a tab, a drawer, Details)
// changes this one alone, never the address of the page beside it, and is gone with the view. A way out of `at` (another page, another
// Bot) is not followed here: it goes to `onLeave`.
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, type ComponentType } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { CONTENT_CONTAINER, ViewBoxContext } from './media';

const parseSearch = (search: string): Record<string, string> => Object.fromEntries(new URLSearchParams(search.replace(/^\?/u, '')));
const stringifySearch = (search: Record<string, unknown>): string => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(search)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
};
/** The address as a link of this window, for a new tab and for copying. */
const linkOf = (href: string): string => (href.startsWith('/') && !href.startsWith('/auth/') ? `${window.location.pathname}${window.location.search}#${href}` : href);
const plain = (href: string): string => (href.includes('#/') ? href.slice(href.indexOf('#/') + 1) : href);

export interface OwnAddressProps {
  /** Where the view starts ("/bots?sel=…"). Another one starts it anew. */
  start: string;
  /** Whether an address is still this view's. */
  at: (path: string, search: Readonly<Record<string, string>>) => boolean;
  /** A way out was pressed. */
  onLeave: (href: string) => void;
  /** Follows the view's own address, so that "Open in full" opens what is seen. */
  onMove?: (href: string) => void;
  view: ComponentType;
}

export function OwnAddress({ start, at, onLeave, onMove, view: View }: OwnAddressProps) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef({ at, onLeave, onMove });
  now.current = { at, onLeave, onMove };
  const router = useMemo(() => {
    const history = createMemoryHistory({ initialEntries: [start] });
    const inside = (href: string): boolean => { const u = new URL(href, 'http://hub'); return now.current.at(u.pathname, parseSearch(u.search)); };
    const { push, replace } = history;
    history.push = (href, ...rest) => { if (inside(href)) push(href, ...rest); else now.current.onLeave(href); };
    history.replace = (href, ...rest) => { if (inside(href)) replace(href, ...rest); else now.current.onLeave(href); };
    history.createHref = linkOf;
    // Links and menus of the kit walk on the view's own address too.
    const Root = () => (
      <AriaRouterProvider navigate={(to) => { void made.navigate({ href: plain(to) } as never); }} useHref={linkOf}><View /></AriaRouterProvider>
    );
    const root = createRootRoute({ component: Root });
    const any = createRoute({ getParentRoute: () => root, path: '$', component: () => null });
    const made = createRouter({ routeTree: root.addChildren([any]), history, parseSearch, stringifySearch, origin: window.location.origin } as never);
    return made;
  }, [start, View]);
  useEffect(() => router.history.subscribe(() => now.current.onMove?.(router.history.location.href)), [router]);
  return <ViewBoxContext.Provider value={box}><div ref={box} data-own-address="" {...{ [CONTENT_CONTAINER]: '' }}><RouterProvider router={router as never} /></div></ViewBoxContext.Provider>;
}
