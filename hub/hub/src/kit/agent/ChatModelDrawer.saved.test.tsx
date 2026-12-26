// Vitest: the model in use is one of OpenAI's and its account is not connected any more. A chosen row takes no press, so its sign-in
// stands under it, with its own button: nothing starts by itself.
import { render, screen } from '@app/testing';
import { bootFixtureCore, fixtureWorld, type Target } from '@core';
import { expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { evidence7k } from '../pickers/fixtures/evidence7k';
import pick from '../pickers/ModelPick.strings.en.json';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModelDrawer } from './ChatModelDrawer';

const atlas = fixtureWorld.computer('atlas');
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };

it('shows the ChatGPT sign-in under the saved model, unstarted', async () => {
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
  // A sign-in that was started draws its own steps in place of this button.
  expect(await screen.findByRole('button', { name: pick['row.sign'] })).toBeEnabled();
  expect(onPick).not.toHaveBeenCalled();
});
