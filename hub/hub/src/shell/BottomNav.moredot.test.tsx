// The phone bar's More dot for unread items behind it is a count, not the AI waiting on you: it is drawn in
// the muted grey (`dotCount`), never the accent yellow of the Ask tab's waiting dot.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { NavCount, PageManifest } from '@kit/page';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import strings from './strings.en.json';

const page = (id: string, count: NavCount) =>
  ({
    id, path: `/${id}`, title: id, status: 'ready',
    strings: { [id]: id, l_one: '{{name}}, {{count}} item', l_other: '{{name}}, {{count}} items', t_one: '{{count}} item', t_other: '{{count}} items' },
    navCount: { load: async () => ({ default: () => count }), label: 'l', tip: 't', unread: true },
  }) as unknown as PageManifest;

afterEach(cleanup);

describe('BottomNav More dot', () => {
  it('unread mail behind More: the dot is the muted count dot', async () => {
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: 0 }}><BottomNav pages={[page('mail', { total: 3 })]} onMore={() => undefined} moreOpen={false} /></ShellDataProvider> }),
      history: createMemoryHistory({ initialEntries: ['/home'] }),
    });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const more = await screen.findByRole('button', { name: strings['bottom.moreUnread'] });
    const dot = more.querySelector('[aria-hidden="true"]:not(svg)');
    expect(dot).not.toBeNull();
    expect(dot!.className).toMatch(/dotCount/);
  });

  it('the count dot is the muted grey', () => {
    const css = readFileSync(join(import.meta.dirname, 'BottomNav.module.css'), 'utf8');
    expect(css).toMatch(/\.dot\.dotCount\s*\{\s*background:\s*var\(--hx-muted-fill\);/);
  });
});
