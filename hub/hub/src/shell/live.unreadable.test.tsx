// An answer for the computers without a list in it: the shell and what counts the Bots read it once and then stand still. Both
// watch when that read last failed; TanStack dates such a failure anew at every draw (its select threw), so a reader of that
// time drew the whole Hub again and again.
import '@app/fixtures';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { Profiler, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answers, bootFixtureCore, queryClient, reply, useBotActivity } from '@core';
import { containersRoute } from '@core/shell';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';

const Home = () => <h1 data-hub-title tabIndex={-1}>Home</h1>;
const PAGES: PageManifest[] = [
  definePage({ id: 'home', path: '/home', title: 'title', layout: 'settings', load: async () => ({ default: Home }), status: 'ready', sensitive: false, strings: { title: 'Home' } }),
];

let reads = 0;
let draws = 0;
const drawn = (children: ReactNode) => <QueryClientProvider client={queryClient}><Profiler id="hub" onRender={() => { draws += 1; }}>{children}</Profiler></QueryClientProvider>;
/** What is drawn in one second once everything has answered. */
const drawsInASecond = async (): Promise<number> => {
  await act(() => new Promise((r) => { setTimeout(r, 1500); }));
  const before = draws;
  await act(() => new Promise((r) => { setTimeout(r, 1000); }));
  return draws - before;
};

beforeEach(() => {
  reads = 0;
  draws = 0;
  bootFixtureCore({ rules: [reply(containersRoute, () => { reads += 1; return answers.ok({ data: {} }); })] });
  queryClient.clear();
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  queryClient.clear();
});

describe('a computers answer without a list', () => {
  it('the shell stands still', async () => {
    const router = buildRouter(PAGES, { queryClient, shell: true, history: createMemoryHistory({ initialEntries: ['/home'] }) });
    await act(async () => {
      render(drawn(<RouterProvider router={router} />));
      await router.load();
    });
    await screen.findByRole('heading', { level: 1, name: 'Home' }, { timeout: 20_000 });
    await waitFor(() => expect(reads).toBeGreaterThan(0));
    expect(await drawsInASecond()).toBeLessThan(10);
  }, 60_000);

  it('what counts the Bots stands still', async () => {
    const Count = () => <p>{useBotActivity()?.length ?? 'not known'}</p>;
    render(drawn(<Count />));
    await waitFor(() => expect(reads).toBeGreaterThan(0));
    expect(await drawsInASecond()).toBeLessThan(5);
    expect(screen.getByText('not known')).toBeInTheDocument();
  }, 60_000);
});
