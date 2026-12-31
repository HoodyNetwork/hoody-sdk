// Vitest: the real router and page host, a page left for one whose code still loads. The page left stays drawn and live until then,
// so its list can answer now and open its only computer: that never lands in the address of the page the person went to (Computers,
// then Notes at once, opened Notes on a computer's name), and the page never pulls the person back to put its own address right.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useGo, useSearchParam } from '@kit/nav';
import { definePage } from '@kit/page';
import { buildRouter } from '../app/router';

const strings = { title: 'Page', nav: 'Page' } as const;
let one: { select: ReturnType<typeof useSearchParam>[1]; go: ReturnType<typeof useGo> } | null = null;
function One(): ReactElement {
  const [sel, select] = useSearchParam('sel');
  const go = useGo();
  one = { select, go };
  return <h1 data-hub-title tabIndex={-1}>One {sel ?? 'list'}</h1>;
}
function Two(): ReactElement {
  const [sel] = useSearchParam('sel');
  return <h1 data-hub-title tabIndex={-1}>Two {sel ?? 'list'}</h1>;
}
type Load = () => Promise<{ default: () => ReactElement }>;
const page = (id: string, load: Load) => definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load, status: 'ready', sensitive: false, strings } as never);

/** Page one shown, then a step to page two, whose code comes only with `arrive`. */
async function leave() {
  let arrive: () => void = () => undefined;
  const code = new Promise<{ default: () => ReactElement }>((done) => { arrive = () => done({ default: Two }); });
  const history = createMemoryHistory({ initialEntries: ['/one'] });
  const router = buildRouter([page('one', async () => ({ default: One })), page('two', () => code)] as never, { queryClient: new QueryClient(), shell: false, history });
  await act(async () => {
    render(<QueryClientProvider client={new QueryClient()}><main id="hub-main"><RouterProvider router={router} /></main></QueryClientProvider>);
    await router.load();
  });
  await screen.findByRole('heading', { name: 'One list' });
  await act(async () => { await router.navigate({ href: '/two' } as never); });
  // What makes the fault possible: the address is page two's, the page on screen is still page one.
  expect(history.location.href).toBe('/two');
  expect(screen.getByRole('heading', { name: 'One list' })).toBeInTheDocument();
  return { history, arrive: () => act(async () => { arrive(); await code; }) };
}

afterEach(cleanup);

describe('a page left for one that still loads', () => {
  it('its late choice stays out of the next page\'s address', async () => {
    const r = await leave();
    await act(async () => { one!.select('atlas.000000000001', { replace: true }); });
    expect(r.history.location.href).toBe('/two');
    await r.arrive();
    expect(await screen.findByRole('heading', { name: 'Two list' })).toBeInTheDocument();
  });

  it('it does not pull the person back', async () => {
    const r = await leave();
    await act(async () => { one!.go('/one?sel=atlas.000000000001', { replace: true }); });
    expect(r.history.location.href).toBe('/two');
    await r.arrive();
    expect(await screen.findByRole('heading', { name: 'Two list' })).toBeInTheDocument();
  });
});
