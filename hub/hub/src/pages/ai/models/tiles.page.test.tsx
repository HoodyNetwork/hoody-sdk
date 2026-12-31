// Models & keys, the block of accounts: one row of four equal tiles (Hoody AI, then the person's own Claude, Google and OpenAI), each account
// once on the page, each saying who uses it; a tile for every other connected provider; and under them the way to all the providers there are.
// Also the thinking level of the Bots, which each Bot keeps for itself, with the way there.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import { describe, expect, it } from 'vitest';
import agentWords from '../agents/strings.en.json';
import finder from '@kit/pickers/ProviderFinder.strings.en.json';
import calm from '../calm.strings.en.json';
import page from '../page';
import strings from '../strings.en.json';
import sample from './providers.sample.json';

const SLOW = { timeout: 10_000 };
const tiles = async () => screen.findByRole('list', { name: strings['sec.accounts'] }, SLOW);
const show = async (state?: string) => {
  await renderPage(page, { path: '/ai/models', ...(state ? { state } : {}) });
  act(() => chooseComputer(fixtureWorld.computers.find((c) => c.name === 'atlas')!));
};
/** The sample's own list, and the two providers every sample has. */
const N = sample.providers.length + 2;
const allOf = () => screen.findByRole('button', { name: `All ${N} providers` }, SLOW);
const openAll = async () => {
  await userEvent.click(await allOf());
  return screen.findByRole('dialog', { name: calm['list.title'] }, SLOW);
};

it('Claude, Google and OpenAI stand once each, beside Hoody AI, and each says who uses it', async () => {
  await show();
  const list = await tiles();
  await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(4), SLOW);
  const items = within(list).getAllByRole('listitem');
  expect(items.slice(1).map((x) => x.querySelector('strong')?.textContent)).toEqual(['Claude', 'Google', 'OpenAI']);
  await waitFor(() => expect(within(list).getByText('OpenAI', { selector: 'strong' }).closest('li')!.textContent).toMatch(/In use by|Not in use/), SLOW);
  expect(within(items[0]!).getByRole('button', { name: calm['own.allowance'] })).toBeInTheDocument();
  for (const name of ['Claude', 'Google', 'OpenAI']) expect(screen.getAllByText(name, { selector: 'strong' })).toHaveLength(1);
}, 60_000);

it('a tile with a key offers Test, Replace and Disconnect in its menu', async () => {
  await show();
  const item = within(await tiles()).getByText('OpenAI', { selector: 'strong' }).closest('li')!;
  await userEvent.click(await within(item).findByRole('button', { name: 'More actions' }, SLOW));
  expect(await screen.findByRole('menuitem', { name: strings['acc.act.test'] })).toBeInTheDocument();
  expect(screen.getAllByRole('menuitem')).toHaveLength(3);
}, 60_000);

it('the thinking level stands beside the chats model and, for the Bots, says where it is chosen', async () => {
  await show('levels');
  expect(await screen.findByText(calm['now.botsLevel'], undefined, SLOW)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: calm['now.botsLevel.go'] })).toBeEnabled();
  expect((await screen.findAllByRole('group', { name: agentWords['ov.effort'] }, SLOW)).length).toBe(2);
}, 60_000);

describe('the other providers', () => {
  it('eight marks, all of them by the number the agent lists, and the own endpoint last', async () => {
    await show();
    await allOf();
    const row = screen.getByRole('list', { name: calm['more.title'] });
    const names = within(row).getAllByRole('button').map((b) => b.textContent);
    expect(names).toHaveLength(10);
    expect(names.slice(8)).toEqual([`All ${N}`, calm['more.endpoint']]);
  }, 60_000);

  it('a computer whose list cannot be read still offers the own endpoint, and no number', async () => {
    await show('partial');
    expect(await screen.findByRole('button', { name: calm['more.endpoint'] }, SLOW)).toBeInTheDocument();
  }, 60_000);

  it('the list finds by name, says how each connects, and Back from a provider leads to it again', async () => {
    await show();
    const dlg = await openAll();
    await userEvent.type(within(dlg).getByRole('searchbox'), 'mistral');
    const hit = await within(dlg).findByRole('button', { name: /^Mistral\s*24 models\s*API key$/ });
    await waitFor(() => expect(within(within(dlg).getByRole('list', { name: finder.named })).getAllByRole('listitem')).toHaveLength(1));
    await userEvent.click(hit);
    const key = await screen.findByRole('dialog', { name: 'Connect Mistral' }, SLOW);
    await userEvent.click(within(key).getAllByRole('button', { name: strings['connect.back'] })[0]!);
    const again = await screen.findByRole('dialog', { name: calm['list.title'] }, SLOW);
    // What was typed is still there.
    expect(within(again).getByRole('searchbox')).toHaveValue('mistral');
  }, 60_000);

  it('the window itself has the search under the three accounts: a model’s name finds who offers it, a press leads to its key', async () => {
    await show();
    await userEvent.click((await screen.findAllByRole('button', { name: strings['connect.open'] }, SLOW))[0]!);
    const dlg = await screen.findByRole('dialog', undefined, SLOW);
    for (const name of [/^Claude/, /^ChatGPT/, /^Google/]) expect(within(dlg).getByRole('button', { name })).toBeInTheDocument();
    expect(within(within(dlg).getByRole('list', { name: finder.known })).getAllByRole('button')).toHaveLength(6);
    expect(within(dlg).getByRole('button', { name: `All ${N} providers` })).toBeInTheDocument();
    await userEvent.type(within(dlg).getByRole('searchbox', { name: `Search ${N} providers` }), 'gpt-oss');
    const hits = await within(dlg).findByRole('list', { name: finder.withModel }, SLOW);
    // The well-known ones first, each with its number of models and what it needs.
    const groq = within(hits).getByRole('button', { name: /^Groq.*gpt-oss.*4 models.*API key/s });
    expect(within(dlg).queryByRole('list', { name: finder.known })).toBeNull();
    // No more rows than are looked at.
    expect(within(dlg).getAllByRole('listitem').length).toBeLessThanOrEqual(60);
    await userEvent.click(groq);
    expect(await screen.findByRole('dialog', { name: 'Connect Groq' }, SLOW)).toBeInTheDocument();
  }, 60_000);

  it.each(['xAI', 'Grok', 'SpaceXSI'])('"%s" finds the maker of Grok under the name the agent sends', async (typed) => {
    await show();
    const dlg = await openAll();
    await userEvent.type(within(dlg).getByRole('searchbox'), typed);
    // ("xai" stands in SCX.ai too.)
    const named = () => within(within(dlg).getByRole('list', { name: finder.named })).getAllByRole('listitem');
    await waitFor(() => expect(named().length).toBeLessThan(3));
    expect(named().map((x) => x.textContent).join()).toContain('SpaceXSI');
  }, 60_000);

  it('by number of models the largest comes first', async () => {
    await show();
    const dlg = await openAll();
    await userEvent.click(within(dlg).getByRole('radio', { name: finder.byModels }));
    const largest = [...sample.providers].sort((a, b) => (b[2] as number) - (a[2] as number))[0]!;
    await waitFor(() => expect(within(dlg).getAllByRole('listitem')[0]!.textContent).toContain(String(largest[0 + 1])));
  }, 60_000);

  it('no hit leads to the own endpoint', async () => {
    await show();
    const dlg = await openAll();
    await userEvent.type(within(dlg).getByRole('searchbox'), 'qqqq');
    expect(await within(dlg).findByText(finder.none)).toBeInTheDocument();
    await userEvent.click(within(dlg).getAllByRole('button', { name: calm['more.endpoint'] })[0]!);
    expect(await screen.findByRole('dialog', { name: strings['connect.endpointTitle'] }, SLOW)).toBeInTheDocument();
  }, 60_000);

  it('a connected one has its tile with Test, and Replace and Disconnect in its menu; it leaves the marks and tops the list', async () => {
    await show('providers');
    const groq = (await within(await tiles()).findByText('Groq', { selector: 'strong' }, SLOW)).closest('li')!;
    // Nobody uses it: its number of models stands there, not a line that says so.
    expect(groq.textContent).toMatch(/4 models/);
    expect(groq.textContent).not.toContain(calm['use.none']);
    expect(within(groq).getByRole('button', { name: `${strings['acc.act.test']}, Groq` })).toBeEnabled();
    await userEvent.click(within(groq).getByRole('button', { name: 'More actions' }));
    expect((await screen.findAllByRole('menuitem')).map((x) => x.textContent)).toEqual([strings['acc.act.replace'], strings['acc.act.disconnect']]);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Connect Groq' })).toBeNull();
    const dlg = await openAll();
    const on = within(dlg).getByRole('list', { name: finder.connected });
    expect(within(on).getAllByRole('listitem').map((x) => x.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('DeepSeek'), expect.stringContaining('Groq')]));
  }, 60_000);

  it('a saved key brings the provider its tile', async () => {
    await show();
    await userEvent.click(await screen.findByRole('button', { name: 'Connect DeepSeek' }, SLOW));
    const dlg = await screen.findByRole('dialog', { name: 'Connect DeepSeek' }, SLOW);
    await userEvent.type(dlg.querySelector<HTMLInputElement>('input[type="password"]')!, 'not-a-real-key');
    await userEvent.click(within(dlg).getByRole('button', { name: strings['key.save'] }));
    await waitFor(() => expect(document.querySelector('li[data-provider="deepseek"]')).not.toBeNull(), SLOW);
  }, 60_000);
});
