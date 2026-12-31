// Sample data only: a Bot's whole log, its older saved part and the conversations of its agents, as Export asks for them.
import { agent, answers, reply, type FixtureRequest, type FixtureRule } from '@core';
import { exportRoutes } from '@kit';
import type { LogRow } from '../data';

interface SampleAgent { id: string; title: string; asked: string; steps: readonly (readonly [command: string, output: string])[]; said: string }
const AGENTS: readonly SampleAgent[] = [
  { id: 'export-a1', title: 'Deploy the staging site', asked: 'Deploy the staging site, and ask before you change anything that runs.', steps: [['tail -n 40 deploy/last.log', 'step 7 of 9: build\nerror: out of memory'], ['cat deploy/web.yaml', 'memory: 1Gi']], said: 'The build ran out of memory. With 2 GB it should pass. I wait for your yes.' },
  { id: 'export-a2', title: 'Fix the failing sign-up tests', asked: 'Two sign-up tests fail since yesterday. Find out why and repair them.', steps: [['bun test signup', '2 fail\n41 pass'], ['git log --oneline -3 src/signup', '9c1e2aa Shorter session names']], said: 'Both tests still looked for the old session name. They pass now.' },
  { id: 'export-a3', title: 'Plan the backup job', asked: 'Plan a backup that runs every night.', steps: [['df -h /home', '/dev/vda1  40G  21G  19G  53% /home']], said: 'The backup job runs every night at 02:00 and keeps seven days.' },
];
const minutes = (at: string, n: number) => new Date(Date.parse(at) + n * 60_000).toISOString();
const role = (r: LogRow) => (r.kind === 'user' ? 'user' : r.kind === 'bot' ? 'bot' : 'event');
const last = (path: string, back: number) => decodeURIComponent(path.split('/').at(-back) ?? '');
const OLDER = 340;

export function exportRules(rowsOf: (bot: string) => readonly LogRow[] | undefined, realm: string): FixtureRule[] {
  const found = (r: FixtureRequest) => AGENTS.find((a) => a.id === last(r.path, 2));
  const when = (r: FixtureRequest) => found(r) !== undefined;
  const chief = (r: FixtureRequest) => last(r.path, 2) === 'chief';
  const none = { items: [], has_more: false, next_since: 0 };
  return [
    reply(exportRoutes.log, (r) => {
      const items = (rowsOf(last(r.path, 2)) ?? []).map((x) => ({ seq: x.seq + 1000, role: role(x), at: x.at, text: x.text }));
      return answers.ok({ items, has_more: false, next_since: items.at(-1)?.seq ?? 0 });
    }),
    reply(exportRoutes.archive, (r) => {
      const first = rowsOf(last(r.path, 2))?.[0]?.at;
      if (!chief(r) || !first) return answers.ok(none);
      const items = Array.from({ length: OLDER }, (_, i) => ({ seq: i + 1, role: i % 2 ? 'bot' : 'user', at: minutes(first, (i - OLDER) * 240), text: i % 2 ? 'All checks passed.' : 'Is the nightly build green?' }));
      return answers.ok({ items, has_more: false, next_since: OLDER });
    }),
    reply(exportRoutes.delegates, (r) => answers.ok({ items: chief(r) ? AGENTS.map((a) => ({ session_id: a.id, title: a.title })) : [] })),
    reply(agent.sessionRoutes.transcript, (r) => {
      const a = found(r)!;
      const blocks = a.steps.flatMap(([command, output], i) => [
        { kind: 'tool_use', tool_id: `t${i}`, tool_name: 'bash', input: { command } }, { kind: 'tool_result', tool_id: `t${i}`, tool_name: 'bash', output }]);
      return answers.ok({
        session_id: a.id, realm, name: a.title, model: 'hoody-ai/hoody-free', cwd: '/home/user/my-app', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1],
        messages: [{ role: 'user', blocks: [{ kind: 'text', text: a.asked }] }, { role: 'assistant', blocks: [...blocks, { kind: 'text', text: a.said }] }],
      });
    }, { when }),
    reply(agent.autoReviewRoutes.tasks, () => answers.ok({ items: [] }), { when }),
    reply(agent.usageRoutes.session, () => answers.ok({ items: [], totals: {}, has_more: false, next_after_id: 0 }), { when }),
  ];
}
