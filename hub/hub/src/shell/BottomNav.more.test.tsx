// The phone bar's More: a page behind More that counts unread items (its manifest navCount marked `unread`:
// Email's unread mail) lights a dot on More's icon, and More's name says there are unread items; no dot at 0, while the
// count is unknown, for a page that has its own tab, or for a count of things (the Board's programs: no `unread`).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { NavCount, PageManifest } from '@kit/page';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import strings from './strings.en.json';

const page = (id: string, title: string, count?: NavCount | null, unread = true) =>
  ({
    id,
    path: `/${id}`,
    title,
    strings: { [title]: title, l_one: '{{name}}, {{count}} item', l_other: '{{name}}, {{count}} items', t_one: '{{count}} item', t_other: '{{count}} items' },
    status: 'ready',
    ...(count !== undefined ? { navCount: { load: async () => ({ default: () => count }), label: 'l', tip: 't', ...(unread ? { unread: true } : {}) } } : {}),
  }) as unknown as PageManifest;

async function show(pages: readonly PageManifest[]) {
  const Component = () => (
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: 0 }}>
      <BottomNav pages={pages} onMore={() => undefined} moreOpen={false} />
    </ShellDataProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const more = () => screen.getByRole('button', { expanded: false });
const dot = () => more().querySelector('[aria-hidden="true"]:not(svg)');

afterEach(cleanup);

describe('BottomNav More', () => {
  it('a page behind More with unread items: a dot on More, and its name says so', async () => {
    await show([page('home', 'Home'), page('mail', 'Email', { total: 3 })]);
    await screen.findByRole('button', { name: strings['bottom.moreUnread'] });
    expect(more()).toHaveTextContent(/^More$/);
    expect(dot()).not.toBeNull();
  });

  it.each([
    ['at 0', { total: 0 }],
    ['while unknown', null],
  ] as const)('no dot %s', async (_, count) => {
    await show([page('home', 'Home'), page('mail', 'Email', count)]);
    await act(async () => { await Promise.resolve(); });
    expect(more()).not.toHaveAttribute('aria-label');
    expect(dot()).toBeNull();
  });

  it('a Board with programs and no unread items: no dot, and More keeps its plain name', async () => {
    await show([page('home', 'Home'), page('board', 'Board', { total: 7 }, false), page('mail', 'Email', { total: 0 })]);
    // Long enough for both readers to load and report (a count that lights More shows within one task).
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(more()).not.toHaveAttribute('aria-label');
    expect(dot()).toBeNull();
  });

  it('a Board with programs beside Email with unread mail: the dot is Email\'s', async () => {
    await show([page('home', 'Home'), page('board', 'Board', { total: 7 }, false), page('mail', 'Email', { total: 2 })]);
    await screen.findByRole('button', { name: strings['bottom.moreUnread'] });
    expect(dot()).not.toBeNull();
  });

  it('a page with its own tab does not light More', async () => {
    await show([page('home', 'Home'), page('bots', 'Bots', { total: 2 })]);
    await act(async () => { await Promise.resolve(); });
    expect(more()).not.toHaveAttribute('aria-label');
    expect(dot()).toBeNull();
  });
});
