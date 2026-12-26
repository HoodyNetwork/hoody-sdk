// New Bot, the list of all models: browser or phone Back is the list's own Back, as Escape is. The form comes back with what was
// typed, and the next Back asks "Discard changes?" as any typed form does. With nothing typed, Back leaves as before.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createBrowserHistory, createRootRoute, createRouter, RouterProvider, useRouterState } from '@tanstack/react-router';
import { act, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import kitStrings from '@kit/overlays/strings.en.json';
import pickStrings from '@kit/pickers/ModelPick.strings.en.json';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { registerTargets, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { NewBotDrawer } from './parts/NewBotDrawer';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ create: undefined as unknown }));
vi.mock('./data', async (real) => ({ ...(await real<typeof Data>()), useCreateBot: () => h.create }));

const atlas: Computer = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false };
const create = {
  run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as Change<NewBotResult, NewBotVars>;

function Bots() {
  const search = useRouterState({ select: (s) => s.location.search as { drawer?: string } });
  return <NewBotDrawer open={search.drawer === 'new'} onClose={() => undefined} computers={[atlas]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
}
async function mount() {
  h.create = create;
  registerTargets([{ id: atlas.id, project_id: 'p-1', server_name: atlas.server }]);
  window.history.replaceState(null, '', '/bots');
  const router = createRouter({ routeTree: createRootRoute({ component: Bots }), history: createBrowserHistory() });
  await act(async () => { render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>); await router.load(); });
  await act(async () => { await router.navigate({ to: '/bots' as never, search: { drawer: 'new' } as never }); });
  return screen.findByRole('dialog', { name: strings['newBot.title'] });
}
const back = async () => {
  await act(async () => { window.history.back(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
};
const nameBox = (d: HTMLElement) => within(d).getByRole('textbox', { name: strings['newBot.name'] });
const toList = async (d: HTMLElement) => {
  await userEvent.click(await within(d).findByRole('button', { name: pickStrings['row.more'] }, { timeout: 8000 }));
  await screen.findByRole('dialog', { name: strings['newBot.model.pick'] });
};

describe('New Bot: Back in the list of all models', () => {
  it('with a typed name goes back to the form, and the next Back asks first', async () => {
    const d = await mount();
    await userEvent.clear(nameBox(d));
    await userEvent.type(nameBox(d), 'quiet-heron');
    await toList(d);
    await back();
    const form = await screen.findByRole('dialog', { name: strings['newBot.title'] });
    expect(nameBox(form)).toHaveValue('quiet-heron');
    expect(within(form).queryByText(kitStrings.discardAsk)).toBeNull();
    await back();
    expect(await within(form).findByText(kitStrings.discardAsk)).toBeInTheDocument();
    expect(nameBox(form)).toHaveValue('quiet-heron');
  });

  it('with nothing typed leaves at once', async () => {
    await toList(await mount());
    await back();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.location.search).toBe('');
  });
});
