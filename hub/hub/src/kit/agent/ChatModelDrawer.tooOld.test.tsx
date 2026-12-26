// Vitest: a chat's model list on a computer whose agent has no Antigravity (its list of plans has no row for it), while that agent
// does run Bots on a plan. "Too old" is told by the list of plans, so the agent's other abilities prove no restart: the button stays,
// and a press restarts the computer.
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycleRoute, fixtureWorld, plan, reply, resetRestarts, restartView, versionRoute, type Target } from '@core';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { evidence7k } from '../pickers/fixtures/evidence7k';
import planStrings from '../pickers/PlanSignIn.strings.en.json';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import restart from '../states/RestartComputer.strings.en.json';
import { ChatModelDrawer, planStands } from './ChatModelDrawer';

const atlas = fixtureWorld.computer('atlas');
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name, running: true })) };
const says = (key: keyof typeof restart): string => restart[key].replaceAll('{{name}}', 'atlas');

let sent: string[];
beforeEach(() => {
  sent = [];
  bootFixtureCore({
    rules: [
      reply(versionRoute, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: 'bot_backend', supported: true, available: true }] })),
      reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ status: 'success', data: {} }); }),
    ],
  });
});
afterEach(() => resetRestarts());

it('an agent that runs Bots on a plan and has no Antigravity: "too old" stays with its Restart, and the press sends it', async () => {
  const evidence = evidence7k('freeOnly');
  const catalogue: ModelCatalogue = {
    evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
    attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
  };
  const none = { state: 'unavailable', enabled: false, startable: false } as unknown as plan.Antigravity;
  const stands = planStands(none);
  expect(stands).toBe('tooOld');
  render(
    <ShellDataProvider value={shell}>
      <ChatModelDrawer resizeKey="chat-model-old-test" overlayId="t.model" isOpen onOpenChange={() => undefined} title="Model" label="Model"
        computer={{ id: atlas.id, name: 'atlas', project: atlas.project_id, server: atlas.server_name }} target={target} realm="global" catalogue={catalogue} claude={null} agy={none}
        value={plan.planSpec('antigravity', '')} stands={stands} signing={false} onPick={() => undefined} onReady={() => undefined} />
    </ShellDataProvider>,
  );
  const own = planStrings['why.agentOld'].replace('{{computer}}', 'atlas').replace('{{name}}', planStrings['name.antigravity']);
  expect(await screen.findByText(`${own} ${says('brings')}`)).toBeVisible();
  await act(async () => { await new Promise((done) => { setTimeout(done, 300); }); });
  expect(restartView(atlas.id)).toEqual({ at: 'idle' });
  await userEvent.click(screen.getByRole('button', { name: says('restart') }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: restart['ask.go'] }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(screen.queryByText(says('old'))).toBeNull();
});
