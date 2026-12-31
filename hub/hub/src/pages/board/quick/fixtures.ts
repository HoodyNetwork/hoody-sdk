// Demo answers of "Connect to an SSH server", for the Board and for the pages the window opens over: a terminal that takes a password
// or a key, a server never seen before (known once the person said yes), and one that shows another key than last time
// (its name begins with "changed"), and one that does not answer the check ("silent"). The password "wrong" is refused.
import { answers, boardFixtureRoute, reply } from '@core';
import { CAPABILITIES_PATH } from '../parts/sshAs';
import { endedRoute, screenRoute } from '../parts/sshEnds';
import { hostKeyRoute } from '../parts/sshHostKey';
import { SESSIONS_PATH } from '../termSessions';

/** The ssh sessions made in this run, by number. */
export const madeSsh = new Map<number, Record<string, unknown>>();
const trusted = new Set<string>();
export function resetSshDemo(): void { madeSsh.clear(); trusted.clear(); }

export function makeSsh(b: Record<string, unknown>): void {
  const n = Number(b.terminal_id);
  if (typeof b.ssh_host !== 'string' || madeSsh.has(n)) return;
  madeSsh.set(n, {
    id: String(n), terminal_id: String(n), shell: 'bash', is_active: b.ssh_password !== 'wrong', daemon_program: false, is_ephemeral: false, is_ssh: true, client_count: 0,
    last_activity: Math.floor(Date.now() / 1000) - 1, cwd: '/home/user', ssh_host: b.ssh_host, ssh_user: b.ssh_user, ssh_port: b.ssh_port,
  });
}

const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDemoDemoDemoDemoDemoDemoDemoDemoDemoDemoDemo';
const PRINT = 'SHA256:q3vR8mZkT1xYw0nB5sLd7HfJ2cPgU9aEoKiVtXyWzQ4';
const ran = (out: string) => answers.ok({ mode: 'raw', completion: 'exited', exit_code: 0, stdout_b64: btoa(out), stderr_b64: '' }, 400);

/** What the window asks beside the sessions themselves. */
export const sshAsks = [
  reply(boardFixtureRoute('terminal', 'GET', CAPABILITIES_PATH), answers.ok({ service: 'terminal', features: { ssh_user_switch: true } })),
  reply(hostKeyRoute, (req) => {
    const command = String((req.body as { command?: unknown } | null)?.command ?? '');
    const host = /^h='([^']+)'/.exec(command)?.[1] ?? '';
    if (command.includes("\nk='")) { trusted.add(host); return ran(''); }
    if (host.startsWith('silent')) return ran('');
    const known = trusted.has(host) ? `K ${host} ${KEY}\n` : host.startsWith('changed') ? `K ${host} ssh-ed25519 AAAAOther\n` : '';
    return ran(`${known}S ${KEY} ${PRINT}\n`);
  }),
  reply(screenRoute, (req) => answers.ok({ terminal_id: req.query.terminal_id, lines: madeSsh.get(Number(req.query.terminal_id))?.is_active ? ['ops@db:~$'] : ['Permission denied'] })),
  reply(endedRoute, (req) => { madeSsh.delete(Number(req.path.split('/').pop())); return answers.ok({ success: true }); }),
];

/** The same with the sessions and the create, for a page that is not the Board. */
export const sshBeside = [
  ...sshAsks,
  reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), () => answers.ok([...madeSsh.values()])),
  reply(boardFixtureRoute('terminal', 'POST', '/api/v1/terminal/create'), (req) => { makeSsh((req.body ?? {}) as Record<string, unknown>); return answers.ok({ success: true, incarnation: 'b'.repeat(32) }); }),
];
