// The account icon at the end of the bar opens the person's one menu (account/PersonMenu.tsx): what is in it, in which group, and where each
// row leads. What stands beside the icon in the wide bar (Connect, the bell) is not in it a second time. That the browser's own focus goes
// into the menu and back is proven in a browser: account.resize.spec.ts.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@app/fixtures';
import { PageTilesProvider } from '@app/pageTile';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellData } from '../context';
import { render } from '../menu.testkit';
import { PagesProvider } from '../pageLinks';
import { Bar } from './Bar';

let width = 1440;
const media = new Set<() => void>(), sizes = new Set<() => void>();
vi.stubGlobal('matchMedia', (q: string) => {
  const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
  return {
    get matches() { return m ? (m[1] === '<' ? width < Number(m[2]) : width >= Number(m[2])) : false; },
    media: q, addEventListener: (_: string, f: () => void) => media.add(f), removeEventListener: (_: string, f: () => void) => media.delete(f),
    addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  };
});
vi.stubGlobal('ResizeObserver', class {
  private readonly run: () => void;
  constructor(f: (e: unknown[]) => void) { this.run = () => f([]); }
  observe() { sizes.add(this.run); }
  unobserve() {}
  disconnect() { sizes.delete(this.run); }
});
/** The window gets another width: the media queries and what watches a size hear of it. */
const resize = (to: number) => act(() => { width = to; for (const f of [...media, ...sizes]) f(); });
const page = (id: string) => ({ id, path: `/${id}`, title: id, strings: { [id]: id }, load: async () => ({ default: () => null }), status: 'ready' }) as unknown as PageManifest;
const support = { ...page('support'), navCount: { load: async () => ({ default: () => ({ total: 2 }) }), label: 'support', tip: 'support', unread: true } } as unknown as PageManifest;
const PAGES = [...['home', 'board', 'account', 'billing', 'keys', 'api', 'ai', 'notifications', 'referrals', 'guide'].map(page), support];
const signOut = vi.fn(), shortcuts = vi.fn();
const data = { realms: [], realmId: 'all', computers: [], account: { name: 'Ada', detail: 'ada@example.com' }, unread: 3, signOut } as unknown as ShellData;

async function show(at = 1440, path = '/home', pages = PAGES) {
  width = at;
  const Page = () => <PageTilesProvider pages={pages}><PagesProvider pages={pages}><ShellDataProvider value={data}><Bar onOpenPalette={() => {}} onOpenShortcuts={shortcuts} /></ShellDataProvider></PagesProvider></PageTilesProvider>;
  const router = createRouter({ routeTree: createRootRoute({ component: Page, notFoundComponent: () => null }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return router;
}
const button = () => screen.getByRole('button', { name: 'Account menu' });
// What is in the menu loads when it is first wanted.
const open = async () => { await userEvent.click(button()); return within(await screen.findByRole('menu', { name: 'Account menu' }, { timeout: 5000 })); };
const names = (group: string) => [...screen.getByRole('group', { name: group }).querySelectorAll('[role^="menuitem"]')].map((r) => r.getAttribute('aria-label') ?? r.querySelector('span')?.textContent);
const link = (name: string | RegExp) => screen.getByRole('menuitem', { name });

beforeEach(() => { localStorage.clear(); signOut.mockClear(); shortcuts.mockClear(); });
afterEach(() => cleanup());

it('stands in named groups, and has nothing of the wide bar twice', async () => {
  await show();
  expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
  const menu = await open();
  expect(screen.getByText('ada@example.com')).toBeInTheDocument();
  expect(names('Your account')).toEqual(['Account settings', 'Billing']);
  expect(names('This Hub')).toEqual(['Light', 'Dark', 'System']);
  expect(names('Developers')).toEqual(['keys', 'api', 'SDK', 'AI accounts']);
  expect(names('Help').slice(0, 2)).toEqual(['Docs', 'guide']);
  expect(names('Hoody')).toEqual(["What's new", 'Hoody on X', 'referrals']);
  for (const w of ['Look', 'Language: English', 'Put this page on the Board', 'Sign out']) expect(menu.getByRole('menuitem', { name: w })).toBeInTheDocument();
  expect(menu.getByRole('menuitemcheckbox', { name: 'Performance mode' })).toBeInTheDocument();
  for (const w of [/^notifications/, 'Ways to connect', 'Use your own GitHub account']) expect(menu.queryByRole('menuitem', { name: w })).toBeNull();
});

it('has the GitHub row exactly while the bar has dropped its mark, also when that changes with the menu open', async () => {
  await show();
  // As the bar's own style file does it in a browser, at a container width this DOM does not measure.
  const narrow = document.head.appendChild(document.createElement('style'));
  narrow.textContent = '[data-bar-github] { display: none; }';
  await open();
  expect(names('Hoody'), 'no mark as it opens').toContain('Hoody SDK on GitHub');
  narrow.textContent = '';
  resize(1300);
  expect(names('Hoody'), 'the mark is back').not.toContain('Hoody SDK on GitHub');
  narrow.textContent = '[data-bar-github] { display: none; }';
  resize(1000);
  await waitFor(() => expect(names('Hoody'), 'gone again').toContain('Hoody SDK on GitHub'));
  narrow.remove();
});

it('leads to the documentation and to what is new outside the Hub, in a new tab', async () => {
  await show(390);
  await open();
  for (const [name, href] of [['Docs', 'https://docs.hoody.com'], ["What's new", 'https://hoody.com/changelog/'], ['Hoody SDK on GitHub', 'https://github.com/HoodyNetwork/hoody-sdk']] as const) {
    expect(link(name)).toHaveAttribute('href', href);
    expect(link(name)).toHaveAttribute('target', '_blank');
  }
  expect(link('AI accounts')).toHaveAttribute('href', '/ai/models?section=accounts');
  expect(link('Billing')).not.toHaveAttribute('target');
});

for (const at of [1440, 390]) {
  it(`leads to the SDK's repository, and saves the Hub as one file from the end of the last line, at ${at}`, async () => {
    document.documentElement.setAttribute('data-hub-file', '1');
    try {
      await show(at);
      await open();
      expect(link('SDK')).toHaveAttribute('href', 'https://github.com/HoodyNetwork/hoody-sdk');
      expect(link('SDK')).toHaveAttribute('target', '_blank');
      expect(names('Leave')).toEqual(['Sign out', 'Download Hub (.html)']);
      const file = link('Download Hub (.html)');
      expect(file).toHaveAttribute('href', '/auth/hoody-hub.html');
      expect(file).toHaveAttribute('download', 'hoody-hub.html');
      expect(file).not.toHaveAttribute('target');
    } finally { document.documentElement.removeAttribute('data-hub-file'); }
  });
}

it('offers no file where this Hoody has none, or where the Hub is that file', async () => {
  await show();
  await open();
  expect(names('Leave')).toEqual(['Sign out']);
});

it('says how many answers of Support are unread', async () => {
  await show();
  await open();
  await waitFor(() => expect(link('support 2 unread')).toHaveAttribute('href', '/support'));
});

it('changes light and dark and the look at once, and stays open for the next try', async () => {
  await show();
  const menu = await open();
  await userEvent.click(menu.getByRole('menuitemradio', { name: 'Dark' }));
  expect(menu.getByRole('menuitemradio', { name: 'Dark' })).toBeChecked();
  await userEvent.click(menu.getByRole('menuitemradio', { name: 'Ink' }));
  expect(menu.getByRole('menuitemradio', { name: 'Ink' })).toBeChecked();
  expect(localStorage.getItem('hub_look_v1')).toBe('ink');
  // The row above opens all of them. One that is not among the first takes the last place, so the present one is always seen.
  await userEvent.click(link('Look'));
  const all = within(await screen.findByRole('dialog', { name: 'Look of the Hub' }));
  await userEvent.click(all.getAllByRole('button').find((b) => b.getAttribute('aria-expanded') === 'false')!);
  await userEvent.click(all.getByRole('radio', { name: 'Paper' }));
  await userEvent.keyboard('{Escape}');
  const again = await open();
  expect(again.getByRole('menuitemradio', { name: 'Paper' })).toBeChecked();
});

it('a window that turns narrow or wide with the menu open keeps it open, with the rows of the bar it is in', async () => {
  await show();
  await open();
  resize(700);
  for (const w of [/^notifications/, 'Ways to connect', 'Use your own GitHub account']) expect(link(w)).toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: 'Put this page on the Board' })).toBeNull();
  resize(1440);
  expect(screen.queryByRole('menuitem', { name: 'Ways to connect' })).toBeNull();
  expect(link('Put this page on the Board')).toBeInTheDocument();
});

it('puts the open page on the Board, the place as it is with its filter', async () => {
  const router = await show(1440, '/keys?q=ci');
  await open();
  await userEvent.click(link('Put this page on the Board'));
  expect(router.state.location.pathname).toBe('/board');
  const at = new URLSearchParams(router.state.location.searchStr);
  expect(at.get('tile')).toBe('/keys?q=ci');
  expect(at.get('label')).toBe('keys');
});

it('Down reaches every row in reading order and comes round, Up goes back, also where a column ends', async () => {
  await show();
  const menu = await open();
  const rows = [...document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')];
  // Drawn as two columns: from Developers on, the rows stand higher again than those before.
  const second = rows.indexOf(menu.getByRole('menuitem', { name: 'keys' }));
  rows.forEach((row, i) => { row.getBoundingClientRect = () => { const [x, y] = i < second ? [0, i * 32] : [300, (i - second) * 32]; return { left: x, right: x + 280, top: y, bottom: y + 32, width: 280, height: 32, x, y, toJSON: () => '' }; }; });
  act(() => rows[0]!.focus());
  const way: Element[] = [];
  for (const _ of rows) { way.push(document.activeElement!); await userEvent.keyboard('{ArrowDown}'); }
  expect(way).toEqual(rows);
  expect(rows[0]).toHaveFocus();
  act(() => rows[second]!.focus());
  await userEvent.keyboard('{ArrowUp}');
  expect(rows[second - 1]).toHaveFocus();
  // Right and Left go across, to the row at the same height.
  act(() => rows[1]!.focus());
  await userEvent.keyboard('{ArrowRight}');
  expect(rows[second + 1]).toHaveFocus();
  await userEvent.keyboard('{ArrowLeft}');
  expect(rows[1]).toHaveFocus();
  // Nothing stands beside a row lower than the other column: the focus stays, it does not jump up.
  const last = rows[rows.length - 1]!;
  last.getBoundingClientRect = () => ({ left: 0, right: 280, top: 2000, bottom: 2032, width: 280, height: 32, x: 0, y: 2000, toJSON: () => '' });
  act(() => last.focus());
  await userEvent.keyboard('{ArrowRight}');
  expect(last).toHaveFocus();
});

it('has no such row without a Board', async () => {
  await show(1440, '/keys', PAGES.filter((p) => p.id !== 'board'));
  await open();
  expect(screen.queryByRole('menuitem', { name: 'Put this page on the Board' })).toBeNull();
});

it('a page this load does not serve has no row', async () => {
  await show(1440, '/home', [page('home')]);
  await open();
  expect(names('Help')).toEqual(['Docs', expect.stringContaining('Keyboard shortcuts')]);
  for (const w of ['Billing', 'Account settings', 'keys', 'support', 'guide', 'AI accounts']) expect(screen.queryByRole('menuitem', { name: w })).toBeNull();
});

it('opens with the keys, closes on Escape with the focus on the icon, opens the shortcuts and signs out', async () => {
  await show();
  act(() => button().focus());
  await userEvent.keyboard('{Enter}');
  await screen.findByRole('menu', { name: 'Account menu' }, { timeout: 5000 });
  // This DOM gives the opened menu no focus of its own, so it is put there: Escape has something to give back.
  act(() => screen.getAllByRole('menuitem')[0]!.focus());
  expect(document.activeElement?.closest('[role="menu"]')).toBe(screen.getByRole('menu'));
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('menu')).toBeNull();
  expect(button()).toHaveFocus();
  await open();
  await userEvent.click(link(/Keyboard shortcuts/));
  expect(shortcuts).toHaveBeenCalledTimes(1);
  await open();
  await userEvent.click(link('Sign out'));
  expect(signOut).toHaveBeenCalledTimes(1);
});
