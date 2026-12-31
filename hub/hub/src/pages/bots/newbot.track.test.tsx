// Vitest: the New Bot window's steps: the kit Track appears only once a creation with a link runs, never
// over the form. Running, the Bot step waits; an unanswered create keeps the form and says so; a stop names where it stopped (a failed step
// needs the person); a step the person left out (no link) reads skipped. Rows only: no step opens a body here.
// And the name it says once the Bot is made: the Bot's own, from the answer, also after the list came back with the new Bot in it.
// While a create runs, or may have gone through, the form does not go on to another name by itself.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { type ReactNode, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { registerTargets, type BotRow, type Change, type Computer, type LinkOffer, type NewBotResult, type NewBotVars } from './data';
import lost$ from '@kit/states/lostAnswer.strings.en.json';
import { botIdFromName } from './logic';
import { createAnyway, jobField, openMore } from './newbot.testkit';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

// The drawer takes its computer's create from data.ts (useCreateBot): these cases hand it the stub instead.
const h = vi.hoisted(() => ({ create: undefined as unknown }));
vi.mock('./data', async (real) => ({ ...(await real<typeof Data>()), useCreateBot: () => h.create }));

const atlas: Computer = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false } as Computer;
const changeOf = (outcome: string, data?: NewBotResult) =>
  ({ run: async () => ({ outcome }), outcome, data, code: undefined, details: undefined, idem: undefined, running: outcome === 'running', readBack: async () => true, dismiss: () => undefined, held: () => undefined, dismissShown: async () => true, reset: () => undefined }) as unknown as Change<NewBotResult, NewBotVars>;

const READY: LinkOffer = { door: 'ready', suggestedLabel: 'calm-amber-otter', zone: 'bots.example.test' };
/** The Bots the window opened. */
const opened: string[] = [];
beforeEach(() => { opened.length = 0; });
const startsOn = (computer: string) => words.starts.replace('{{name}}', '').replace('{{computer}}', computer).trim();

const drawer = (bots: BotRow[], offer?: LinkOffer) =>
  <NewBotWindow open onClose={() => undefined} computers={[atlas]} realms={[]} bots={bots} models={[]} offer={offer} initialComputer="c1" onOpenBot={(key) => { opened.push(key); }} />;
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
/** The window, open with "More"; what it gives back sets the create's state and the Bots the list holds on Atlas. Create itself stays on its way. */
async function mountLive(offer?: LinkOffer) {
  let set: (n: Now) => void = () => undefined;
  bootFixtureCore({ realm: 'all' });
  await show(function Page() {
    const [n, setN] = useState<Now>({ outcome: 'idle' });
    set = setN;
    h.create = { ...changeOf(n.outcome, n.data), run: () => { setN({ outcome: 'running' }); return new Promise(() => undefined); } };
    return drawer((n.bots ?? []).map((id) => ({ id, computerId: 'c1', realm: 'global' }) as BotRow), offer);
  });
  await openMore();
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

  it('while creating without a link there is one thing to wait for: the Bot starts work, no steps and no form', async () => {
    await mount(changeOf('running'));
    expect(screen.getByRole('status')).toHaveTextContent(startsOn('Atlas'));
    expect(track()).toBeNull();
    expect(screen.queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
  });

  it('while creating with a link, the steps show and the Bot step waits', async () => {
    await mountLive(READY);
    fireEvent.change(jobField(), { target: { value: 'Read the build log' } });
    await userEvent.click(screen.getByRole('switch', { name: strings['newBot.link'] }));
    await createAnyway();
    await waitFor(() => expect(track()).not.toBeNull());
    expect(stateOf('bot')).toBe('wait');
    expect(stateOf('link')).toBe('later');
  });

  it('an unanswered create: the form stays readable under the bar that says so, with Check again and no Create', async () => {
    await mount(changeOf('pending'));
    expect(screen.getByText(lost$.title)).toBeInTheDocument();
    expect(track()).toBeNull();
    expect(jobField()).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
    expect(screen.getByRole('button', { name: lost$.check })).toBeInTheDocument();
  });

  it('done cleanly without a link: the Bot opens by itself', async () => {
    await mount(changeOf('done', { state: 'done', botKey: 'c1~global~atlas', name: 'Atlas', link: null, secret: null }));
    expect(track()).toBeNull();
    expect(opened).toEqual(['c1~global~atlas']);
    expect(screen.queryByText(/helpers/i)).toBeNull();
  });

  it.each(['done', 'nolink'] as const)('an older agent that did not take the model for the helpers: said with the place to choose it (%s)', async (state) => {
    await mount(changeOf('done', { state, botKey: 'c1~global~atlas', name: 'Atlas', link: null, secret: null, helpersUnset: true }));
    expect(screen.getByText('Its helpers may cost AI credit. Choose their model in the Bot\'s Settings → Helpers.')).toBeVisible();
    expect(screen.getByRole('button', { name: strings['newBot.open'] })).toBeEnabled();
    expect(opened, 'there is something to read first').toEqual([]);
  });

  it('stopped after Bot creation without a link: shows only the Bot step done (none reads "to do")', async () => {
    await mount(changeOf('done', { state: 'runsignored', botKey: 'c1~global~atlas', name: 'Atlas', link: null, secret: null }));
    expect(stateOf('bot')).toBe('done');
    const t = track() as HTMLElement;
    expect(t.querySelectorAll('[data-step]')).toHaveLength(1);
    expect(within(t).queryAllByRole('button')).toHaveLength(0);
  });

  it('while it is on its way the link switch is not there, so the steps keep the choice it was sent with', async () => {
    await mount(changeOf('running'));
    expect(screen.queryByRole('switch', { name: strings['newBot.link'] })).toBeNull();
  });

  it('an unanswered create leaves no link switch to press', async () => {
    await mount(changeOf('pending'));
    // Nothing can be changed any more: the foot offers no "More", and the switch under it is not shown.
    expect(screen.queryByRole('button', { name: words.more })).toBeNull();
    expect(screen.queryByRole('switch', { name: strings['newBot.link'] })).toBeNull();
  });
});

describe('New Bot: the name of the Bot that was made', () => {
  it('stays the Bot\'s own when the list comes back with it', async () => {
    const now = await mountLive();
    const name = field();
    expect(name).not.toBe('');
    // With something to say about it, the window stays (without, the Bot opens by itself).
    const data: NewBotResult = { state: 'done', botKey: `c1~global~${botIdFromName(name)}`, name, link: null, secret: null, helpersUnset: true };
    await now({ outcome: 'done', data });
    expect(screen.getByText(madeLine(name))).toBeInTheDocument();
    await now({ outcome: 'done', data, bots: [botIdFromName(name)] });
    expect(screen.getByText(madeLine(name))).toBeInTheDocument();
  });

  it('is the one in the answer, not the one in the form', async () => {
    const now = await mountLive();
    await now({ outcome: 'done', data: { state: 'done', botKey: 'c1~global~front-desk', name: 'Front desk', link: null, secret: null, helpersUnset: true } });
    expect(screen.getByText(madeLine('Front desk'))).toBeInTheDocument();
  });

  it('a create that is running keeps its name while the list comes back with it', async () => {
    const now = await mountLive();
    const name = field();
    await now({ outcome: 'running', bots: [botIdFromName(name)] });
    expect(screen.getByRole('status')).toHaveTextContent(words.starts.replace('{{name}}', name).replace('{{computer}}', 'Atlas'));
  });

  it('a create without an answer keeps its name in the form', async () => {
    const now = await mountLive();
    const name = field();
    await now({ outcome: 'pending', bots: [botIdFromName(name)] });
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
