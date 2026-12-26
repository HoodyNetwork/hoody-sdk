// Vitest: a provider connected in the rows of a running chat (ChatModels) and of a new chat (ChatModelDrawer), with the real setup in the row
// and the real reads: the key field and ChatGPT's sign-in, over a computer whose agent is played here. The read that says "connected"
// gives the row a model's own name; what stands in the row has to outlive that, or the person is asked to connect all over again.
import { render, screen, userEvent, waitFor } from '@app/testing';
import type * as Core from '@core';
import { bootFixtureCore, fixtureWorld, type providers, type Target } from '@core';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import pick from '../pickers/ModelPick.strings.en.json';
import setup from '../pickers/ProviderSetup.strings.en.json';
import { useModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModelDrawer } from './ChatModelDrawer';
import { ChatModels } from './ChatModels';

const FREE = 'hoody-ai/hoody-free';
const NAMES: Record<string, { name: string; one: string }> = {
  anthropic: { name: 'Anthropic', one: 'Claude Sonnet' },
  google: { name: 'Google', one: 'Gemini Pro' },
  openai: { name: 'OpenAI', one: 'GPT One' },
};
/** `on`: connected on the computer; `ready`: the specs of a connected provider that answer (null: all of them); `starts`: sign-ins begun. */
const W = vi.hoisted(() => ({ on: new Set<string>(), ready: null as string[] | null, extra: 0, starts: 0, keys: [] as string[] }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  type Settled = providers.Settled<unknown>;
  const ok = (body: unknown) => Promise.resolve<Settled>({ ok: true, body });
  const status = (pid: string) => ({ state: W.on.has(pid) ? 'ready' : 'needs_key', via: pid === 'openai' && W.on.has(pid) ? 'signin' : 'stored_key', methods: pid === 'openai' ? ['api_key', 'signin'] : ['api_key'], alternatives: {}, output_cap: true, shares_with: [] });
  const listed = () => Object.entries(NAMES).flatMap(([pid, n]) => [
    { spec: `${pid}/one`, display_name: n.one },
    ...Array.from({ length: W.extra }, (_, i) => ({ spec: `${pid}/more-${i}`, display_name: `${n.one} ${i + 2}` })),
  ]);
  const answers = (m: { spec: string }) => W.on.has(m.spec.slice(0, m.spec.indexOf('/'))) && (W.ready === null || W.ready.includes(m.spec));
  const free = { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' };
  const providersApi: typeof real.providers.providersApi = (...a) => ({
    ...real.providers.providersApi(...a),
    version: () => ok({ capabilities: [{ name: 'provider_oauth_device', supported: true, available: true }] }),
    providers: () => ok({ providers: [
      { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: { state: 'ready', via: 'included', methods: [], alternatives: {}, output_cap: true, shares_with: [] } },
      ...Object.entries(NAMES).map(([id, n]) => ({ id, prefix: `${id}/`, display_name: n.name, status: status(id) })),
    ] }),
    models: (q: { ready?: boolean } = {}) => ok({ models: [free, ...(q.ready ? listed().filter(answers) : listed())] }),
    auth: (pid) => ok({ auth: { ready: W.on.has(pid), oauth_stored: pid === 'openai' && W.on.has(pid), api_key_stored: pid !== 'openai' && W.on.has(pid) } }),
    keyPut: (pid) => { W.keys.push(pid); W.on.add(pid); return ok({ check: 'valid' }); },
    oauthStart: () => { W.starts += 1; return ok({ job_id: `job-${W.starts}`, user_code: ['ABCD', '1234'].join('-'), verification_uri: 'https://auth.openai.com/codex/device', state: 'pending' }); },
    oauthPoll: () => { W.on.add('openai'); return ok({ state: 'complete', status: 'complete' }); },
    oauthCancel: () => ok({ state: 'cancelled' }),
  });
  return { ...real, providers: { ...real.providers, providersApi } };
});

const atlas = fixtureWorld.computer('atlas');
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const SLOW = { timeout: 15_000 };
/** Every model that became the chat's, in order. */
const chosen = vi.fn<(spec: string | null) => void>();

function Running() {
  const [value, setValue] = useState(FREE);
  const take = (spec: string | null) => { chosen(spec); if (spec !== null) setValue(spec); };
  return <ChatModels target={target} computer="atlas" realm="global" label="Model" value={value} onPick={take} onConnected={take} all={null} />;
}
function Fresh() {
  const [value, setValue] = useState(FREE);
  const mc = useModelCatalogue(target, { realm: 'global' });
  return (
    <ChatModelDrawer resizeKey="chat-model-setup-test" overlayId="t.model" isOpen onOpenChange={() => undefined} title="Model" label="Model"
      computer={{ id: atlas.id, name: 'atlas', project: atlas.project_id, server: atlas.server_name }} target={target} realm="global" catalogue={mc} claude={null} agy={null}
      value={value} stands="unknown" signing={false} onPick={(spec) => { chosen(spec); setValue(spec); }} onReady={() => undefined} />
  );
}

beforeEach(() => {
  bootFixtureCore({ rules: [] });
  Object.assign(W, { on: new Set<string>(), ready: null, extra: 0, starts: 0, keys: [] });
  chosen.mockClear();
});

const row = (name: string) => screen.findByRole('radio', { name }, SLOW);

// A new chat offers Claude by the person's plan, never by a key.
describe.each([['a running chat', Running, ['Claude', 'Gemini']], ['a new chat', Fresh, ['Gemini']]] as const)('%s', (_, List, byKey) => {
  const show = () => render(<ShellDataProvider value={shell}><List /></ShellDataProvider>);

  it.each([...byKey])('%s by key: its model is the pick once, and no key is asked for again', async (name) => {
    const pid = name === 'Claude' ? 'anthropic' : 'google';
    show();
    await userEvent.click(await row(name));
    await userEvent.type(await screen.findByLabelText(new RegExp(`${NAMES[pid]!.name} API key`), undefined, SLOW), 'sk-test-1');
    await userEvent.click(screen.getByRole('button', { name: setup['key.save'] }));
    await waitFor(() => expect(chosen.mock.calls).toEqual([[`${pid}/one`]]), SLOW);
    expect(await row(NAMES[pid]!.one)).toBeChecked();
    expect(screen.queryByLabelText(/API key/)).toBeNull();
    expect(W.keys).toEqual([pid]);
  }, 40_000);

  it('ChatGPT by sign-in: signed in once, and its model is the pick', async () => {
    show();
    await userEvent.click(await row('ChatGPT'));
    await waitFor(() => expect(chosen.mock.calls).toEqual([['openai/one']]), SLOW);
    expect(await row(NAMES.openai!.one)).toBeChecked();
    expect(screen.queryByRole('button', { name: pick['row.sign'] })).toBeNull();
    expect(W.starts).toBe(1);
  }, 40_000);

  it('the model that was pressed is not among the first ready ones: what connects it still ends, once', async () => {
    W.extra = 6;
    // Ready are only others, so the pressed one has its row at the end of the list.
    W.ready = ['openai/more-1', 'openai/more-2', 'openai/more-3', 'openai/more-4', 'openai/more-5'];
    show();
    await userEvent.click(await row('ChatGPT'));
    await waitFor(() => expect(chosen).toHaveBeenCalledTimes(1), SLOW);
    expect(W.starts).toBe(1);
    expect(screen.queryByText(pick['row.reading'])).toBeNull();
    expect(screen.queryByRole('button', { name: pick['row.sign'] })).toBeNull();
  }, 40_000);
});
