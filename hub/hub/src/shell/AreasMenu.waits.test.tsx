// What waits for the person in the menu of AI & Bots: To-dos carries its own number, the sign in the strip says what its number
// counts (Bots and chats, not the to-dos), and the two filters say what a Bot and an agent are.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { render } from './menu.testkit';
import { ShellDataProvider, type ShellData } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';
import things from './areasThings.strings.en.json';

const count = vi.hoisted(() => ({ total: 2, asked: 0 }));
vi.mock('../pages/ai/menu/todoCount', () => ({ default: () => { count.asked++; return { total: count.total }; } }));
// Two Feeds ask something, as after the overview has read them.
vi.mock('./feedAsks', async (load) => ({ ...(await load<object>()), useFeedAsks: () => 2 }));
vi.mock('../pages/ai/menu', () => ({ ChatsMenu: () => null }));

const page = (id: string, title: string) =>
  ({ id, path: `/${id}`, title, strings: { [title]: title }, load: async () => ({ default: () => null }), status: 'ready', nav: { group: 'main', order: 0, icon: 'apps', label: title } }) as unknown as PageManifest;
const PAGES = [page('home', 'Home'), page('ai', 'AI'), page('bots', 'Bots')];

async function show(data: Partial<ShellData> = {}) {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], ...data }}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/ai/models'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
/** Its tip, as somebody at the keyboard gets it. */
async function tipOf(el: HTMLElement) {
  await userEvent.keyboard('{Shift}');
  act(() => el.focus());
  return screen.findByRole('tooltip');
}

beforeEach(() => { localStorage.clear(); count.total = 2; count.asked = 0; Element.prototype.scrollIntoView = () => {}; });
afterEach(cleanup);

it('To-dos shows how many wait, and says it', async () => {
  await show();
  expect(await screen.findByRole('link', { name: 'To-dos, 2 things wait for you' })).toHaveTextContent(/^To-dos2$/);
});

it('nothing waits: no number and no lamp', async () => {
  count.total = 0;
  await show();
  await waitFor(() => expect(count.asked).toBeGreaterThan(0));
  const row = screen.getByRole('link', { name: 'To-dos' });
  expect(row).toHaveTextContent(/^To-dos$/);
  expect(row.querySelector('[data-state]')).toBeNull();
});

it('the tip of AI & Bots says what its number counts, without the to-dos', async () => {
  await show({ botsWaiting: 3 });
  const sign = document.querySelector<HTMLElement>('[data-column="strip"] [data-area="work"]') as HTMLElement;
  expect(await tipOf(sign)).toHaveTextContent('3 chats and Bots wait for you');
});

it('what a Feed asks, known only once the overview has read it, does not change the number', async () => {
  await show({ botsWaiting: 3 });
  expect(screen.getByRole('link', { name: 'AI & Bots, 3 things wait for you' })).toBeInTheDocument();
});

it('Bots and Agents say what they are', async () => {
  await show();
  const filters = within(screen.getByRole('group', { name: things.show }));
  expect(await tipOf(filters.getByRole('button', { name: 'Bots' }))).toHaveTextContent(things['show.bots.tip']);
  act(() => (document.activeElement as HTMLElement).blur());
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  expect(await tipOf(filters.getByRole('button', { name: 'Agents' }))).toHaveTextContent(things['show.agents.tip']);
});
