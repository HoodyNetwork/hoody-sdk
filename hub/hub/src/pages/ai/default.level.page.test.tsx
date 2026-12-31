// Models & keys: the thinking level picked for the model new chats start on is what the agent is really sent, whoever's model it is
// (OpenAI's, Claude's, Google's), in the window's row and in the question before a new model; opened again, the page shows what was read back.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { chooseComputer, fixtureWorld } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import agentWords from './agents/strings.en.json';
import { samplePlans } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const SLOW = { timeout: 10_000 };
/** Every call the page makes through core's provider calls, as it goes out; the sample still answers it. */
const out = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const call = (...a: Parameters<typeof real.providers.call>) => { out.calls.push(a); return real.providers.call(...a); };
  return { ...real, providers: { ...real.providers, call } };
});
/** What carried a level, in order: whose it is, and what went along. A plan's level goes with its model, through the page's own api. */
type Sent = { params?: { name?: string }; body: unknown };
const levels = () => [
  ...out.calls.filter(([route]) => route === routes.agentEffort).map(([, o]) => [(o as Sent).params?.name, (o as Sent).body]),
  ...[...samplePlans.claude.sent, ...samplePlans.google.sent].map(([agent, model, effort]) => [agent, { model, effort }]),
];
const openWindow = async (state: string) => {
  await renderPage(page, { path: '/ai/models', state });
  act(() => chooseComputer(fixtureWorld.computers.find((c) => c.name === 'atlas')!));
  await waitFor(() => expect(document.querySelector('[data-def-change="helper"]')).not.toBeNull(), SLOW);
  return openList();
};
/** The one model list, opened from its field; it stays open where it is already. */
const openList = async () => {
  if (!screen.queryByRole('dialog')) await userEvent.click(document.querySelector<HTMLElement>('[data-def-change="helper"] button')!);
  return screen.findByRole('dialog', {}, SLOW);
};

beforeEach(() => {
  out.calls.length = 0;
  samplePlans.claude.sent.length = 0;
  samplePlans.google.sent.length = 0;
  // The model list is virtualized: jsdom lays out nothing, so give it a viewport to draw rows into.
  for (const [k, v] of [['clientHeight', 600], ['clientWidth', 800], ['offsetHeight', 600], ['offsetWidth', 800]] as const) vi.spyOn(HTMLElement.prototype, k, 'get').mockReturnValue(v);
});
afterEach(() => { vi.restoreAllMocks(); });

/** The levels stand beside the model in use, in the list itself. */
const levelIn = (name: string) => within(screen.getByRole('dialog')).getAllByRole('button', { name })[0]!;
/** The level on the page itself, under the model new chats start on. */
const onPage = () => screen.getAllByRole('group', { name: agentWords['ov.effort'] })[0]!;

it.each([
  ['OpenAI', 'levels', 'general', {}],
  ['Claude', 'claudeLevels', 'claude', { model: 'claude-opus-5-6' }],
  ['Google', 'googleDefault', 'antigravity', { model: 'gemini-3-pro' }],
] as const)('%s: each level picked in the window is sent once, as that level, and stays when the window is opened again', async (_who, state, to, model) => {
  await openWindow(state);
  const sent: unknown[] = [];
  for (const [name, effort] of [['Low', 'low'], ['High', 'high'], ['Default', ''], ['Medium', 'medium']] as const) {
    await openList();
    await waitFor(() => expect(levelIn(name)).toBeEnabled(), SLOW);
    await userEvent.click(levelIn(name));
    sent.push([to, { ...model, effort }]);
    await waitFor(() => expect(levels()).toEqual(sent), SLOW);
    await openList();
    await waitFor(() => expect(levelIn(name)).toHaveAttribute('aria-pressed', 'true'), SLOW);
  }
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
  await waitFor(() => expect(onPage().textContent).toContain('Medium'), SLOW);
  await openList();
  await waitFor(() => expect(levelIn('Medium')).toHaveAttribute('aria-pressed', 'true'), SLOW);
  expect(levels()).toEqual(sent);
}, 90_000);

it.each([['Claude', 'claudeLevels'], ['Google', 'googleDefault']] as const)('%s: once a level is picked the page never shows the one before it again', async (_who, state) => {
  await openWindow(state);
  await waitFor(() => expect(levelIn('High')).toBeEnabled(), SLOW);
  const seen: string[] = [];
  const watch = new MutationObserver(() => {
    const now = onPage()?.textContent ?? '';
    if (seen.at(-1) !== now) seen.push(now);
  });
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  await userEvent.click(levelIn('High'));
  await waitFor(() => expect(document.body.textContent).toMatch(/High.*(Saved|saved)|(Saved|saved).*High/), SLOW);
  await act(() => new Promise((r) => { setTimeout(r, 300); }));
  watch.disconnect();
  const first = seen.findIndex((x) => x.includes('High'));
  expect(first).toBeGreaterThan(-1);
  expect(seen.slice(first).filter((x) => !x.includes('High'))).toEqual([]);
}, 60_000);

it('Hoody Free takes no level: its row offers none and nothing is sent', async () => {
  const dlg = await openWindow('default');
  await within(dlg).findAllByRole('option', {}, SLOW);
  expect(within(dlg).queryByRole('button', { name: 'High' })).toBeNull();
  expect(levels()).toEqual([]);
}, 60_000);

it('a level picked before a new model is confirmed is sent with it', async () => {
  const dlg = await openWindow('levels');
  await userEvent.click(await within(dlg).findByRole('option', { name: /GPT-5 mini/ }, SLOW));
  const ask = await screen.findByRole('alertdialog', {}, SLOW);
  await userEvent.click(within(ask).getByRole('button', { name: new RegExp(agentWords['ov.effort']) }));
  await userEvent.click(await screen.findByRole('option', { name: /^Low/ }));
  expect(levels()).toEqual([]);
  await userEvent.click(within(ask).getByRole('button', { name: strings['impact.save'] }));
  await waitFor(() => expect(levels()).toEqual([['general', { effort: 'low' }]]), SLOW);
}, 60_000);
