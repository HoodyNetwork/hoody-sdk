// The phone bar's More dot for unread items behind it is a count, not the AI waiting on you: it is drawn in
// a quiet color (`dotCount`), never the accent yellow of the Ask tab's waiting dot.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { NavCount, PageManifest } from '@kit/page';
import { AreasBar } from './AreasStrip';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import { render as renderInHub } from './menu.testkit';
import { PagesProvider } from './pageLinks';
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

  it('the count dot is a quiet blue, never the yellow of what waits', () => {
    const css = readFileSync(join(import.meta.dirname, 'BottomNav.module.css'), 'utf8');
    const fill = (rule: RegExp) => rule.exec(css)?.[1];
    expect(fill(/\n\.dot\.dotCount\s*\{\s*background:\s*([^;]+);/)).toBe('color-mix(in srgb, var(--hx-selected-bar) 70%, var(--hx-bg))');
    expect(fill(/\n\.dot\s*\{[^}]*?background:\s*([^;]+);/)).toBe('var(--list-wait-dot)');
  });

  it('on the bar of the menu with areas, unread mail is a plain muted number, no sign of something that waits', async () => {
    const pages = [page('mail', { total: 3 })];
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <PagesProvider pages={pages}><ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: 0 }}><AreasBar pages={pages} open={false} onOpen={() => undefined} /></ShellDataProvider></PagesProvider> }),
      history: createMemoryHistory({ initialEntries: ['/home'] }),
    });
    await act(async () => {
      renderInHub(<RouterProvider router={router} />);
      await router.load();
    });
    const more = await screen.findByRole('button', { name: 'Email, 3 unread' });
    expect(more.querySelector('[data-state]')).toBeNull();
    const count = [...more.querySelectorAll('[aria-hidden="true"]')].find((el) => el.textContent === '3');
    expect(count?.className).toMatch(/unread/);
    const css = readFileSync(join(import.meta.dirname, 'AreasMenu.module.css'), 'utf8');
    expect(css).toMatch(/\n\.unread\s*\{[^}]*\bcolor:\s*var\(--hx-muted\);/);
  });
});
