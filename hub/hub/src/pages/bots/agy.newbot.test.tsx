// Vitest: New Bot's Runs on offers Antigravity on a fresh form (Hoody AI models chosen), from the computer's delegated status
// read, which runs whatever the choice: Antigravity never waits for Claude Code to be clicked first.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import mcStrings from '@kit/pickers/ModelChooser.strings.en.json';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { registerTargets, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { NewBotDrawer } from './parts/NewBotDrawer';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ enabled: [] as boolean[], data: undefined as unknown }));
vi.mock('./data', async (real) => ({
  ...(await real<typeof Data>()),
  useCreateBot: () =>
    ({ run: async () => ({ outcome: 'done' }), outcome: 'idle', running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined }) as unknown as Change<NewBotResult, NewBotVars>,
  useLeadCap: () => ({ cap: true, retry: () => undefined }),
  // Answers only when the drawer turns the read on, as the real query does.
  useClaudeSet: (_k: string | undefined, enabled: boolean) => {
    h.enabled.push(enabled);
    return { data: enabled ? h.data : undefined, isError: false, isPending: !enabled };
  },
}));

const atlas = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '', state: 'running', listState: 'ok', suspended: 0, hasMore: false } as unknown as Computer;

describe('New Bot: Antigravity on a fresh form', () => {
  it('the model chooser lists Antigravity before Claude Code is picked', async () => {
    h.enabled = [];
    h.data = { state: 'ready', models: [], agy: { state: 'ready', models: [], efforts: [] } };
    registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
    const ui = <NewBotDrawer open onClose={() => undefined} computers={[atlas]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
    const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
    const d = await screen.findByRole('dialog', { name: strings['newBot.title'] });
    expect(h.enabled).toContain(true);
    await userEvent.click(within(d).getByRole('button', { name: strings['newBot.model.changeName'] }));
    const chooser = await screen.findByRole('dialog', { name: strings['newBot.model.pick'] });
    expect(within(chooser).getByRole('radio', { name: mcStrings['mc.account.claude'] })).toBeInTheDocument();
    expect(within(chooser).getByRole('radio', { name: mcStrings['mc.account.antigravity'] })).toBeInTheDocument();
  });
});
