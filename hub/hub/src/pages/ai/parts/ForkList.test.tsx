// The AI page's list of unconfirmed forks: every row links the question that explains it, since that question stands on no screen.
import type * as CoreMod from '@core';
import type { Target } from '@core';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  return { ...real, useCore: () => ({ ...real.useCore(), account: 'acc' }) };
});
import { provideForkList } from '@kit/agent/forkList';
import type { ForkRowView } from '@kit';
import fork from '@kit/agent/ForkPending.strings.en.json';
import { ForkList } from './ForkList';

afterEach(() => { cleanup(); provideForkList(null); });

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
