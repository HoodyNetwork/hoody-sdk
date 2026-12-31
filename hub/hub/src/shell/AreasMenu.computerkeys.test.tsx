// The keys on a computer's row in the left menu find the row's parts beside its link: Right and Left open and close it, so does ".",
// and the menu key presses its three dots.
// drawn: the keys look for a row's parts in the elements around its link, so only the drawn menu can show that they are found
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { quick } from '@kit/quick/ask';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellData } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const page = (id: string, title: string) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label: title } }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('computers', 'Computers'), page('files', 'Files')];
// More than a few, so that none stands open from the start.
const computers = ['atlas', 'borealis', 'cedar', 'dune', 'ember'].map((name, i) => ({ id: `6a00000000000000000000a${i}`, name, running: true, state: 'running' }));

async function show() {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers, computerId: computers[0]!.id } as unknown as ShellData}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
const press = (key: string, more = {}) => fireEvent.keyDown(document.activeElement as Element, { key, ...more });
const rowOf = async (name: string) => waitFor(() => {
  const at = [...document.querySelectorAll<HTMLElement>('[data-column="panel"] a[data-row]')].find((x) => x.getAttribute('href')?.includes('sel=') && x.textContent?.includes(name));
  expect(at).toBeDefined();
  return at!;
});
const isOpen = (name: string) => screen.getByRole('button', { name: `Parts of ${name}` }).getAttribute('aria-expanded');

beforeEach(() => { localStorage.clear(); Element.prototype.scrollIntoView = () => undefined; });
afterEach(() => { cleanup(); act(() => quick.clear()); });

it('Right opens a computer, Left closes it, "." does both, and the focus stays on its row', async () => {
  await show();
  const row = await rowOf('cedar');
  act(() => row.focus());
  expect(isOpen('cedar')).toBe('false');
  press('ArrowRight');
  expect(isOpen('cedar')).toBe('true');
  expect(row).toHaveFocus();
  press('ArrowLeft');
  expect(isOpen('cedar')).toBe('false');
  press('.');
  expect(isOpen('cedar')).toBe('true');
  expect(row).toHaveFocus();
});

it.each([['the menu key', 'ContextMenu', {}], ['Shift and F10', 'F10', { shiftKey: true }]])('%s opens the menu of the computer', async (_, key, more) => {
  await show();
  const row = await rowOf('cedar');
  act(() => row.focus());
  press(key, more);
  await waitFor(() => expect(quick.menu()?.name).toBe('cedar'));
});

it('Left on a part leads to its computer', async () => {
  await show();
  const row = await rowOf('cedar');
  act(() => row.focus());
  press('ArrowRight');
  const part = await waitFor(() => {
    const at = row.closest('li')?.querySelector<HTMLElement>('ul [data-row]');
    expect(at).toBeTruthy();
    return at!;
  });
  act(() => part.focus());
  press('ArrowLeft');
  expect(row).toHaveFocus();
});
