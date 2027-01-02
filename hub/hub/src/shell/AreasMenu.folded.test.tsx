// Folded, the menu of an area lies over the page. It stays while something opened from it stands, also when the pointer lies still and the
// open menu alone makes the browser say that it left; and when it goes, what was opened from it is gone too.
// drawn: the menu stands outside the panel in the document and hides with it; only the drawn menu shows which of the two is left
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const page = (id: string, title: string, group = 'main') =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready', nav: { group, order: 0, icon: 'apps', label: title } }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('ai', 'AI'), page('feed', 'Feed'), page('account', 'Account', 'account'), page('support', 'Support', 'help')];

let fold: (on: boolean) => void = () => undefined;
async function show(at = '/ai') {
  const Component = () => {
    const [folded, setFolded] = useState(true);
    fold = setFolded;
    return (
      <PagesProvider pages={PAGES}>
        <ShellDataProvider value={{ realms: [{ id: 'r1', name: 'Lab' }], realmId: 'all', computers: [] }}>
          <Sidebar pages={PAGES} collapsed={folded} onToggleCollapsed={() => {}} onNavigate={() => {}} />
          <main>The page</main>
        </ShellDataProvider>
      </PagesProvider>
    );
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return router;
}
const nav = () => document.querySelector('nav[data-areas]') as HTMLElement;
const sign = (id: string) => document.querySelector<HTMLElement>(`[data-column="strip"] [data-area="${id}"]`) as HTMLElement;
const panel = () => document.querySelector('[data-column="panel"]');
/** In the document at all: a menu left behind with its hidden panel is not seen by role. */
const menus = () => document.querySelectorAll('[role="menu"]').length;
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
/** What the browser tells when the pointer goes from one element to another, for React and for the element itself. */
const enters = (at: Element) => { fireEvent.pointerOver(at, { pointerType: 'mouse' }); fireEvent.pointerEnter(nav(), { pointerType: 'mouse' }); };
const leaves = (from: Element) => { fireEvent.pointerOut(from, { pointerType: 'mouse', relatedTarget: document.body }); fireEvent.pointerLeave(nav(), { pointerType: 'mouse', relatedTarget: document.body }); };

/** The panel of Account with the menu of its first row that has one, as the keyboard or the mouse opens it. */
async function withMenu() {
  await show();
  act(() => sign('account').focus());
  fireEvent.keyDown(sign('account'), { key: 'ArrowRight' });
  await waitFor(() => expect(panel()).not.toBeNull());
  const realms = await screen.findByRole('button', { name: /^Realms/ });
  if (realms.getAttribute('aria-expanded') !== 'true') fireEvent.click(realms);
  const dots = await waitFor(() => {
    const at = panel()!.querySelector<HTMLElement>('[data-more] button');
    expect(at).not.toBeNull();
    return at!;
  });
  fireEvent.pointerDown(dots, { pointerType: 'mouse' });
  fireEvent.click(dots);
  await screen.findByRole('menu');
  return dots;
}

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); localStorage.clear(); Element.prototype.scrollIntoView = () => undefined; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('stays while the menu of one of its rows is open, though the browser says that the pointer left', async () => {
  const dots = await withMenu();
  enters(dots);
  leaves(dots);
  await wait(600);
  expect(panel()).not.toBeNull();
  expect(screen.getByRole('menu')).toBeInTheDocument();
  // The menu closes while the pointer is elsewhere: now the panel goes as well, after its usual moment.
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  expect(panel()).not.toBeNull();
  await waitFor(() => expect(panel()).toBeNull(), { timeout: 1500 });
});

it('takes the open menu along when it goes, and comes back without it', async () => {
  await withMenu();
  act(() => fold(false));
  await waitFor(() => expect(menus()).toBe(0));
  act(() => fold(true));
  act(() => sign('account').focus());
  fireEvent.keyDown(sign('account'), { key: 'ArrowRight' });
  await waitFor(() => expect(panel()).not.toBeNull());
  await wait(100);
  expect(menus()).toBe(0);
  expect(panel()!.querySelector('[data-more] [aria-expanded="true"]')).toBeNull();
});

it('a press on the page closes both, and nothing of the menu is left in the document', async () => {
  await withMenu();
  fireEvent.pointerDown(document.body, { pointerType: 'mouse', clientX: 900, clientY: 700 });
  await waitFor(() => expect(panel()).toBeNull());
  await waitFor(() => expect(menus()).toBe(0));
});

it('by the keyboard: Escape closes the menu, the next one the panel, and the focus is on the sign', async () => {
  await withMenu();
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  // Nobody's pointer was here: it waits for a word.
  await wait(600);
  expect(panel()).not.toBeNull();
  fireEvent.keyDown(panel()!.querySelector('[data-row]')!, { key: 'Escape' });
  expect(panel()).toBeNull();
  expect(sign('account')).toHaveFocus();
});

it('another sign under the pointer does not swap the panel under an open menu', async () => {
  const dots = await withMenu();
  const name = panel()!.querySelector('[role="heading"]')!.textContent;
  enters(dots);
  fireEvent.pointerEnter(sign('work'), { pointerType: 'mouse' });
  fireEvent.pointerOver(sign('work'), { pointerType: 'mouse' });
  await wait(500);
  expect(panel()!.querySelector('[role="heading"]')).toHaveTextContent(name!);
  expect(screen.getByRole('menu')).toBeInTheDocument();
});

it('goes after 300 ms when nothing is open, and not when the pointer is back in time', async () => {
  await show();
  act(() => sign('account').focus());
  fireEvent.keyDown(sign('account'), { key: 'ArrowRight' });
  await waitFor(() => expect(panel()).not.toBeNull());
  const row = panel()!.querySelector('[data-row]')!;
  enters(row); leaves(row);
  await wait(150);
  enters(row);
  await wait(500);
  expect(panel()).not.toBeNull();
  leaves(row);
  await waitFor(() => expect(panel()).toBeNull(), { timeout: 1500 });
});

it('a drag whose end nobody tells does not keep the panel, nor stop the signs', async () => {
  await show();
  act(() => sign('account').focus());
  fireEvent.keyDown(sign('account'), { key: 'ArrowRight' });
  await waitFor(() => expect(panel()).not.toBeNull());
  const row = panel()!.querySelector('[data-row]')!;
  enters(row);
  fireEvent.dragStart(row);
  leaves(row);
  // Another window in front is no end, nor a last move with the button down: the person still holds the row.
  fireEvent.blur(window);
  fireEvent.pointerOver(document.querySelector('main')!, { pointerType: 'mouse', buttons: 1 });
  await wait(500);
  expect(panel()).not.toBeNull();
  // Let go over nothing: the next the page hears is the pointer over one of its parts.
  fireEvent.pointerOver(document.querySelector('main')!, { pointerType: 'mouse' });
  await waitFor(() => expect(panel()).toBeNull(), { timeout: 1500 });
  enters(sign('account'));
  fireEvent.pointerEnter(sign('account'), { pointerType: 'mouse' });
  await waitFor(() => expect(panel()).not.toBeNull(), { timeout: 1500 });
  // Or the next is a key.
  fireEvent.dragStart(panel()!.querySelector('[data-row]')!);
  fireEvent.keyDown(sign('account'), { key: 'Escape' });
  expect(panel()).toBeNull();
});

it('a field of the page keeps its Escape while the panel lies over it', async () => {
  await show();
  act(() => sign('account').focus());
  fireEvent.keyDown(sign('account'), { key: 'ArrowRight' });
  await waitFor(() => expect(panel()).not.toBeNull());
  await wait(50);
  const field = document.createElement('input');
  document.querySelector('main')!.append(field);
  const own = (e: Event) => e.preventDefault();
  field.addEventListener('keydown', own);
  act(() => field.focus());
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(panel()).not.toBeNull();
  // Nothing of its own to close any more: now it is the panel's, and the focus stays where the person types.
  // The press is used up with it, so the page behind (keys.ts, on the window) does not answer it too.
  field.removeEventListener('keydown', own);
  expect(fireEvent.keyDown(field, { key: 'Escape' })).toBe(false);
  expect(panel()).toBeNull();
  expect(field).toHaveFocus();
});
