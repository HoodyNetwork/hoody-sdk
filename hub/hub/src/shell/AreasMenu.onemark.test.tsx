// A page of all computers has a row of its own and one under the opened computer: the open page is marked once.
// drawn: the mark is handed over between two parts of the menu, so only the drawn menu can show it
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { computerSel } from '@core';
import { ShellDataProvider, type ShellData } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const page = (id: string, title: string) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label: title } }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('computers', 'Computers'), page('files', 'Files'), page('scripts', 'Scripts')];
// So few that the computer in use stands open from the start.
const computers = ['atlas', 'borealis'].map((name, i) => ({ id: `6a00000000000000000000a${i}`, name, running: true, state: 'running' }));

async function show(path: string) {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers, computerId: computers[0]!.id } as unknown as ShellData}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  return router;
}
const marked = () => [...document.querySelectorAll<HTMLElement>('[data-column="panel"] [aria-current="page"]')].map((x) => x.getAttribute('href'));

const seen = vi.fn();
beforeEach(() => { localStorage.clear(); seen.mockClear(); Element.prototype.scrollIntoView = function (this: Element) { seen(this.getAttribute('href')); }; });
afterEach(cleanup);

it('the scripts of one computer: only its own row is marked', async () => {
  const path = '/scripts?computer=' + encodeURIComponent(computerSel(computers[0]!));
  await show(path);
  await waitFor(() => expect(marked()).toEqual([path]));
});

it('the scripts of all computers: only the general row is marked', async () => {
  await show('/scripts');
  await waitFor(() => expect(marked()).toEqual(['/scripts']));
});

it('the mark moves to the general row when the computer is closed: whoever pressed is not scrolled away', async () => {
  const path = '/scripts?computer=' + encodeURIComponent(computerSel(computers[0]!));
  await show(path);
  await waitFor(() => expect(marked()).toEqual([path]));
  // The menu looks for its open row just before the next picture.
  const frame = () => act(async () => { await new Promise((r) => requestAnimationFrame(r)); });
  await frame();
  const arrow = screen.getByRole('button', { name: 'Parts of atlas' });
  fireEvent.pointerDown(arrow);
  seen.mockClear();
  fireEvent.click(arrow);
  await waitFor(() => expect(marked()).toEqual(['/scripts']));
  await frame();
  expect(seen).not.toHaveBeenCalled();
});

it('another parameter of the same page marks another row: it comes into view, also after a press in the menu', async () => {
  const router = await show('/scripts');
  await waitFor(() => expect(marked()).toEqual(['/scripts']));
  // The menu remembers a closed computer for as long as it lives, so this one is opened here.
  const arrow = screen.getByRole('button', { name: 'Parts of atlas' });
  if (arrow.getAttribute('aria-expanded') !== 'true') fireEvent.click(arrow);
  fireEvent.pointerDown(document.querySelector('[data-column="panel"] [aria-current="page"]')!);
  seen.mockClear();
  const sel = computerSel(computers[0]!);
  await act(async () => { await router.navigate({ to: '/scripts', search: { computer: sel } } as never); });
  await waitFor(() => expect(marked()).toEqual(['/scripts?computer=' + encodeURIComponent(sel)]));
  await waitFor(() => expect(seen).toHaveBeenCalledWith('/scripts?computer=' + encodeURIComponent(sel)));
});
