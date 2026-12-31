// The left menu: the arrows pass over hidden rows and go through a list that the page draws in the panel itself (Notes), the open
// row comes into view until the person scrolls, and a page's short word (BETA) stands at the foot too.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { render } from './menu.testkit';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const page = (id: string, title: string, group = 'main', tag = '') =>
  ({ id, path: `/${id}`, title, strings: { [title]: title, 'nav.tag': tag }, load: async () => ({ default: () => null }), status: 'ready',
    nav: { group, order: 0, icon: 'apps', label: title, ...(tag ? { tag: 'nav.tag' } : {}) } }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('notifications', 'Notifications'), page('ai', 'AI'), page('feed', 'Feed', 'main', 'BETA'), page('account', 'Account', 'account'), page('support', 'Support', 'help')];

/** A page with a list of its own in the menu's panel, as Notes has. */
function OwnList() {
  const [panel, setPanel] = useState<Element | null>(null);
  useEffect(() => setPanel(document.querySelector('[data-column="panel"]')), []);
  return panel && createPortal(<div data-own=""><button type="button" data-row="">First note</button><button type="button" data-row="">Second note</button></div>, panel);
}

async function show(at: string, ownList = false) {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
        {ownList && <OwnList />}
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [at] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await act(frame);
  return router;
}
/** The menu looks for its open row just before the next picture. */
const frame = async () => { await Promise.resolve(); await new Promise((r) => requestAnimationFrame(r)); };
const sign = (id: string) => document.querySelector<HTMLElement>(`[data-column="strip"] [data-area="${id}"]`) as HTMLElement;
const panel = () => document.querySelector('[data-column="panel"] [data-menu-list]') as Element;
const press = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key });

const seen = vi.fn();
beforeEach(() => {
  localStorage.clear();
  seen.mockClear();
  Element.prototype.scrollIntoView = function (this: Element) { seen(this.textContent); };
});
afterEach(() => {
  cleanup();
  delete (HTMLElement.prototype as { checkVisibility?: unknown }).checkVisibility;
});

it('arrow right passes over the hidden rows into the list the page draws, and the arrows go through it', async () => {
  // Only the page's own list is drawn; the menu's rows stand hidden behind it.
  HTMLElement.prototype.checkVisibility = function (this: HTMLElement) { return !this.closest('[data-column="panel"]') || !!this.closest('[data-own]'); };
  await show('/support', true);
  await screen.findByRole('button', { name: 'First note' });
  act(() => sign('account').focus());
  press('ArrowRight');
  await waitFor(() => expect(document.activeElement).toHaveTextContent('First note'));
  press('ArrowDown');
  expect(document.activeElement).toHaveTextContent('Second note');
  press('ArrowUp');
  expect(document.activeElement).toHaveTextContent('First note');
  press('ArrowLeft');
  expect(document.activeElement).toBe(sign('account'));
});

it('the open row comes into view, and no more once the person scrolls', async () => {
  await show('/support');
  expect(seen).toHaveBeenCalled();
  expect(seen.mock.calls.every(([text]) => String(text).startsWith('Support'))).toBe(true);
  const box = panel();
  fireEvent.wheel(box);
  seen.mockClear();
  await later(box);
  expect(seen).not.toHaveBeenCalled();
});

const later = (box: Element) => act(async () => { box.append(document.createElement('p')); await frame(); });

it('looks once for all that changed until the next picture, and never in the middle of a press', async () => {
  await show('/support');
  const box = panel(), asked = vi.fn(() => true);
  HTMLElement.prototype.checkVisibility = asked;
  seen.mockClear();
  await act(async () => {
    for (let i = 0; i < 3; i++) { box.append(document.createElement('p')); await Promise.resolve(); }
    expect(asked).not.toHaveBeenCalled();
    await frame();
  });
  expect(seen).toHaveBeenCalledTimes(1);
});

it.each([
  ['the mouse moves on the list', () => Object.assign(new Event('pointermove', { bubbles: true }), { pointerType: 'mouse' })],
  ['a finger or button goes down', () => new Event('pointerdown', { bubbles: true })],
  ['a finger drags the list', () => new Event('touchmove', { bubbles: true })],
  ['a key is pressed in it', () => new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })],
])('another page brings its row into view, and nothing scrolls any more once %s', async (_what, event) => {
  const router = await show('/account');
  seen.mockClear();
  await act(async () => { router.history.push('/support'); await router.load(); });
  await waitFor(() => expect(String(seen.mock.lastCall?.[0])).toMatch(/^Support/));
  const box = panel();
  seen.mockClear();
  await later(box);
  expect(seen).toHaveBeenCalled(); // rows that load late still count
  box.dispatchEvent(event());
  seen.mockClear();
  await later(box);
  expect(seen).not.toHaveBeenCalled();
});

it('nothing scrolls under a resting mouse; the row of the new page comes into view once it has left', async () => {
  const router = await show('/account');
  panel().dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' }));
  seen.mockClear();
  await act(async () => { router.history.push('/support'); await router.load(); });
  await waitFor(() => expect(document.querySelector('[data-column="panel"] [aria-current="page"]')).toHaveTextContent('Support'));
  await later(panel());
  expect(seen).not.toHaveBeenCalled();
  panel().dispatchEvent(Object.assign(new Event('pointerleave'), { pointerType: 'mouse' }));
  await act(frame);
  expect(seen).toHaveBeenCalledTimes(1);
});

it('"/" in the menu opens its search in place of the title; Escape closes it, and what was typed is there the next time', async () => {
  await show('/ai');
  const sign = () => screen.getByRole('button', { name: 'Search chats and Bots' });
  const field = () => screen.queryByRole('searchbox', { name: 'Search chats and Bots' });
  await waitFor(() => expect(sign()).toBeVisible());
  expect(field()).toBeNull();
  act(() => sign().focus());
  press('/');
  await waitFor(() => expect(field()).toHaveFocus());
  fireEvent.change(field()!, { target: { value: 'deploy' } });
  press('Escape');
  await waitFor(() => expect(sign()).toHaveFocus());
  fireEvent.click(sign());
  await waitFor(() => expect(field()).toHaveValue('deploy'));
});

it('Feed keeps its short word at the foot of AI & Bots', async () => {
  await show('/ai');
  const feed = await waitFor(() => {
    const row = [...document.querySelectorAll('[data-column="panel"] a[data-row]')].find((x) => x.getAttribute('href')?.endsWith('/feed'));
    expect(row).toBeTruthy();
    return row as Element;
  });
  expect(feed).toHaveTextContent('Feed');
  expect(feed).toHaveTextContent('BETA');
});

it('back on the row that was open before: it comes into view again', async () => {
  const router = await show('/support');
  fireEvent.wheel(panel());
  await act(async () => { router.history.push('/nowhere'); await router.load(); });
  seen.mockClear();
  await act(async () => { router.history.push('/support'); await router.load(); });
  await waitFor(() => expect(String(seen.mock.lastCall?.[0])).toMatch(/^Support/));
});

it('a search that the address opened stays under the typing when it is emptied', async () => {
  await show('/ai?q=deploy');
  const field = () => screen.queryByRole('searchbox', { name: 'Search chats and Bots' });
  await waitFor(() => expect(field()).toHaveValue('deploy'));
  act(() => field()!.focus());
  fireEvent.change(field()!, { target: { value: '' } });
  await waitFor(() => expect(field()).toHaveValue(''));
  expect(field()).toHaveFocus();
});
