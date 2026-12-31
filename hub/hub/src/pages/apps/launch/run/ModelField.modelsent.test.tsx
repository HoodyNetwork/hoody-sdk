// "Run a program", GitHub project: the model picked as the AI that installs it, and the level pressed beside it, are the ones in the
// create body of the run (POST /sessions). The pane, its form, its list and its run are the real ones; the agent's IO is scripted
// (../../github/testing.ts) in place of @ask/io's liveIO, and the approvals' socket is a stand-in.
import { useRef, useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import type * as AskIO from '@ask/io';
import { answers, plan, providers, reply, type Target } from '@core';
import { Button, type PageManifest } from '@kit';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type { scripted as Scripted } from '../../github/testing';
import type { RunFoot, RunPress } from './run.pure';
import words from './strings.en.json';

const PID = 'a'.repeat(24);
const CID = 'b'.repeat(24);
const S = vi.hoisted(() => ({ io: null as ReturnType<typeof Scripted> | null }));
vi.mock('@kit/agent/approver-live', () => ({
  approvers: () => ({
    open: () => ({ close: () => undefined, setStrict: () => undefined, mintTicket: () => null, decide: () => ({ ticket: {}, lease_generation: 7 }) }),
    state: () => ({ phase: 'held' }),
    takeOver: () => Promise.resolve({ phase: 'held' }),
    subscribe: () => () => undefined,
  }),
  resetApproversForTests: () => undefined,
}));
vi.mock('@ask/io', async (orig) => {
  const real = await orig<typeof AskIO>();
  return { ...real, liveIO: (target: { container: { id: string } }) => real.withFixtureDest(S.io!.io, target.container.id) };
});

const { MIN_SESSION_PROTOCOL, REQUIRED_CAPS } = await import('@ask/io');
const { resetAttempts } = await import('@core/attempts');
const { harness } = await import('../harness');
const { useApps } = await import('../useApps');
const { GitHubPane } = await import('../../github/GitHubPane');
const { scripted } = await import('../../github/testing');

const SOON = { timeout: 8000 };
const GPT = 'openai/gpt-5';
const LABEL = words['run.git.ai'];
const target = { project: { id: PID }, container: { id: CID, server_name: 'n1' } } as unknown as Target;
const has = (name: string) => ({ name, supported: true, available: true });
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };
const rules = [
  reply(providers.providerRoutes.providers, answers.ok({ providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', model_count: 2, status: ready },
  ] })),
  reply(providers.providerRoutes.models, answers.ok({ models: [
    { spec: providers.FREE, display_name: 'Hoody Free' },
    { spec: 'openai/gpt-4o', display_name: 'GPT-4o', efforts: ['low', 'high'] },
    { spec: GPT, display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] },
  ] })),
  reply(providers.providerRoutes.version, answers.ok({ capabilities: [has(providers.CAPS.sessionEffort)] })),
  reply(plan.planRoutes.acp, answers.ok({ status: 'ok', report: { agents: [] } })),
];

/** The way in as the window draws it, with the window's foot: one button that presses what the form gave it. */
function Host() {
  const a = useApps({ target, nav: { select: () => undefined } });
  const press = useRef<(() => void) | null>(null) as RunPress;
  const [foot, setFoot] = useState<RunFoot>({});
  return (
    <>
      <GitHubPane a={a} target={target} form={{ computerField: null, computer: 'devbox', block: undefined, onFoot: setFoot, press, modelLabel: LABEL }} />
      <Button isDisabled={!foot.ready} onPress={() => press.current?.()}>Start the install</Button>
    </>
  );
}
const page: PageManifest = { ...harness, load: () => Promise.resolve({ default: Host }) };

const field = () => screen.getByRole('button', { name: new RegExp(`${LABEL}$`) });
async function openList(): Promise<HTMLElement> {
  await userEvent.click(field());
  return screen.findByRole('dialog', { name: LABEL }, SOON);
}

beforeEach(() => { resetAttempts(); });

it('the install runs on the picked model at the picked level', async () => {
  const io = scripted({
    version: [{ ok: { session_protocol_version: MIN_SESSION_PROTOCOL, capabilities: [...REQUIRED_CAPS, providers.CAPS.sessionEffort].map(has) } }],
    create: [{ ok: { session_id: 's1', started: { realm_selector: 'global', computer_id: CID, owner_fingerprint: 'fp' } } }],
  });
  S.io = io;
  await renderPage(page, { path: '/apps', realm: 'all', rules });
  await userEvent.click(await screen.findByRole('searchbox', { name: words['run.git.which'] }, SOON));
  await userEvent.paste('https://github.com/octo/demo');

  // The computer's models are read once the project is known.
  await userEvent.click(await within(await openList()).findByRole('option', { name: /^GPT-5/ }, SOON));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: LABEL })).toBeNull(), SOON);
  await waitFor(() => expect(field()).toHaveTextContent('GPT-5'), SOON);
  const thinking = await within(await openList()).findByRole('group', { name: levels['tl.title'] }, SOON);
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: LABEL })).toBeNull(), SOON);

  await userEvent.click(screen.getByRole('button', { name: 'Start the install' }));
  await waitFor(() => expect(io.of('create')).toHaveLength(1), SOON);
  expect(io.of('create')[0]!.args[0]).toMatchObject({ model: GPT, effort: 'high' });
}, 30_000);
