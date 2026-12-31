// A window closed with Back does not come up again as the next Back leaves the page. The host draws a step behind the route
// (app/pageRouter.tsx), so on a slow device the page can be left before the host has drawn that its window closed. What the page
// then reads must be the last address it had, not the last one it was drawn with.
// drawn: the two steps the route and the host make apart are given by hand, so nothing here waits on a clock
import { render } from '@testing-library/react';
import { useContext } from 'react';
import { afterEach, expect, it } from 'vitest';
import { type PageNavHold, PageNavHoldContext } from '@kit/nav';
import type { PageManifest } from '@kit/page';
import { PageHost, RouteVisit, useKeepPage } from './pageHost';
import { RoutePlace } from './routePlace';

type Place = NonNullable<PageNavHold['location']>;
const PAGES = [{ id: 'one', path: '/one' }, { id: 'two', path: '/two' }] as unknown as PageManifest[];
const at = (pathname: string, search: Record<string, string> = {}) => ({ pathname, search, hash: '', href: pathname, state: {} }) as unknown as Place;

let hold: PageNavHold | null = null;
let draws = 0;
function One({ keep }: { keep: boolean }) {
  useKeepPage(keep);
  hold = useContext(PageNavHoldContext);
  draws += 1;
  return <h1>One</h1>;
}
/** What page One reads while the route is at `live` (kit/navPart.ts). */
const reads = (live: Place) => (hold!.location && !hold!.owns(live.pathname) ? hold!.location : live).search;

const pageOne = { stays: (p: PageManifest) => (p.id === 'one' ? <One keep /> : <h1>Two</h1>), goes: (p: PageManifest) => (p.id === 'one' ? <One keep={false} /> : <h1>Two</h1>) };
type Step = { visit: number; location: Place; current: string };
/** The route at `now`, the host still at `drawn`. */
const hub = (now: Step, drawn: Step, page: (p: PageManifest) => React.ReactNode) => (
  <RouteVisit value={now.visit}>
    <RoutePlace value={now}>
      <PageHost pages={PAGES} current={drawn.current} location={drawn.location} visit={drawn.visit} render={page} />
    </RoutePlace>
  </RouteVisit>
);
const open: Step = { visit: 0, location: at('/one', { add: '1' }), current: 'one' };
const closed: Step = { visit: 0, location: at('/one'), current: 'one' };
const away: Step = { visit: 1, location: at('/two'), current: 'two' };

afterEach(() => {
  hold = null;
  draws = 0;
});

it('left before the host drew the closed window: the page reads that it is closed, and does not draw again for it', () => {
  const view = render(hub(open, open, pageOne.goes));
  expect(reads(open.location)).toEqual({ add: '1' });
  view.rerender(hub(closed, open, pageOne.goes));
  const before = draws;
  expect(reads(closed.location)).toEqual({});
  view.rerender(hub(away, open, pageOne.goes));
  expect(reads(away.location)).toEqual({});
  expect(draws).toBe(before);
});

it('a page kept loaded rests on the last address it had', () => {
  const view = render(hub(open, open, pageOne.stays));
  view.rerender(hub(closed, open, pageOne.stays));
  view.rerender(hub(away, open, pageOne.stays));
  view.rerender(hub(away, away, pageOne.stays));
  expect(view.getByRole('heading', { name: 'Two' })).toBeInTheDocument();
  expect(reads(away.location)).toEqual({});
});

it('a page at rest never takes the live address, not even one of its own, before it is shown again', () => {
  const again: Step = { visit: 2, location: at('/one', { add: '2' }), current: 'one' };
  const view = render(hub(closed, closed, pageOne.stays));
  view.rerender(hub(away, away, pageOne.stays));
  view.rerender(hub(again, away, pageOne.stays));
  expect(reads(again.location)).toEqual({});
  view.rerender(hub(again, again, pageOne.stays));
  expect(reads(again.location)).toEqual({ add: '2' });
});

it('come back to before the next page drew: the page still reads its own last address, not the new visit', () => {
  const again: Step = { visit: 2, location: at('/one', { add: '2' }), current: 'one' };
  const view = render(hub(open, open, pageOne.goes));
  view.rerender(hub(closed, open, pageOne.goes));
  view.rerender(hub(away, open, pageOne.goes));
  view.rerender(hub(again, open, pageOne.goes));
  expect(reads(again.location)).toEqual({});
});
