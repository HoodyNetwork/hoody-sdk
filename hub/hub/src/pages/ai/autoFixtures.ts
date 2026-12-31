// Fake agent answers for the AI tab's screens, for hub:dev, the shots and the specs: the Automations
// lists (workflows, loops with their changes (each answered ok, a new loop made), TODOs with
// their actions, each answered ok; `many` adds rows past one page of 50), Agents (create and list, with the tool
// catalogue its tools editor reads) and Rules & safety (one pause per computer that a PUT changes, and a one-page
// stop). Names from the fixture world (atlas, Ada).
import { agent, answers, fixtureWorld, isRecord, reply, versionRoute, type FixtureRequest, type FixtureRule } from '@core';
import { loopRoutes } from './auto/loops/data';
import { editRoutes } from './auto/loops/edit';
import { routes } from './routes';
import { actionRoutes } from './auto/todos/actions';
import { answerRoute } from './auto/todos/answer';
import { todoRoutes } from './auto/todos/data';
import { workflowRoutes } from './auto/workflows/data';
import { WF_HIDDEN_CAP } from './auto/workflows/logic';
import { actionRoutes as runActionRoutes } from './auto/workflows/runActions';
import { runStartRoutes } from './auto/workflows/runApi';
import { runRoutes } from './auto/workflows/runsData';
import { sourceRoutes } from './auto/workflows/sourceApi';
import { agentCreateRoute, agentNameValid } from './agents/create';
import { toolsRoutes } from './agents/toolsApi';
import { TOOL_CATALOGUE } from './agents/toolsFixtures';

/** The last path segment: the id of a by-id read. */
const lastPart = (r: FixtureRequest) => decodeURIComponent(r.path.split('/').pop() ?? '');
/** The fixture world's own words (data the agent would send, never Hub copy). */
const WORDS = {
  timing: 'Fix rounding of response times',
  release: 'Decide the release date',
  requests: 'Migrate the requests table',
  changelog: 'Write the changelog',
  banner: 'Update the release banner',
  support: 'Answer the support email',
  backup: 'Check the nightly backup',
  notes: 'Notes from Ada.',
  started: 'Started.',
  finished: 'The banner names the new version. Checked on the start page and on a phone.',
  general: 'The everyday working agent',
  reviewer: 'Reviews a change before it ships',
  app: 'Answers my-app questions',
};
const pad = (i: number) => String(i).padStart(2, '0');
const AGO = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

// ── Loops ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const loop = (o: Record<string, unknown>): Record<string, unknown> => ({
  interval_ms: 1_800_000, max_runs: 50, run_count: 7, paused: false, state: 'running', realm: 'global', spent_usd: 0.04,
  created_at: AGO(600), last_run_at: AGO(12), next_in_ms: 1_080_000, ...o,
});

/** The default world: one loop of each group (active, paused, over). */
export function loopSeed(many = false) {
  const base = [
    loop({ id: 'loop_ci', session_id: 'sess_ci', prompt: 'Check CI on main and fix a red build' }),
    loop({ id: 'loop_deps', session_id: 'sess_deps', prompt: 'Look for dependency updates', paused: true, state: 'paused', run_count: 3 }),
    loop({ id: 'loop_docs', session_id: 'sess_docs', prompt: 'Proofread the docs', state: 'ended', stop_reason: 'max_runs', run_count: 50 }),
  ];
  if (!many) return base;
  return [...base, ...Array.from({ length: 57 }, (_, i) => loop({ id: `loop_${pad(i + 1)}`, session_id: `sess_${pad(i + 1)}`, prompt: `Report on the my-app build ${pad(i + 1)}` }))];
}

const CHATS: Record<string, string> = { sess_ci: 'Keep main green', sess_deps: 'Dependency updates', sess_docs: 'Docs pass' };

/** `fail`: the loops listing answers a server error (the list's error view); 'refused': the agent answers and refuses it. */
export function loopRules(o: { many?: boolean; fail?: boolean | 'refused' } = {}): FixtureRule[] {
  return [
    reply(loopRoutes.loops, () => (o.fail === 'refused' ? answers.refused(403, 'forbidden') : o.fail ? answers.refused(503, 'server_error') : answers.ok({ items: loopSeed(o.many) }))),
    // Only the loops' own chats (`sess_…`): the AI pane's chats (`s-…`, fixtures.chats.ts) answer with their whole row, model included.
    reply(agent.agentRoutes.session, (r) => {
      const id = lastPart(r);
      return answers.ok({ session: { id, name: CHATS[id] ?? '', first_message: `Loop chat ${id}` } });
    }, { when: (r) => lastPart(r).startsWith('sess_') }),
    // A chat's own loops, and every change answered ok (the list does not move: a reply is the proof).
    reply(agent.sessionRoutes.loops, (r) => {
      // The kit list envelope, whole (limit 0): the change store refuses a listing whose meta.total disagrees.
      const items = loopSeed(o.many).filter((l) => l.session_id === r.path.split('/').at(-2));
      return answers.ok({ items, meta: { total: items.length } });
    }),
    reply(editRoutes.update, answers.ok({ status: 'ok' })),
    reply(editRoutes.runNow, answers.ok({ status: 'ok' })),
    reply(editRoutes.remove, answers.ok({ status: 'ok' })),
    reply(editRoutes.create, (r) => answers.ok({ status: 'ok', loop: loop({ id: 'loop_new', session_id: r.path.split('/').at(-2), prompt: String((r.body as { prompt?: unknown } | null)?.prompt ?? ''), created_at: new Date().toISOString() }) })),
  ];
}

// ── TODOs ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

const todo = (o: Record<string, unknown>): Record<string, unknown> => ({ state: 'ready', priority: 2, realm: 'global', tags: [], comment_count: 0, updated_at: AGO(30), ...o });

/** The first TODO's proposed runs: [id, agent]. */
const PROPOSALS: ReadonlyArray<readonly [string, string]> = [['prop_1', 'implementer'], ['prop_2', 'reviewer']];

export function todoSeed(many = false) {
  const base = [
    // Its two proposed runs (PROPOSALS, in its thread) wait for a person: the list row's count puts it on Waiting for you.
    // todoRules recounts it from the decisions made, as the agent does (it omits the count when none waits).
    todo({ id: 'todo_1', num: 1, title: WORDS.timing, priority: 1, tags: ['my-app'], pending_proposals: PROPOSALS.length }),
    todo({ id: 'todo_2', num: 2, title: WORDS.release, needs_human: true, question_for_human: 'Ship on Friday or Monday?' }),
    todo({ id: 'todo_3', num: 3, title: WORDS.requests, state: 'in_progress', lease: { holder: 'worker' } }),
    todo({ id: 'todo_4', num: 4, title: WORDS.changelog, state: 'done', closed_at: AGO(90) }),
    // An agent finished it: a person accepts it or sends it back (Waiting for you). Two are on To do.
    todo({ id: 'todo_5', num: 5, title: WORDS.banner, priority: 3, state: 'review' }),
    todo({ id: 'todo_6', num: 6, title: WORDS.support, priority: 2, tags: ['support'] }),
    todo({ id: 'todo_7', num: 7, title: WORDS.backup, priority: 3 }),
  ];
  if (!many) return base;
  return [...base, ...Array.from({ length: 56 }, (_, i) => todo({ id: `todo_x${pad(i + 1)}`, num: 10 + i, title: `Tidy the my-app page ${pad(i + 1)}`, priority: 3 }))];
}

/** `steps`: what the first TODO's two proposals are instead of runs: single steps kept for a person's yes, with why (argue-rest's
 *  contract: `action` run_step, `step.kinds`, `step.facts`, `step.max_charge_cents`): one that does two things, and a purchase. */
const STEPS: Readonly<Record<string, Record<string, unknown>>> = {
  prop_1: {
    action: 'run_step', agent: '', prompt: 'hoody firewall reset --computer 65f1c0ffee00000000000012 --yes',
    step: {
      kinds: ['opens', 'lifts_block'], tool: 'bash', input: {}, text: '', folder: '/home/user/my-app', task_sum: 'x',
      facts: [{ name: 'Why', value: 'this removes every firewall rule of a computer' }, { name: '65f1c0ffee00000000000012', value: 'computer "my-computer"' }],
    },
  },
  prop_2: {
    action: 'run_step', agent: '', prompt: 'hoody domains register pebble-lantern.example --years 1 --max-charge-cents 1240 -y',
    step: { kinds: ['buy'], tool: 'bash', input: {}, text: '', folder: '/home/user/my-app', task_sum: 'x', max_charge_cents: 1240, facts: [{ name: 'Why', value: 'this can cost money' }] },
  },
};

export function todoRules(o: { many?: boolean; steps?: boolean } = {}): FixtureRule[] {
  // The held TODO's run, and its run_end once Cancel run is answered (cancel's outcome is that entry); each
  // proposal reads as it was decided (a decided proposal is no longer offered).
  let cancelled = false;
  const decided: Record<string, string> = {};
  // What a person decided about a TODO, and wrote on it.
  const moved: Record<string, Record<string, unknown>> = {};
  const wrote: Record<string, Array<Record<string, unknown>>> = {};
  // The list row and the thread count from the same decisions: approving or denying one shows 1, then 0 (the row
  // leaves Waiting for you).
  const seed = () => todoSeed(o.many).map((t) => (t.id === 'todo_1' ? { ...t, pending_proposals: PROPOSALS.filter(([pid]) => !decided[pid]).length } : t)).map((t): Record<string, unknown> => ({ revision: 1, content_rev: 1, ...t, ...moved[String(t.id)] }));
  const decide = (status: string) => (r: FixtureRequest) => ((decided[decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '')] = status), answers.ok({ status: 'ok' }));
  return [
    reply(todoRoutes.revision, () => answers.ok({ revision: 7 })),
    reply(todoRoutes.list, () => answers.ok({ items: seed().filter((t) => !('tombstone' in t)), revision: 7 })),
    reply(todoRoutes.todo, (r) => {
      const id = lastPart(r);
      const t = seed().find((x) => x.id === id);
      if (!t) return answers.refused(404, 'not_found');
      // The first TODO has two runs waiting for approval.
      const prop = (pid: string, agent: string) => ({ id: pid, action: 'run_worker', agent, prompt: WORDS.timing, status: decided[pid] ?? 'pending', todo_revision: 0, created_at: AGO(20), expires_at: AGO(-600), ...(o.steps ? STEPS[pid] : {}) });
      const proposals = id === 'todo_1' ? PROPOSALS.map(([pid, who]) => prop(pid, who)) : undefined;
      const timeline: Array<Record<string, unknown>> = [{ id: 'e1', ts: AGO(30), kind: 'comment', actor: { kind: 'human' }, body: WORDS.started }];
      if (id === 'todo_5') timeline.push({ id: 'e2', ts: AGO(12), kind: 'run_end', actor: { kind: 'worker' }, body: WORDS.finished, meta: { outcome: 'done', session: 'sess_w5' } });
      timeline.push(...(wrote[id] ?? []));
      let lease = t.lease;
      if (id === 'todo_3') {
        timeline.push({ id: 'e2', ts: AGO(10), kind: 'run_start', actor: { kind: 'worker' }, meta: { session: 'sess_w3' } });
        // As the agent writes it today: the release's run_end names no session, so the Hub cannot
        // tell it is this run's and the cancel stays unsure until the agent's run_end names its session.
        if (cancelled) timeline.push({ id: 'e3', ts: AGO(0), kind: 'run_end', actor: { kind: 'human' }, meta: { outcome: 'cancelled' } });
        lease = cancelled ? undefined : { daemon_id: 'd1', session_id: 'sess_w3', acquired_at: AGO(10), expires_at: AGO(-2) };
      }
      // As the agent answers getTodo (status ok and the record): the actions read no evidence from an
      // answer without it (actions.ts seenOf).
      return answers.ok({ status: 'ok', todo: { ...t, lease, body: WORDS.notes, proposals, timeline } });
    }),
    reply(answerRoute, (r) => {
      const id = decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '');
      (wrote[id] ??= []).push({ id: `c${(wrote[id]?.length ?? 0) + 1}`, ts: AGO(0), kind: 'comment', actor: { kind: 'human' }, body: String((r.body as { text?: unknown } | undefined)?.text ?? '') });
      moved[id] = { ...moved[id], needs_human: false, question_for_human: '' };
      return answers.ok({ status: 'ok' });
    }),
    reply(actionRoutes.move, (r) => {
      const id = lastPart(r);
      moved[id] = { ...moved[id], state: (r.body as { state?: unknown } | undefined)?.state, needs_human: false, question_for_human: '', content_rev: 2, revision: 2 };
      return answers.ok({ status: 'ok' });
    }),
    reply(actionRoutes.archive, (r) => {
      const id = decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '');
      moved[id] = { ...moved[id], tombstone: true };
      return answers.ok({ status: 'ok' });
    }),
    // Every action answered ok; Run and Approve by their reply, Cancel run by the run_end it writes.
    reply(actionRoutes.run, answers.ok({ job_id: 'job_fx', session_id: 'sess_worker' })),
    reply(actionRoutes.cancelRun, () => ((cancelled = true), answers.ok({ status: 'ok' }))),
    reply(actionRoutes.approve, decide('approved')),
    reply(actionRoutes.deny, decide('denied')),
  ];
}

// ── Workflows ─────────────────────────────────────────────────────────────────────────────────────────────────────────

type SeedStep = { id: string; type: string; parallel?: boolean; next: { to: string }[] };
const seedStep = (id: string, type: string, ...to: string[]): SeedStep => ({ id, type, ...(to.length > 1 ? { parallel: true } : {}), next: to.map((x) => ({ to: x })) });
const wf = (name: string, summary: string, o: Record<string, unknown> = {}, steps: SeedStep[] = [seedStep('plan', 'agent', 'check'), seedStep('check', 'bash')]): Record<string, unknown> => ({
  name, summary, realm: 'global', entry_point: 'plan', step_count: steps.length, steps, ...o,
});

export function workflowSeed(many = false) {
  const base = [
    wf('release', 'Cut a release of my-app', {}, [seedStep('plan', 'agent', 'check'), seedStep('check', 'bash', 'build', 'notes'), seedStep('build', 'bash', 'publish'), seedStep('notes', 'agent', 'publish'), seedStep('publish', 'bash')]),
    wf('review-pr', 'Review a pull request', { project: true, realm: fixtureWorld.realms[0]!.id }, [seedStep('plan', 'agent', 'check'), seedStep('check', 'bash', 'comment'), seedStep('comment', 'agent')]),
    wf('fix-ci', 'Find and fix a red build', { system: true }, [seedStep('plan', 'agent', 'fix'), seedStep('fix', 'agent', 'check'), seedStep('check', 'bash', 'push'), seedStep('push', 'bash')]),
    wf('triage', 'Sort new issues', { system: true, customized: true }),
  ];
  if (!many) return base;
  return [...base, ...Array.from({ length: 56 }, (_, i) => wf(`report-${pad(i + 1)}`, `Weekly report ${pad(i + 1)}`))];
}

/** A listed workflow's definition: the same steps with what they are told and what they run. */
const definitionOfSeed = (w: Record<string, unknown>) => ({
  name: w.name,
  summary: w.summary,
  entry_point: 'plan',
  steps: (w.steps as SeedStep[]).map((x) => ({
    id: x.id, type: x.type,
    ...(x.type === 'agent' ? { agent: 'general', prompt: x.id === 'plan' ? `${String(w.summary)}. Say what has to be done and do it.` : `Do the step ${x.id}.` } : { command: x.id === 'check' ? 'bun test && git status --short' : `bun run ${x.id}` }),
    ...(x.next.length ? { next_steps: x.next.map((n) => n.to) } : {}),
  })),
});

/** `hiddenCap`: the agent reports workflow_hidden (its version answer carries only that capability, so a
 *  world that needs others does not take it) and fix-ci is hidden from its list. Off by default: today's agent. */
export function workflowRules(o: { many?: boolean; hiddenCap?: boolean } = {}): FixtureRule[] {
  const seed = () => workflowSeed(o.many).map((w) => (o.hiddenCap && w.name === 'fix-ci' ? { ...w, hidden: true } : w));
  return [
    ...(o.hiddenCap ? [reply(versionRoute, answers.ok({ capabilities: [{ name: WF_HIDDEN_CAP, supported: true, available: true }] }))] : []),
    reply(workflowRoutes.list, () => answers.ok({ items: seed() })),
    reply(workflowRoutes.get, (r) => {
      const name = lastPart(r);
      return seed().some((w) => w.name === name) ? answers.ok({ output: { name } }) : answers.refused(404, 'not_found');
    }),
    reply(sourceRoutes.hide, (r) => {
      const name = decodeURIComponent(r.path.split('/').at(-2) ?? '');
      const hidden = isRecord(r.body) && r.body.hidden === true;
      return answers.ok({ status: 'ok', name, hidden, hidden_workflows: hidden ? [name] : [] });
    }),
    // Its text, as the agent writes it: the revision in the first line, then the definition.
    reply(sourceRoutes.get, (r) => {
      const w = seed().find((x) => x.name === lastPart(r));
      return w ? answers.ok({ output: `revision: sample-1\n${JSON.stringify(definitionOfSeed(w), null, 2)}` }) : answers.refused(404, 'not_found');
    }),
  ];
}

// ── Workflow runs: the agent's snapshot, oldest first; the chats are the chat list's own sessions ───────────

export function runSeed(): Record<string, unknown>[] {
  const base = { current_idx: 1, total_steps: 2, realm: 'global' };
  // A run outside Global names its realm twice, as the agent does.
  const project = fixtureWorld.realms[0]!.id;
  const inProject = { ...base, realm: project, realm_id: project };
  return [
    { ...base, run_id: 'run-fix', workflow_name: 'fix-ci', session_id: 's-old', started_at: AGO(300), finished_at: AGO(296), status: 'failed', current_step: 'check', last_step: 'check', error: 'check exited with status 1', cost: 0.18 },
    { ...inProject, run_id: 'run-review', workflow_name: 'review-pr', session_id: 's-claude', started_at: AGO(90), finished_at: AGO(85), status: 'completed', current_step: 'check', cost: 0.04 },
    { ...base, run_id: 'run-release', workflow_name: 'release', session_id: 's-today', started_at: AGO(12), status: 'running', current_step: 'plan', cwd: '/home/ada/projects/my-app' },
    // Its chat waits for an answer (the chats' own gate), so the run reads "Needs you".
    { ...inProject, run_id: 'run-comment', total_steps: 3, current_idx: 2, workflow_name: 'review-pr', session_id: 's-wait', started_at: AGO(6), status: 'running', current_step: 'comment', cwd: '/home/ada/projects/my-app' },
  ];
}

/** What a finished run left (getWorkflowRun): its output and the outputs its workflow names. */
const RUN_LEFT: Record<string, Record<string, unknown>> = {
  'run-review': { output: 'The change is ready: 4 files read, 12 tests passed.', outputs: { verdict: 'approve' } },
};
/** A run's steps (getWorkflowRun): the seed's own rows, the steps they finished. */
const RUN_STEPS: Record<string, Record<string, unknown>[]> = {
  'run-fix': [
    { step_id: 'plan', success: true, duration_ms: 41_000, input_tokens: 5120, output_tokens: 830 },
    { step_id: 'check', success: false, duration_ms: 2_300, error: 'check exited with status 1', output: 'src/timing.ts:41 duration is not a number\n1 error\n' },
  ],
  'run-review': [{ step_id: 'plan', success: true, duration_ms: 20_000, input_tokens: 2048, output_tokens: 310, output: 'Read 4 changed files and looked for missing tests.' }, { step_id: 'check', success: true, duration_ms: 900, output: '12 passed\n', output_truncated: true }],
  'run-release': [],
  'run-comment': [{ step_id: 'plan', success: true, duration_ms: 18_000, input_tokens: 1960, output_tokens: 280 }, { step_id: 'check', success: true, duration_ms: 1_100, output: '12 passed\n' }],
};

export function runRules(): FixtureRule[] {
  return [
    reply(runRoutes.list, () => answers.ok({ items: runSeed(), meta: { total: runSeed().length } })),
    // A start answers with its chat only: the agent names the run later, in the list.
    reply(runStartRoutes.start, answers.ok({ session_id: 's-today', run_id: null })),
    reply(runActionRoutes.get, (r) => {
      const id = lastPart(r);
      const row = runSeed().find((x) => x.run_id === id);
      return row ? answers.ok({ run: { ...row, ...RUN_LEFT[id], steps: RUN_STEPS[id] ?? [] } }) : answers.refused(404, 'not_found');
    }),
  ];
}

// ── Agents ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const agentSeed = () => [
  { name: 'general', labels: ['core'], provenance: 'shipped default (embedded)', description: WORDS.general, tools: ['read_file', 'bash', 'grep', 'skill'], is_configured_default: true },
  { name: 'bot', labels: ['core'], provenance: 'product-owned (read-only)', strict_tools: true, model: 'hoody-ai/hoody-free' },
  { name: 'reviewer', labels: ['coding'], provenance: 'user (shipped default)', description: WORDS.reviewer, skills: [] },
  { name: 'my-app-support', labels: ['core'], provenance: 'user', description: WORDS.app, tools: [] },
];

/** The agents list, and the agent's tool catalogue (GET /tools) the agent page's tools editor groups. */
export function agentRules({ empty = false, createUnavailable = false } = {}): FixtureRule[] {
  const created = new Map<string, Record<string, unknown>[]>();
  const list = (r: FixtureRequest) => {
    const key = `${r.target?.container.id ?? ''}:${r.query.realm ?? ''}`;
    let rows = created.get(key);
    if (!rows) {
      rows = empty ? [] : agentSeed();
      created.set(key, rows);
    }
    return rows;
  };
  return [
    // `empty`: an agent nobody has used yet, so its other lists are empty too (these rules stand before the tab's own).
    ...(empty ? [
      reply(loopRoutes.loops, () => answers.ok({ items: [] })),
      reply(todoRoutes.list, () => answers.ok({ items: [], revision: 1 })),
      reply(workflowRoutes.list, () => answers.ok({ items: [] })),
      reply(runRoutes.list, () => answers.ok({ items: [], meta: { total: 0 } })),
    ] : []),
    reply(routes.agents, (r) => answers.ok({ items: [...list(r)] })),
    reply(agentCreateRoute, (r) => {
      const body = isRecord(r.body) ? r.body : {};
      if (createUnavailable) return answers.refused(404, 'not_found');
      const { name, frontmatter } = body;
      if (typeof name !== 'string' || !agentNameValid(name)) return answers.refused(400, 'bad_request');
      const rows = list(r);
      if (rows.some((row) => row.name === name) || name === 'bot') return answers.refused(400, 'bad_request');
      const path = `/home/ada/.hoody/agents/${name}.md`;
      rows.push({ ...(isRecord(frontmatter) ? frontmatter : {}), name, provenance: 'user', path });
      return answers.ok({ status: 'ok', path });
    }),
    reply(toolsRoutes.catalogue, () => answers.ok({ items: TOOL_CATALOGUE, meta: { total: TOOL_CATALOGUE.length } })),
  ];
}

// ── Pause and stop ────────────────────────────────────────────────────────────────────────────────────────────────────

/** `refuse`: every PUT /pause is refused (409 pause_busy), from a running (`'pause'`) or a paused (`'resume'`) start. `'stop'`: borealis gives
 *  no answer to a stop in the first eight seconds after it was asked, then it does (Try again reaches it). */
export function safetyRules(o: { refuse?: 'pause' | 'resume' | 'read' | 'stop' } = {}): FixtureRule[] {
  let askedAt = 0;
  // One pause per computer: the pause is process-wide.
  const pauses = new Map<string, { paused: boolean; since_ms: number; gen: number }>();
  const of = (r: FixtureRequest) => {
    const id = r.target?.container.id ?? '';
    if (!pauses.has(id)) pauses.set(id, o.refuse === 'resume' ? { paused: true, since_ms: 1_700_000_000_000, gen: 1 } : { paused: false, since_ms: 0, gen: 1 });
    return pauses.get(id)!;
  };
  return [
    // 'read': the pause read fails, so the state is unknown ("Pause state unknown", Try again).
    reply(agent.pauseRoutes.get, (r) => (o.refuse === 'read' ? answers.refused(503, 'unavailable') : answers.ok({ ...of(r) }))),
    reply(agent.pauseRoutes.set, (r) => {
      const p = of(r);
      if (o.refuse === 'pause' || o.refuse === 'resume') return answers.refused(409, 'pause_busy');
      const want = (r.body as { paused?: unknown } | null)?.paused === true;
      if (p.paused !== want) Object.assign(p, { paused: want, since_ms: want ? Date.now() : 0, gen: p.gen + 1 });
      return answers.ok({ ...p });
    }),
    // Every other stop is answered by the chats' own sample (parts/fixtures.chats.ts), which then lists nothing as working.
    reply(agent.stopRoutes.stop, () => answers.lost(900), {
      when: (r) => {
        if (o.refuse !== 'stop' || r.target?.container.id !== fixtureWorld.computers.find((c) => c.name === 'borealis')?.id) return false;
        askedAt ||= Date.now();
        return Date.now() - askedAt < 8_000;
      },
    }),
  ];
}
