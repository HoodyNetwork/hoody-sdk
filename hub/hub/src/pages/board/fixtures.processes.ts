// The sample's running processes: a project at work, and Hoody's own programs. A stop takes its row away, a pause marks it.
import { answers, reply, type FixtureRule } from '@core';
import { processRoutes } from './processes';
import { sentRoutes } from './sentCommands';
import { findRoute } from './terminalSearch';

const MB = 1024 * 1024;
const row = (pid: number, name: string, cmdline: string, rss: number, cpu: number, user = 'user', ppid = 1, prints = user === 'root' ? 'null' : 'pty') => ({
  pid, name, cmdline, state: 'S', ppid, user, threads: 4, cpu_percent: cpu, mem_percent: 1, vsize: rss * 4 * MB, rss: rss * MB, priority: 20, nice: 0, output_type: prints,
});
const start = () => [
  row(4121, 'node', 'node server.js --port 3000', 412, 6.2),
  row(4388, 'bun', 'bun test --watch', 236, 31.5, 'user', 4102),
  row(3990, 'chrome', '/usr/bin/chrome --type=browser', 684, 12.4),
  row(5012, 'postgres', 'postgres -D /home/user/data/pg', 148, 0.8, 'user', 1, 'file'),
  row(4102, 'bash', '-bash', 6, 0),
  row(5230, 'python3', 'python3 worker.py --queue mail', 92, 2.1),
  row(5307, 'rg', 'rg --json TODO /home/user/projects', 18, 74, 'user', 1, 'pipe'),
  row(5444, 'redis-server', 'redis-server *:6379', 12, 0.3),
  row(1, 'init', '/sbin/init', 9, 0, 'root', 0),
  row(612, 'cron', '/usr/sbin/cron -f', 3, 0, 'root'),
  row(655, 'sshd', 'sshd: /usr/sbin/sshd -D', 7, 0, 'root'),
  row(701, 'hoody-terminal', '/hoody/bin/hoody-terminal', 38, 0.6, 'root'),
  row(702, 'hoody-files', '/hoody/bin/hoody-files', 31, 0.2, 'root'),
];
let rows = start();
/** Tests: every signal sent in this run, and the list as it was at first. */
export const signals: unknown[] = [];
export function resetProcesses(): void { rows = start(); signals.length = 0; }
const pidOf = (body: unknown): number => Number((body as { pid?: unknown } | null)?.pid);
const mark = (state: string) => (r: { body: unknown }) => {
  rows = rows.map((x) => (x.pid === pidOf(r.body) ? { ...x, state } : x));
  return answers.ok({ success: true, operation: state === 'T' ? 'freeze' : 'unfreeze', affected_pids: [pidOf(r.body)], skipped: [], message: 'ok' });
};

export const processRules: readonly FixtureRule[] = [
  reply(processRoutes.list, () => answers.ok({ process_count: rows.length, total_processes: rows.length, processes: rows })),
  reply(processRoutes.signal, (r) => {
    signals.push(r.body);
    if (pidOf(r.body) < 1000) return answers.refused(403, 'PERMISSION_DENIED');
    rows = rows.filter((x) => x.pid !== pidOf(r.body));
    return answers.ok({ success: true, message: 'ok', affected_pids: [pidOf(r.body)] });
  }),
  reply(processRoutes.freeze, mark('T')),
  reply(processRoutes.unfreeze, mark('S')),
  reply(findRoute, (r) => {
    const words = (/\\Q(.*)\\E/.exec(r.query.pattern ?? '')?.[1] ?? '').toLowerCase();
    const hits = PRINTED.flatMap((text, i) => (text.toLowerCase().includes(words) ? [{ row: i - PRINTED.length + 6, col: 0, length: text.length, text }] : []));
    return answers.ok({ pattern: r.query.pattern, scope: 'all', hits, total: hits.length, truncated: false, deadline_exceeded: false });
  }),
  reply(sentRoutes.list, () => answers.ok({ terminal_id: '1', command_count: SENT.length, commands: SENT.map(({ stdout: _, ...x }) => x) })),
  reply(sentRoutes.result, (r) => {
    const id = (r.path.split('?')[0] ?? '').split('/').pop();
    const found = SENT.find((x) => x.command_id === id);
    return found ? answers.ok({ ...found, terminal_id: '1', stderr: '', stdout_truncated: false, stderr_truncated: false }) : answers.refused(404, 'COMMAND_NOT_FOUND');
  }),
];
/** What programs sent to the sample's terminal, the oldest first, as the terminal program lists it. */
const sent = (id: number, minutes: number, command: string, stdout: string, over: Record<string, unknown> = {}) => ({
  command_id: String(id), command, status: 'completed', start_time: Math.floor(Date.now() / 1000) - minutes * 60, exit_code: 0, completion: 'marker', timed_out: false, cancelled: false, started: true, stdout, ...over,
});
const SENT = [
  sent(41, 190, 'git pull --ff-only', 'Updating 4c1e0b2..9f7d3aa\nFast-forward\n src/start.tsx | 12 +++++++-----\n 1 file changed, 7 insertions(+), 5 deletions(-)\n'),
  sent(42, 188, 'bun install', '128 packages installed [1.92s]\n'),
  sent(43, 64, 'bun test', 'src/start.test.tsx:\n(fail) start > shows the newest project first [4.12ms]\n\n 41 pass\n 1 fail\n', { exit_code: 1 }),
  sent(44, 31, 'bun run build', 'vite v7.2.4 building for production...\n312 modules transformed.\ndist/index.html 0.46 kB\nbuilt in 2.41s\n'),
  sent(45, 2, 'bun test --watch', 'src/start.test.tsx:\n 42 pass\n 0 fail\n', { status: 'running', exit_code: null, completion: null }),
];
/** What the sample's terminal has printed, the oldest line first: its end is what Drawn.tsx shows of Terminal 1. */
const PRINTED = [
  'bun install v1.3.5', '+ vite@7.2.4', '128 packages installed [1.92s]', '$ vite --port 3000', 'error when starting dev server:', 'Error: Port 3000 is already in use',
  'error: script "dev" exited with code 1', '$ vite --port 3000', '  VITE ready in 212 ms', '  Local: http://localhost:3000/', '09:41:07 [vite] hmr update /src/app.tsx', '09:41:32 [vite] hmr update /src/start.tsx',
];
