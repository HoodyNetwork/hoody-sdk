// Models & keys, the block of accounts: one row of four equal tiles (Hoody AI, then the person's own Claude, Google and OpenAI), each account
// once on the page, each saying who uses it; a tile for every other connected provider; and under them the way to all the providers there are.
// Also the thinking level of the Bots, which each Bot keeps for itself, with the way there.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld, providers } from '@core';
import { describe, expect, it } from 'vitest';
import agentWords from '../agents/strings.en.json';
import finder from '@kit/pickers/ProviderFinder.strings.en.json';
import grok from '@kit/pickers/Grok.strings.en.json';
import setup from '@kit/pickers/ProviderSetup.strings.en.json';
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

describe('Grok', () => {
  it('its window says what xAI decides at the choice, before the press that begins the sign-in', async () => {
    await renderPage(page, { path: '/ai/models?connect=xai', state: 'grok' });
    act(() => chooseComputer(fixtureWorld.computers.find((c) => c.name === 'atlas')!));
    const way = await screen.findByRole('radio', { name: new RegExp(`^${grok.plan}`) }, SLOW);
    expect(screen.getByText(grok.before)).toBeInTheDocument();
    expect(screen.queryByText('ABCD-1234')).toBeNull();
    await userEvent.click(way);
    expect(await screen.findByText('ABCD-1234', undefined, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: new RegExp(strings['gpt.open']) })).toHaveAttribute('href', 'https://accounts.x.ai/oauth2/device');
  }, 60_000);

  it('signed in, its tile names the sign-in and never a plan that pays', async () => {
    await show('grokIn');
    const item = (await within(await tiles()).findByText('Grok', { selector: 'strong' }, SLOW)).closest('li')!;
    expect(within(item).getByText(grok.mine)).toBeInTheDocument();
    expect(item.textContent).not.toContain(strings['page.accPlan']);
  }, 60_000);

  it('an account that has ended says so in its tile, with the way back in', async () => {
    await show('grokEnded');
    const item = (await within(await tiles()).findByText('Grok', { selector: 'strong' }, SLOW)).closest('li')!;
    expect(await within(item).findByText(grok['no.signed_out'], undefined, SLOW)).toBeInTheDocument();
    await userEvent.click(within(item).getByRole('button', { name: grok.sign }));
    expect(await screen.findByText(grok.before, undefined, SLOW)).toBeInTheDocument();
  }, 60_000);

  it('the same among so many accounts that they stand in a table: a short state, and Sign in comes first in its menu', async () => {
    await show('grokEndedMany');
    const inRow = { selector: 'tr *, [role="row"] *' };
    const row = (await screen.findByText(calm['own.out'], inRow, SLOW)).closest<HTMLElement>('tr, [role="row"]')!;
    expect(within(row).getByText('Grok')).toBeInTheDocument();
    expect(screen.queryByText(grok['no.signed_out'])).toBeNull();
    await userEvent.click(within(row).getByRole('button', { name: /actions/i }));
    const items = await screen.findAllByRole('menuitem');
    expect(items[0]).toHaveTextContent(grok['do.sign']);
    await userEvent.click(items[0]!);
    expect(await screen.findByText(grok.before, undefined, SLOW)).toBeInTheDocument();
  }, 60_000);
});

describe('one key for OpenCode and OpenCode Go', () => {
  it('both tiles say what the models of each need, no other does, and so does the key field', async () => {
    await show('goKey');
    const list = await tiles();
    for (const name of ['OpenCode', 'OpenCode Go']) {
      const item = (await within(list).findByText(name, { selector: 'strong' }, SLOW)).closest('li')!;
      expect(within(item).getByText(setup['key.goShared'])).toBeInTheDocument();
    }
    expect(screen.getAllByText(setup['key.goShared'])).toHaveLength(2);
    const go = within(list).getByText('OpenCode Go', { selector: 'strong' }).closest('li')!;
    await userEvent.click(within(go).getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['acc.act.replace'] }));
    expect(within(await screen.findByRole('dialog', undefined, SLOW)).getByText(setup['key.goShared'], { exact: false })).toBeInTheDocument();
  }, 60_000);

  it('in the table it stands once, above the rows', async () => {
    await show('goKeyMany');
    const said = await screen.findByText(setup['key.goShared'], undefined, SLOW);
    expect(said.closest('tr, [role="row"]')).toBeNull();
  }, 60_000);

  it('only these two, and only while the agent says that they share the key', () => {
    const row = (id: string, shares_with?: unknown, custom = false) => providers.catalogue({ providers: { providers: [{ id, custom, status: { state: 'ready', shares_with } }] }, models: null }).byId[id];
    expect(providers.sharesGoKey(row('opencode', ['opencode-go']))).toBe(true);
    expect(providers.sharesGoKey(row('opencode-go', ['opencode']))).toBe(true);
    for (const other of [row('opencode', []), row('opencode'), row('opencode', 'opencode-go'), row('opencode', ['opencode-go'], true), row('zai', ['zai-coding-plan']), undefined]) expect(providers.sharesGoKey(other)).toBe(false);
  });
});

describe('CoralBricks and its subscription, two entries with a key each', () => {
  const field = async (name: string) => {
    const item = (await within(await tiles()).findByText(name, { selector: 'strong' }, SLOW)).closest('li')!;
    await userEvent.click(within(item).getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['acc.act.replace'] }));
    return within(await screen.findByRole('dialog', undefined, SLOW));
  };

  it('each key field says which key belongs there', async () => {
    await show('coral');
    const own = await field('CoralBricks Subscription');
    expect(own.getByText(setup['key.coralPlan'], { exact: false })).toBeInTheDocument();
    expect(own.queryByText(setup['key.coralUse'], { exact: false })).toBeNull();
    await userEvent.click(own.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
    const plain = await field('CoralBricks');
    expect(plain.getByText(setup['key.coralUse'], { exact: false })).toBeInTheDocument();
    expect(plain.queryByText(setup['key.coralPlan'], { exact: false })).toBeNull();
  }, 60_000);

  it('an agent that does not list the subscription: nothing on the page names it, the key field neither', async () => {
    await show('coralOlder');
    const plain = await field('CoralBricks');
    expect(plain.getByLabelText(/CoralBricks API key/)).toBeInTheDocument();
    expect(screen.queryByText(/CoralBricks Subscription/)).toBeNull();
  }, 60_000);

  it('only these two, never an endpoint of the person by the same id', () => {
    const cat = (...rows: [id: string, custom?: boolean][]) => providers.catalogue({ providers: { providers: rows.map(([id, custom = false]) => ({ id, custom })) }, models: null });
    const both = cat(['coralbricks'], ['coralbricks-subscription'], ['groq']);
    expect(['coralbricks', 'coralbricks-subscription', 'groq', 'nobody'].map((id) => providers.keyNote(both, id))).toEqual(['coralUse', 'coralPlan', undefined, undefined]);
    expect(providers.keyNote(cat(['coralbricks']), 'coralbricks')).toBeUndefined();
    const own = cat(['coralbricks'], ['coralbricks-subscription', true]);
    expect(['coralbricks', 'coralbricks-subscription'].map((id) => providers.keyNote(own, id))).toEqual([undefined, undefined]);
    expect(providers.keyNote(null, 'coralbricks')).toBeUndefined();
  });
});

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

  it.each(['xAI', 'Grok', 'SpaceXSI'])('"%s" finds the maker of Grok, shown as Grok', async (typed) => {
    await show();
    const dlg = await openAll();
    await userEvent.type(within(dlg).getByRole('searchbox'), typed);
    // ("xai" stands in SCX.ai too.)
    const named = () => within(within(dlg).getByRole('list', { name: finder.named })).getAllByRole('listitem');
    await waitFor(() => expect(named().length).toBeLessThan(3));
    expect(named().map((x) => x.textContent).join()).toContain('Grok');
    expect(named().map((x) => x.textContent).join()).not.toContain('SpaceXSI');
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
