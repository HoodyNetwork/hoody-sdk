// Vitest: the window that connects a chat's model has no list of its own and starts nothing by itself: opened, read and closed again it has
// chosen nothing. It opens at the provider that was pressed.
import { render, screen } from '@app/testing';
import { bootFixtureCore, fixtureWorld, providers, type agent, type Target } from '@core';
import { expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModelDrawer, type ConnectAt } from './ChatModelDrawer';

type Evidence = providers.Evidence;

const c = fixtureWorld.computer('atlas');
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: c.id, name: 'atlas', running: true }] };
const OUT: agent.ClaudeSet = { state: 'setup', login: 'out', models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], efforts: [] };
const cat = providers.catalogue({
  providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }, { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: { state: 'needs_key', methods: ['api_key'] } }] },
  models: { models: [{ spec: providers.FREE, display_name: 'Hoody Free' }] },
  ready: { models: [{ spec: providers.FREE }] },
});
const SCOPE: providers.Scope = { account: 'a1', realm: 'r1', computer: c.id, gen: 1, boot: '' };
const read = { seq: 1, scope: SCOPE, at: 0, catalogue: { state: 'ok', value: { cat, ready: 'ok' } }, claude: { state: 'ok', value: OUT } } as unknown as Evidence;
const catalogue = (evidence: Evidence | null): ModelCatalogue => ({
  evidence, scope: SCOPE, reading: evidence === null, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
  attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
});
const target: Target = { project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } };

it.each<[string, ConnectAt | null, RegExp]>([
  ['opened for OpenAI', { provider: 'openai' }, /OpenAI/],
  ['opened for all providers', null, /OpenAI/],
])('%s: it stands there, no model list beside it, and nothing is chosen, also once the computer is read', async (_, at, word) => {
  bootFixtureCore({ rules: [] });
  const onPick = vi.fn<(spec: string) => void>();
  const drawer = (evidence: Evidence | null) => (
    <ShellDataProvider value={shell}>
      <ChatModelDrawer resizeKey="chat-model-early-test" overlayId="t.model" isOpen onOpenChange={() => undefined} title="Connect" label="Connect"
        computer={{ id: c.id, name: 'atlas', project: c.project_id, server: c.server_name }} target={target} realm="global" catalogue={catalogue(evidence)} claude={null} agy={null}
        value={providers.FREE} at={at} stands="unknown" signing={false} onPick={onPick} onReady={() => undefined} />
    </ShellDataProvider>
  );
  const view = render(drawer(null));
  view.rerender(drawer(read));
  expect((await screen.findAllByText(word)).length).toBeGreaterThan(0);
  expect(screen.queryByRole('radio', { name: /Hoody Free/ })).toBeNull();
  expect(screen.queryByRole('option')).toBeNull();
  expect(onPick).not.toHaveBeenCalled();
});
