// Vitest: the New Bot drawer's steps: the kit Track appears only once creation runs, never
// over the empty form. Running, the Bot step waits; an unanswered create cannot tell; a stop names where it stopped (a failed step
// needs the person); a step the person left out (no link) reads skipped. Rows only: no step opens a body here.
// And the name it says once the Bot is made: the Bot's own, from the answer, also after the list came back with the new Bot in it.
// While a create runs, or may have gone through, the form does not go on to another name by itself.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, within } from '@app/testing';
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { registerTargets, type BotRow, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { botIdFromName } from './logic';
import { NewBotDrawer } from './parts/NewBotDrawer';
import strings from './strings.en.json';

// The drawer takes its computer's create from data.ts (useCreateBot): these cases hand it the stub instead.
const h = vi.hoisted(() => ({ create: undefined as unknown }));
vi.mock('./data', async (real) => ({ ...(await real<typeof Data>()), useCreateBot: () => h.create }));

const atlas: Computer = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false } as Computer;
const changeOf = (outcome: string, data?: NewBotResult) =>
  ({ run: async () => ({ outcome }), outcome, data, code: undefined, details: undefined, idem: undefined, running: outcome === 'running', readBack: async () => true, dismiss: () => undefined, held: () => undefined, dismissShown: async () => true, reset: () => undefined }) as unknown as Change<NewBotResult, NewBotVars>;

const drawer = (bots: BotRow[]) =>
  <NewBotDrawer open onClose={() => undefined} computers={[atlas]} realms={[]} bots={bots} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
async function show(component: () => ReactNode) {
  registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}
async function mount(create: Change<NewBotResult, NewBotVars>) {
  h.create = create;
  const ui = drawer([]);
  await show(() => ui);
}

interface Now { outcome: string; data?: NewBotResult; bots?: readonly string[] }
/** The drawer, open; what it gives back sets the create's state and the Bots the list holds on Atlas. */
async function mountLive() {
  let set: (n: Now) => void = () => undefined;
  bootFixtureCore({ realm: 'all' });
  await show(function Page() {
    const [n, setN] = useState<Now>({ outcome: 'idle' });
    set = setN;
    h.create = changeOf(n.outcome, n.data);
    return drawer((n.bots ?? []).map((id) => ({ id, computerId: 'c1', realm: 'global' }) as BotRow));
  });
  return (n: Now) => act(async () => { set(n); await Promise.resolve(); });
}
const field = () => (screen.getByRole('textbox', { name: strings['newBot.name'] }) as HTMLInputElement).value;
const madeLine = (name: string) => strings['widget.nameOn'].replace('{{name}}', name).replace('{{computer}}', 'Atlas');
const track = () => screen.queryByRole('list', { name: strings['newBot.steps'] });
const stateOf = (id: string) => track()?.querySelector(`[data-step="${id}"]`)?.getAttribute('data-state');

describe('New Bot steps', () => {
  it('the empty form shows no steps', async () => {
    await mount(changeOf('idle'));
    expect(screen.getByRole('button', { name: strings['newBot.create'] })).toBeInTheDocument();
    expect(track()).toBeNull();
  });

  it('while creating, the steps show and the Bot step waits', async () => {
    await mount(changeOf('running'));
    expect(track()).not.toBeNull();
    expect(stateOf('bot')).toBe('wait');
  });

  it('an unanswered create cannot tell whether the Bot was made', async () => {
    await mount(changeOf('pending'));
    expect(stateOf('bot')).toBe('unknown');
  });

  it('done cleanly without a link: hides the step track and shows the created summary', async () => {
    await mount(changeOf('done', { state: 'done', botKey: 'c1~global~atlas', name: 'Atlas', link: null, secret: null }));
    expect(track()).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(strings['newBot.done']);
    expect(screen.queryByText(/helpers/i)).toBeNull();
  });

  it.each(['done', 'nolink'] as const)('an older agent that did not take the model for the helpers: said with the place to choose it (%s)', async (state) => {
    await mount(changeOf('done', { state, botKey: 'c1~global~atlas', name: 'Atlas', link: null, secret: null, helpersUnset: true }));
    expect(screen.getByText('Its helpers may cost AI credit. Choose their model in the Bot\'s Settings → Helpers.')).toBeVisible();
    expect(screen.getByRole('button', { name: strings['newBot.open'] })).toBeEnabled();
  });

  it('stopped after Bot creation without a link: shows only the Bot step done (none reads "to do")', async () => {
    await mount(changeOf('done', { state: 'runsignored', botKey: 'c1~global~atlas', name: 'Atlas', link: null, secret: null }));
    expect(stateOf('bot')).toBe('done');
    const t = track() as HTMLElement;
    expect(t.querySelectorAll('[data-step]')).toHaveLength(1);
    expect(within(t).queryAllByRole('button')).toHaveLength(0);
  });

  it('the link switch is locked while the create is unresolved, so the steps keep the choice it was sent with', async () => {
    await mount(changeOf('running'));
    expect(screen.getByRole('switch', { name: strings['newBot.link'] })).toBeDisabled();
  });

  it('an unanswered create keeps the link switch locked too', async () => {
    await mount(changeOf('pending'));
    expect(screen.getByRole('switch', { name: strings['newBot.link'] })).toBeDisabled();
  });
});

describe('New Bot: the name of the Bot that was made', () => {
  it('stays the Bot\'s own when the list comes back with it', async () => {
    const now = await mountLive();
    const name = field();
    expect(name).not.toBe('');
    const data: NewBotResult = { state: 'done', botKey: `c1~global~${botIdFromName(name)}`, name, link: null, secret: null };
    await now({ outcome: 'done', data });
    expect(screen.getByText(madeLine(name))).toBeInTheDocument();
    await now({ outcome: 'done', data, bots: [botIdFromName(name)] });
    expect(screen.getByText(madeLine(name))).toBeInTheDocument();
  });

  it('is the one in the answer, not the one in the form', async () => {
    const now = await mountLive();
    await now({ outcome: 'done', data: { state: 'done', botKey: 'c1~global~front-desk', name: 'Front desk', link: null, secret: null } });
    expect(screen.getByText(madeLine('Front desk'))).toBeInTheDocument();
  });

  it.each(['running', 'pending'])('a create that is %s keeps its name in the form', async (outcome) => {
    const now = await mountLive();
    const name = field();
    await now({ outcome, bots: [botIdFromName(name)] });
    expect(field()).toBe(name);
  });

  it('before a create, an offered name that is taken is changed for another', async () => {
    const now = await mountLive();
    const name = field();
    await now({ outcome: 'idle', bots: [botIdFromName(name)] });
    expect(field()).not.toBe(name);
    expect(field()).not.toBe('');
  });
});
