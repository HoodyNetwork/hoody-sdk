// The AI page's list of unconfirmed forks: every row links the question that explains it, since that question stands on no screen.
import type * as CoreMod from '@core';
import type { Target } from '@core';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  return { ...real, useCore: () => ({ ...real.useCore(), account: 'acc' }) };
});
const toasts = vi.hoisted(() => [] as Array<{ title: string }>);
vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: (c: { title: string }) => { toasts.push(c); return 'k'; } }));
import { provideForkList } from '@kit/agent/forkList';
import type { ForkOutcome, ForkRowView } from '@kit';
import menu from '@kit/agent/ForkMenu.strings.en.json';
import fork from '@kit/agent/ForkPending.strings.en.json';
import { ForkList } from './ForkList';

afterEach(() => { cleanup(); provideForkList(null); toasts.length = 0; });

it.each([['the same chat still shown', '/ai/c/one', '/ai/c/f'], ['another chat opened meanwhile', '/ai/c/two', '/ai/c/two']] as const)('Check again finds the new chat with %s', async (_n, by, ends) => {
  let found: (o: ForkOutcome) => void = () => undefined;
  const row: ForkRowView = { k1: 'hx-1', parent: 's', turn: 0, bad: false, hidden: false, mine: false };
  provideForkList({ open: () => ({ rows: () => [row], elsewhere: () => [], check: () => new Promise((r) => { found = r; }), hide: async () => true }) });
  const target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'n12' } } as unknown as Target;
  const router = createRouter({ routeTree: createRootRoute({ component: () => <ForkList at={{ target, realm: 'global' }} handle="atlas.00a1" computerName="atlas" /> }), history: createMemoryHistory({ initialEntries: ['/ai/c/one'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await userEvent.click(screen.getByRole('button', { name: fork['fp.check'] }));
  await act(async () => { router.history.push(by); });
  await act(async () => { found({ k: 'opened', sid: 'f' }); });
  await waitFor(() => expect(router.state.location.pathname).toBe(ends));
  expect(toasts.map((x) => x.title)).toEqual(by === ends ? [menu['tm.forkMade'].replace('{{n}}', '1')] : []);
});

it('each row of the list, a hidden one too, links the question about unconfirmed forks', async () => {
  const row: ForkRowView = { k1: 'hx-1', parent: 's', turn: 0, bad: false, hidden: false, mine: false };
  provideForkList({ open: () => ({ rows: () => [row, { ...row, k1: 'hx-2', hidden: true }], elsewhere: () => [], check: async () => ({ k: 'opened', sid: 'f' }), hide: async () => true }) });
  const target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'n12' } } as unknown as Target;
  const list = () => <ForkList at={{ target, realm: 'global' }} handle="atlas.00a1" computerName="atlas" />;
  const router = createRouter({ routeTree: createRootRoute({ component: list }), history: createMemoryHistory({ initialEntries: ['/ai'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const links = screen.getAllByRole('link', { name: fork['fp.more'] });
  expect(links).toHaveLength(2);
  for (const l of links) expect(l.getAttribute('href')).toContain('#faq-forkUnconfirmed');
});
