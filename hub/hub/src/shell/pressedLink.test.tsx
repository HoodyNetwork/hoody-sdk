// A pressed area marks itself before its page is asked for: the mark stands in a frame of its own, and the move comes right after it.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { AriaBridge } from '../app/pageRouter';
import { AreasBar } from './AreasStrip';
import { ShellDataProvider } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';

const page = (id: string, title: string) => ({ id, path: `/${id}`, title, strings: { [title]: title }, status: 'ready' }) as unknown as PageManifest;
const ALL = [page('home', 'Home'), page('ai', 'AI'), page('computers', 'Computers'), page('bots', 'Bots'), page('files', 'Files')];

async function show() {
  const Bar = () => (
    <AriaBridge>
      <PagesProvider pages={ALL}>
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: 0 }}>
          <AreasBar pages={ALL} open={false} onOpen={() => undefined} />
        </ShellDataProvider>
      </PagesProvider>
    </AriaBridge>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Bar }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  const steps: string[] = [];
  router.history.subscribe(() => steps.push(router.history.location.pathname));
  return { router, steps };
}
const area = (id: string) => document.querySelector<HTMLElement>(`[data-hub-tabbar] a[data-area="${id}"]`)!;
const settled = () => act(async () => { await new Promise((r) => setTimeout(r, 200)); });

it('the area pressed is marked in the press, and the address moves only after the next frame', async () => {
  const { router, steps } = await show();
  fireEvent.click(area('computers'));
  expect(area('computers')).toHaveAttribute('aria-current', 'page');
  expect(area('work')).not.toHaveAttribute('aria-current');
  expect(steps).toEqual([]);
  let inFrame: string[] | undefined;
  await act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => { inFrame = [...steps]; r(); })); });
  expect(inFrame).toEqual([]);
  await vi.waitFor(() => expect(router.history.location.pathname).toBe('/computers'));
  await settled();
  expect(area('computers')).toHaveAttribute('aria-current', 'page');
});

it('two presses within one frame are both made, in their order', async () => {
  const { steps } = await show();
  fireEvent.click(area('computers'));
  fireEvent.click(area('files'));
  expect(area('files')).toHaveAttribute('aria-current', 'page');
  await settled();
  expect(steps).toHaveLength(2);
  expect(steps[0]).toBe('/computers');
  expect(steps[1]).toContain('/files');
});

it('a press that opens nothing here leaves the mark where it was', async () => {
  const { steps } = await show();
  const stop = (e: Event) => e.preventDefault();
  fireEvent.click(area('computers'), { ctrlKey: true });
  expect(area('computers')).not.toHaveAttribute('aria-current');
  // Held back by something else: the mark goes back by itself.
  area('computers').addEventListener('click', stop, { capture: true });
  fireEvent.click(area('computers'));
  await settled();
  expect(steps).toEqual([]);
  expect(area('computers')).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('navigation', { name: 'Quick navigation' })).toBeInTheDocument();
});
