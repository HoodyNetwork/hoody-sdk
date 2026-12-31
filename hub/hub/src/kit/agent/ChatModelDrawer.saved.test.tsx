// Vitest: the model in use is one of OpenAI's and its account is not connected any more. The window opens at that provider's sign-in, and
// nothing starts by itself. And the level saved with a model that the read list does not have.
import { act, render, renderHook, screen, waitFor } from '@app/testing';
import { answers, bootFixtureCore, fixtureWorld, plan, providers, reply, type Target } from '@core';
import { expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { evidence7k } from '../pickers/fixtures/evidence7k';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModelDrawer } from './ChatModelDrawer';
import { useStartModel } from './StartModel';

const atlas = fixtureWorld.computer('atlas');
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };

it('opens at the sign-in of the saved model\'s provider, unstarted', async () => {
  bootFixtureCore({ rules: [] });
  const evidence = evidence7k('freeOnly');
  if (evidence.catalogue.state !== 'ok') throw new Error('the sample catalogue is read');
  const spec = evidence.catalogue.value.cat.models.find((m) => m.spec.startsWith('openai/'))!.spec;
  const catalogue: ModelCatalogue = {
    evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
    attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
  };
  const onPick = vi.fn<(spec: string) => void>();
  render(
    <ShellDataProvider value={shell}>
      <ChatModelDrawer resizeKey="chat-model-saved-test" overlayId="t.model" isOpen onOpenChange={() => undefined} title="Model" label="Model"
        computer={{ id: atlas.id, name: 'atlas', project: atlas.project_id, server: atlas.server_name }} target={target} realm="global" catalogue={catalogue} claude={null} agy={null}
        value={spec} stands="unknown" signing={false} onPick={onPick} onReady={() => undefined} />
    </ShellDataProvider>,
  );
  // It opens at that model's own provider, not at all of them, and waits for a press.
  expect(await screen.findByRole('heading', { name: /OpenAI/ })).toBeInTheDocument();
  expect(onPick).not.toHaveBeenCalled();
});

it('"Connect a provider" always offers Claude, OpenAI and Google, also where the agent knows no Google plan', async () => {
  bootFixtureCore({ rules: [] });
  const evidence = evidence7k('freeOnly');
  const catalogue: ModelCatalogue = {
    evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
    attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
  };
  render(
    <ShellDataProvider value={shell}>
      <ChatModelDrawer resizeKey="chat-model-saved-late-test" overlayId="t.model" isOpen onOpenChange={() => undefined} title="Model" label="Model"
        computer={{ id: atlas.id, name: 'atlas', project: atlas.project_id, server: atlas.server_name }} target={target} realm="global" catalogue={catalogue} claude={null} agy={null}
        value="hoody-ai/hoody-free" at={{}} stands="unknown" signing={false} onPick={vi.fn()} onReady={() => undefined} />
    </ShellDataProvider>,
  );
  for (const name of [/Claude/, /OpenAI/, /Google/]) expect(await screen.findByRole('radio', { name })).toBeInTheDocument();
});

const UNLISTED = 'openai/not-in-the-list';
/** A start on that model at High; `single` answers the read of the one model. */
async function started(single: () => ReturnType<typeof answers.ok>) {
  providers.clearModelLists();
  const routes = providers.providerRoutes;
  bootFixtureCore({ rules: [
    reply(routes.version, () => answers.ok({ version: '99.0.0', capabilities: [{ name: providers.CAPS.sessionEffort }] })),
    reply(routes.providers, () => answers.ok({ providers: ['hoody-ai', 'openai'].map((id) => ({ id, display_name: id, model_count: 1, status: { state: 'ready', methods: ['api_key'] } })) })),
    reply(routes.models, () => answers.ok({ models: [{ spec: providers.FREE, display_name: 'Hoody Free' }] })),
    reply(routes.modelOfTwo, single),
    reply(plan.planRoutes.acp, () => answers.ok({ status: 'ok', report: { agents: [] } })),
  ] });
  const at = { computer: { id: atlas.id, name: 'atlas', project: atlas.project_id, server: atlas.server_name }, realm: fixtureWorld.realms[0]!.id };
  const { result } = renderHook(() => useStartModel(at, { place: 'hooks' }));
  await waitFor(() => expect(result.current.controls.list.catalogue.evidence?.catalogue.state).toBe('ok'), { timeout: 5000 });
  act(() => result.current.controls.list.onPick(UNLISTED, ''));
  act(() => result.current.controls.think.onPick('high'));
  return result;
}

it('a start on a model the read list does not have keeps the level that was saved with it', async () => {
  const result = await started(() => answers.refused(500, 'INTERNAL_ERROR') as never);
  expect(result.current.opts).toEqual({ model: UNLISTED, effort: 'high' });
  expect(result.current.controls.why).toBe('');
});

it('a level that this model turns out not to have is not sent, and a line says so', async () => {
  const result = await started(() => answers.ok({ model: { spec: UNLISTED, display_name: 'Plain', efforts: [] } }));
  await waitFor(() => expect(result.current.opts).toEqual({ model: UNLISTED }));
  expect(result.current.controls.why).not.toBe('');
});
