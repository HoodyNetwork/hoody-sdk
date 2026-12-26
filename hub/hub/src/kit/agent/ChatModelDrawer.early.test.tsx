// Vitest: Claude pressed in the chat's model drawer before the computer was read. The press waits for the read of the computer it was
// made for: on that one it counts, on another one (the chat's computer changed meanwhile) it starts nothing.
import { render, screen, userEvent } from '@app/testing';
import { bootFixtureCore, fixtureWorld, plan, providers, type agent, type Target } from '@core';
import { expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModelDrawer } from './ChatModelDrawer';

type Evidence = providers.Evidence;

const ids = ['atlas', 'cedar'] as const;
const shell: ShellData = { realms: [], realmId: 'r1', computers: ids.map((name) => ({ id: fixtureWorld.computer(name).id, name, running: true })) };
const OUT: agent.ClaudeSet = { state: 'setup', login: 'out', models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], efforts: [] };
const cat = providers.catalogue({
  providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }] },
  models: { models: [{ spec: providers.FREE, display_name: 'Hoody Free' }] },
  ready: { models: [{ spec: providers.FREE }] },
});
const read = { seq: 1, scope: {}, at: 0, catalogue: { state: 'ok', value: { cat, ready: 'ok' } }, claude: { state: 'ok', value: OUT } } as unknown as Evidence;
const catalogue = (evidence: Evidence | null): ModelCatalogue => ({
  evidence, scope: null, reading: evidence === null, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
  attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
});

it.each([['the same computer: it counts, once', 'atlas', 1], ['another computer: it starts nothing', 'cedar', 0]] as const)('a press made before the read, then %s', async (_, then, times) => {
  bootFixtureCore({ rules: [] });
  const onPick = vi.fn<(spec: string) => void>();
  const drawer = (name: (typeof ids)[number], evidence: Evidence | null) => {
    const c = fixtureWorld.computer(name);
    const target: Target = { project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } };
    return (
      <ShellDataProvider value={shell}>
        <ChatModelDrawer resizeKey="chat-model-early-test" overlayId="t.model" isOpen onOpenChange={() => undefined} title="Model" label="Model"
          computer={{ id: c.id, name, project: c.project_id, server: c.server_name }} target={target} realm="global" catalogue={catalogue(evidence)} claude={null} agy={null}
          value={providers.FREE} stands="unknown" signing={false} onPick={onPick} onReady={() => undefined} />
      </ShellDataProvider>
    );
  };
  const view = render(drawer('atlas', null));
  await userEvent.click(await screen.findByRole('radio', { name: /^Claude/ }));
  expect(onPick).not.toHaveBeenCalled();
  view.rerender(drawer(then, read));
  expect(onPick.mock.calls).toEqual(times === 1 ? [[plan.planSpec('claude', '')]] : []);
});
