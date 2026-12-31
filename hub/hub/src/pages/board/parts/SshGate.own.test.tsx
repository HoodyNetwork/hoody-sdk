// Vitest: Connect again on an SSH tile goes the way its first connection went. One that ran as the computer's own user, held to the
// server's key, does so again and asks before it takes a new or another key; one that went as root goes as before.
import { answers, boardFixtureRoute, bootFixtureCore, fixtureWorld, reply, type FixtureAnswer } from '@core';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BoardComputer } from '../computers';
import type { Ssh } from '../sshRules';
import { SESSIONS_PATH } from '../termSessions';
import { CAPABILITIES_PATH } from './sshAs';
import { resetSshGates, SshGate } from './SshGate';
import { hostKeyRoute } from './sshHostKey';
import signStrings from './sshSign.strings.en.json';

const words = signStrings as Record<string, string>;
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const computer = { id: atlas.id, name: atlas.name, project_id: atlas.project_id, server_name: atlas.server_name, status: 'running' } as BoardComputer;
const ssh: Ssh = { host: 'db.example.com', user: 'ops', port: 2222, own: true };
const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINow';
const OLD = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBefore';
const PRINT = 'SHA256:now';
const row = { terminal_id: '5', shell: 'bash', is_active: true, daemon_program: false, is_ephemeral: false, is_ssh: true, client_count: 0, ssh_host: 'db.example.com', ssh_user: 'ops', ssh_port: 2222 };

let created: Record<string, unknown>[] = [];
let commands: string[] = [];
let asKnown = '';
let able = true;
let answer: () => FixtureAnswer | Promise<FixtureAnswer>;
const said = (out: string) => answers.ok({ exit_code: 0, stdout_b64: btoa(out) });

beforeEach(() => {
  created = []; commands = []; able = true; asKnown = `K [db.example.com]:2222 ${KEY}\n`;
  answer = () => said(`${asKnown}S ${KEY} ${PRINT}\n`);
  bootFixtureCore({
    rules: [
      reply(boardFixtureRoute('terminal', 'GET', CAPABILITIES_PATH), () => answers.ok({ features: { ssh_user_switch: able } })),
      reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), () => answers.ok(created.length ? [row] : [])),
      reply(boardFixtureRoute('terminal', 'POST', '/api/v1/terminal/create'), (req) => { created.push(req.body as Record<string, unknown>); return answers.ok({ success: true }); }),
      reply(hostKeyRoute, (req) => {
        const command = (req.body as { command: string }).command;
        commands.push(command);
        return command.includes("\nk='") ? said('') : answer();
      }),
    ],
  });
});
afterEach(async () => {
  cleanup();
  await new Promise((r) => setTimeout(r, 0));
  resetSshGates();
});

const show = (to: Ssh = ssh) => render(
  <SshGate computer={computer} session={5} ssh={to} name="ops@db.example.com:2222" reloadKey={0} actions={null}>
    <p>the frame</p>
  </SshGate>,
);
const again = async () => { await userEvent.click(await screen.findByRole('button', { name: 'Connect again' })); };
const trusts = () => commands.filter((c) => c.includes("\nk='"));

it('the server shows the key it is known by: the same user and port, held to that key, with no question', async () => {
  show();
  await again();
  expect(await screen.findByText('the frame')).toBeInTheDocument();
  expect(created).toEqual([{ terminal_id: 5, exclusive: true, ssh_host: 'db.example.com', ssh_user: 'ops', ssh_port: 2222, user: 'user', ssh_host_key: btoa(KEY) }]);
  expect(commands[0]).toMatch(/^h='db\.example\.com'; p=2222; u='ops'\n/);
  expect(trusts()).toHaveLength(0);
});

it.each([
  ['another key than last time', () => { asKnown = `K [db.example.com]:2222 ${OLD}\n`; }, 'trust.changed'],
  ['a key nobody said yes to', () => { asKnown = ''; }, 'trust.new'],
])('the server shows %s: nothing starts before the person says yes to it', async (_what, world, line) => {
  world();
  show();
  await again();
  expect(await screen.findByText(new RegExp(words[line]!.slice(0, 40)))).toBeInTheDocument();
  expect(screen.getByText(PRINT)).toBeInTheDocument();
  expect(created).toHaveLength(0);
  expect(trusts()).toHaveLength(0);
  await userEvent.click(screen.getByRole('button', { name: words.trust! }));
  expect(await screen.findByText('the frame')).toBeInTheDocument();
  expect(trusts()).toHaveLength(1);
  expect(created).toEqual([expect.objectContaining({ user: 'user', ssh_host_key: btoa(KEY) })]);
});

it('a terminal that cannot do it any more gets nothing: never as root instead', async () => {
  able = false;
  show();
  await again();
  expect(await screen.findByText(`${words.unchecked!} Nothing was sent. You can connect again.`)).toBeInTheDocument();
  expect(created).toHaveLength(0);
  expect(commands).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Connect again' })).toBeEnabled();
});

it('no answer about the key: still that user, whose own ssh knows the server', async () => {
  answer = () => said('');
  show();
  await again();
  expect(await screen.findByText('the frame')).toBeInTheDocument();
  expect(created).toEqual([expect.objectContaining({ user: 'user' })]);
  expect(created[0]).not.toHaveProperty('ssh_host_key');
});

it('the tile goes away while the key is looked at: nothing is sent for it', async () => {
  let let_go: (a: FixtureAnswer) => void = () => {};
  answer = () => new Promise<FixtureAnswer>((r) => { let_go = r; });
  const v = show();
  await again();
  await waitFor(() => expect(commands).toHaveLength(1));
  v.unmount();
  let_go(said(`${asKnown}S ${KEY} ${PRINT}\n`));
  await new Promise((r) => setTimeout(r, 50));
  expect(created).toHaveLength(0);
});

it('a tile whose first connection went as root goes as before, with no question', async () => {
  show({ host: 'db.example.com', user: 'ops', port: 2222 });
  await again();
  expect(await screen.findByText('the frame')).toBeInTheDocument();
  expect(created).toEqual([{ terminal_id: 5, exclusive: true, ssh_host: 'db.example.com', ssh_user: 'ops', ssh_port: 2222 }]);
  expect(commands).toHaveLength(0);
});
