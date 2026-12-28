import { buyerFixtures } from '@core';
// Fake-API states of the bots page for hub:dev, hub:shots, tests and specs.
// The list states (many, empty, none running, partial, error, pending) and the Bot states
// (waiting for approval or an answer, gate recovery, working, paused, link and key states,
// chat app states) all build on one base dataset; each state changes only what it names.
import { fixtureWorld, answers, botsListRoute, hostEnv, manyComputers, lifecycleFixtures, providers, reply, versionRoute, worldColours, plan, type FixtureRequest, type FixtureRule, agent } from '@core';
import { botMessageByKey } from '@ask/io';
import { defineFixtures, fixtureStore, type StateOpen } from '@app/fixtures';
import { folderRoute, rootRoute } from '../files/fixtures.links';
import { ROUTES, logOf, delegateOf } from './data';
import { filePolicyOf, fileUsageOf, objectOf, type InlineFile } from './files.logic';
import { channelFailure, NO_HOME_ROW } from './channelLog';
import type {
  AgentLoginSay,
  AudioModel,
  BotLink,
  BotRow,
  BotView,
  Channel,
  ChannelKind,
  ChannelSettings,
  ChannelSetup,
  Computer,
  Delegate,
  Gate,
  HelperAgents,
  LinkKey,
  LinkOffer,
  LogPage,
  LogRow,
  MintResult,
  ModelRow,
  NewBotResult,
  RealmInfo,
  SpeechConfig,
  Voice,
  VoiceCheck,
} from './data';
import type { SettingsView } from './chatSettings';
import type { BotFeed } from './inFeed';
import { listedOf, type BotFiles, type ListedFiles } from './made.logic';
import { MADE_TASKS, MANY_TASKS, lostRows, manyRows, sampleBytes, sampleFull, sampleMany, sampleNone, sharedFolders, sharedRows, type SampleRow } from './made/fixtures';
import { botKey, statusOf } from './logic';
import { specLabel } from './models.logic';
import { lineCut } from './gateWhole';
import { countryFlag, loadCatalogue7k } from '@kit';
import { samplePlay } from './ready/samplePlay';
import { installReadySample } from './ready/sampleSeam';

// The ready-made Bots (ready/): which are shown, and how an Add ends in the state shown now.
installReadySample(samplePlay(() => fixtureStore.get()));

const R_MAIN = 'a1b2c3d4e5f60718293a4b5c';
const R_LAB = 'c0ffee00c0ffee00c0ffee01';
const NOW = Date.UTC(2026, 9, 23, 3, 40);
const ago = (min: number): string => new Date(NOW - min * 60_000).toISOString();

// The shared fixture world: computers atlas (current), boreal and cinder; realms Acme client and
// Personal; account Ada.
const computers: Computer[] = [
  { id: 'c-atlas', name: 'atlas', server: 'n12', placement: { display: fixtureWorld.servers[0]!.display_name, city: 'Singapore' }, flag: countryFlag('SG'), state: 'running', listState: 'ok', suspended: 0, hasMore: false, realmIds: [R_MAIN] },
  { id: 'c-boreal', name: 'boreal', server: 'f4', placement: { display: fixtureWorld.servers[1]!.display_name, city: 'Frankfurt' }, flag: countryFlag('DE'), state: 'stopped', listState: 'ok', suspended: 0, hasMore: false },
  { id: 'c-cinder', name: 'cinder', server: 'a2', placement: { display: fixtureWorld.servers[2]!.display_name, city: 'Ashburn' }, flag: countryFlag('US'), state: 'running', listState: 'ok', suspended: 0, hasMore: true, realmIds: [R_LAB] },
];

const realms: RealmInfo[] = [
  { id: R_MAIN, name: 'Acme client', isGlobal: false },
  { id: R_LAB, name: 'Personal', isGlobal: false },
  { id: 'global', name: 'Global', isGlobal: true },
];

const models: ModelRow[] = [
  { spec: 'hoody-ai/hoody-free', label: 'Hoody Free', provider: 'hoody-ai', providerLabel: 'Hoody AI', source: 'provider', ready: 'ready', computerDefault: true },
  { spec: 'hoody-ai/hoody-fast', label: 'Hoody Fast', provider: 'hoody-ai', providerLabel: 'Hoody AI', source: 'provider', ready: 'ready', computerDefault: false },
  { spec: 'openai/gpt-5', label: 'GPT-5', provider: 'openai', providerLabel: 'OpenAI', source: 'provider', ready: 'needs_key', computerDefault: false, reasoning: true },
  { spec: 'google/gemini-3-pro', label: 'Gemini 3 Pro', provider: 'google', providerLabel: 'Google', source: 'provider', ready: 'unknown', computerDefault: false },
  { spec: 'fusion/best-of-three', label: 'Best of three', provider: 'fusion', providerLabel: 'Ensembles', source: 'fusion', ready: 'ready', computerDefault: false },
];

/**
 * What the model picker reads from the computer's agent for readiness: the providers with their status, the models, the ready
 * models (?ready=true) and the version. Without them the picker reads readiness as failed and offers only Try again. As a
 * current agent, each provider names how it is connected: OpenAI by a key or the ChatGPT sign-in, the others by a key.
 */
const providerRulesFor = (list: readonly ModelRow[], delayMs?: number): FixtureRule[] => {
  const ids = [...new Set(list.map((m) => m.provider))];
  const provs = ids.map((id) => {
    const rows = list.filter((m) => m.provider === id);
    const state = rows.some((m) => m.ready === 'ready') ? 'ready' : rows.some((m) => m.ready === 'needs_key') ? 'needs_key' : 'unknown';
    return { id, prefix: `${id}/`, display_name: rows[0]?.providerLabel ?? id, status: { state, via: id === 'hoody-ai' ? 'included' : 'stored_key', methods: id === 'hoody-ai' ? [] : id === 'openai' ? ['api_key', 'signin'] : ['api_key'] } };
  });
  // An ensemble is ready through its members, so the fixture ensembles name the ready models of their computer.
  const members = list.filter((m) => m.source === 'provider' && m.ready === 'ready').map((m) => m.spec);
  const all = list.map((m) => (m.source === 'fusion' ? { spec: m.spec, display_name: m.label, source: 'fusion', members } : { spec: m.spec, display_name: m.label }));
  const ready = all.filter((m) => list.find((x) => x.spec === m.spec)?.ready === 'ready');
  return [
    // A current agent: it runs the ChatGPT sign-in, and nobody has signed in yet.
    reply(providers.providerRoutes.version, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: providers.CAPS.device, supported: true, available: true }] })),
    reply(providers.providerRoutes.auth, answers.ok({ auth: { ready: false, api_key_stored: false, oauth_stored: false } })),
    reply(providers.providerRoutes.oauthStart, answers.ok({ job_id: 'job-1', user_code: 'ABCD-1234', verification_uri: 'https://auth.openai.com/codex/device' })),
    reply(providers.providerRoutes.oauthPoll, answers.ok({ state: 'pending', user_code: 'ABCD-1234', verification_uri: 'https://auth.openai.com/codex/device' })),
    reply(providers.providerRoutes.oauthCancel, answers.ok({ state: 'cancelled' })),
    reply(providers.providerRoutes.providers, answers.ok({ providers: provs }, delayMs)),
    reply(providers.providerRoutes.models, (req: FixtureRequest) => answers.ok({ models: req.query.ready === 'true' ? ready : all }, delayMs)),
  ];
};
/** Claude Code and Antigravity are installed and signed in on the sample computers. */
const signedInAgents = ['claude', 'antigravity'].map((name) => ({ name, installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, login_verified: true }));
/** Chief's own session, and the commands it waits on: a build, a scan, 24 lines, and one line of 2,000 characters. */
const CHIEF_SESSION = 'sess-chief';
const RUN_BUILD = 'npm install && npm run build';
const RUN_SCAN = 'sudo find / -xdev -type f -size +100M -printf "%s %p\\n" | sort -rn | head -20';
const RUN_LINES = Array.from({ length: 24 }, (_, i) => `mkdir -p site/part-${String(i + 1).padStart(2, '0')}`).join('\n');
const RUN_WIDE = `tar -czf backup.tgz ${Array.from({ length: 120 }, (_, i) => `photos/${2000 + i}.jpg`).join(' ')} `.padEnd(1990, 'x') + ' last-word';
/** GET /sessions/{id} of Chief's session: the approval it waits on, with the whole call. */
const sessionRule = (id: string, command: string): FixtureRule => reply(agent.agentRoutes.session, (req) => (req.path.endsWith(`/${CHIEF_SESSION}`)
  ? answers.ok({
    session: { id: CHIEF_SESSION },
    attached: true,
    pending_gate: { id, generation: 2, type: 'confirm', tool_name: 'bash', gate_cause: 'policy', risk: 'write', human_only: false, params: { command }, lease_required: false },
  })
  : answers.refused(404, 'not_found')));
const providerRules: FixtureRule[] = [...providerRulesFor(models), reply(agent.agentRoutes.acp, answers.ok({ status: 'ok', report: { agents: signedInAgents } })), sessionRule('gate-1', RUN_BUILD)];

/** A computer whose agent lists Claude Code and an Anthropic that needs a key: the chooser's Anthropic setup offers the
 *  Claude plan beside the API key (the agent names each provider's methods, as a current agent does). */
const planModels: ModelRow[] = [
  ...models,
  { spec: 'anthropic/claude-sonnet', label: 'Claude Sonnet', provider: 'anthropic', providerLabel: 'Anthropic', source: 'provider', ready: 'needs_key', computerDefault: false },
];
// As a real computer answers: it names every model, also where nobody ever signed in and the program is not there yet.
const claudeReport = (row: { installed: boolean; install_state: string; logged_in: string; enabled: boolean; startable: boolean }) => reply(agent.agentRoutes.acp, answers.ok({
  status: 'ok',
  report: { agents: [{ name: 'claude', ...row, login_verified: row.logged_in === 'logged_in', setup_user: 'ada', install_hint: plan.COMMANDS.install, login_hint: plan.COMMANDS.login }] },
  claude_code: {
    aliases: ['fable', 'haiku', 'opus', 'sonnet'],
    models: [['fable-5', 'Fable 5'], ['fable-5-1', 'Fable 5.1'], ['fable-5-2', 'Fable 5.2'], ['haiku-4-5', 'Haiku 4.5'], ['haiku-5-5', 'Haiku 5.5'], ['opus-5-6', 'Opus 5.6'], ['sonnet-5-6', 'Sonnet 5.6']].map(([id, label]) => ({ id: `claude-${id}`, label: `Claude ${label}` })),
    efforts: agent.EFFORTS,
  },
}));
const claudePlanRules: FixtureRule[] = [
  ...providerRulesFor(planModels),
  claudeReport({ installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false }),
];
/** The same computer with the person signed in to Claude. */
const claudeSignedInRules: FixtureRule[] = [
  ...providerRulesFor(planModels),
  claudeReport({ installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true }),
];

/** A computer that can use the model the ready-made Bots propose. */
const proposedModels: ModelRow[] = [
  ...models,
  { spec: 'anthropic/claude-haiku-5-5', label: 'Claude Haiku 5.5', provider: 'anthropic', providerLabel: 'Anthropic', source: 'provider', ready: 'ready', computerDefault: false },
];

/** A computer listing thousands of models, few of them ready (the model list opens short). */
const manyModels: ModelRow[] = [
  ...models.filter((m) => m.source !== 'fusion'),
  ...Array.from({ length: 9 }, (_, i): ModelRow => ({ spec: `anthropic/claude-${i + 1}`, label: `Claude ${i + 1}`, provider: 'anthropic', providerLabel: 'Anthropic', source: 'provider', ready: 'ready', computerDefault: false })),
  ...Array.from({ length: 2400 }, (_, i): ModelRow => ({ spec: `mistral/model-${i + 1}`, label: `Mistral ${i + 1}`, provider: 'mistral', providerLabel: 'Mistral', source: 'provider', ready: 'needs_key', computerDefault: false })),
];

/**
 * The model picker's benchmark: the real chat catalogue, 206 providers and 7,078 models, of which only Hoody Free
 * is ready (catalogue7k 'freeOnly'). The agent reads answer from the fixture as the agent would; the page's own model rows
 * are the same catalogue in ModelRow form.
 */
// The fixture module loads on demand (it stays out of every chunk but this dev-only one).
const { catalogue7k, okBody } = await loadCatalogue7k();

const models7kRules = (): { rules: FixtureRule[]; data: ModelRow[] } => {
  const reads = catalogue7k('freeOnly');
  const provs = okBody(reads.providers)?.providers ?? [];
  const all = okBody(reads.models)?.models ?? [];
  const ready = new Set((okBody(reads.ready)?.models ?? []).map((m) => m.spec));
  const data = all.map((m): ModelRow => {
    const p = provs.find((x) => m.spec.startsWith(x.prefix));
    const id = p?.id ?? m.spec.slice(0, m.spec.indexOf('/'));
    const state = ready.has(m.spec) ? 'ready' : p?.status?.state === 'needs_key' ? 'needs_key' : 'unknown';
    return { spec: m.spec, label: m.display_name, provider: id, providerLabel: p?.display_name ?? id, source: 'provider', ready: state, computerDefault: m.spec === 'hoody-ai/hoody-free' };
  });
  const pid = (req: FixtureRequest) => req.path.split('/')[2] ?? '';
  const rules = [
    reply(providers.providerRoutes.version, reads.version),
    reply(providers.providerRoutes.providers, reads.providers),
    reply(providers.providerRoutes.models, (req: FixtureRequest) => (req.query.ready === 'true' ? reads.ready : reads.models)),
    reply(providers.providerRoutes.auth, (req: FixtureRequest) => reads.auth(pid(req))),
  ];
  return { rules, data };
};

interface Seed {
  id: string;
  name: string;
  computer: string;
  realm: string;
  role: string;
  status: BotRow['status'];
  link: BotRow['link'] | 'off';
  model?: string;
  idle: number | null;
  queued?: number;
  locked?: boolean;
  apps?: ChannelKind[];
  waiting?: number;
  privacy?: boolean;
}

const SEEDS: Seed[] = [
  { id: 'chief', name: 'Chief', computer: 'c-atlas', realm: R_MAIN, role: 'Runs the team day: triage, approvals and summaries', status: 'waiting', link: 'active', idle: 2, apps: ['telegram', 'slack', 'discord'] },
  { id: 'support', name: 'Support', computer: 'c-atlas', realm: R_MAIN, role: 'Answers questions about the shop and drafts replies', status: 'working', link: 'off', idle: 0, apps: ['discord'] },
  { id: 'digest', name: 'Digest', computer: 'c-atlas', realm: R_MAIN, role: 'Writes the daily summary of what changed', status: 'queued', link: 'none', idle: 12, queued: 2 },
  { id: 'scout', name: 'Scout', computer: 'c-cinder', realm: R_MAIN, role: 'Watches deploys and reports failures', status: 'idle', link: 'active', model: 'openai/gpt-5', idle: 55, apps: ['telegram'] },
  { id: 'ledger', name: 'Ledger', computer: 'c-cinder', realm: R_LAB, role: 'Keeps the monthly numbers tidy', status: 'paused', link: 'none', idle: 640 },
  { id: 'notes', name: 'Notes', computer: 'c-atlas', realm: R_LAB, role: 'Files meeting notes where they belong', status: 'idle', link: 'none', idle: 190 },
  { id: 'relay', name: 'Relay', computer: 'c-cinder', realm: 'global', role: 'General helper for every realm', status: 'idle', link: 'detached', idle: 3000 },
  { id: 'harbor', name: 'Harbor', computer: 'c-cinder', realm: R_MAIN, role: 'Another agent program serves this Bot', status: 'idle', link: 'none', idle: null, locked: true },
  { id: 'iris', name: 'Iris', computer: 'c-cinder', realm: R_LAB, role: 'Translates release notes', status: 'idle', link: 'frozen', model: 'fusion/best-of-three', idle: 5000 },
];
for (let i = 0; i < 14; i++) {
  const id = `helper-${String(i + 1).padStart(2, '0')}`;
  SEEDS.push({ id, name: `Helper ${i + 1}`, computer: i % 2 ? 'c-cinder' : 'c-atlas', realm: R_MAIN, role: 'Short-lived task helper', status: 'idle', link: 'none', idle: 700 + i * 90 });
}

function row(s: Seed): BotRow {
  const modelSpec = s.model ?? 'hoody-ai/hoody-free';
  return {
    key: botKey(s.computer, s.realm, s.id),
    id: s.id,
    uid: `0192f3a0-7c11-7${s.id.length}${(s.id.charCodeAt(0) % 10).toString()}2-8b1d-5c0a9e3f4d${String(s.id.length).padStart(2, '0')}`,
    name: s.name,
    role: s.role,
    realm: s.realm,
    realmName: realms.find((r) => r.id === s.realm)?.name ?? 'Global',
    computerId: s.computer,
    status: s.status,
    queued: s.queued ?? 0,
    model: modelSpec,
    modelLabel: specLabel(modelSpec), // as the live adapter labels a held model: the spec's own name, never a catalogue label
    lastActivityAt: s.idle === null ? null : ago(s.idle),
    link: s.link === 'off' ? 'disabled' : s.link,
    chatApps: s.apps ?? [],
    chatsWaiting: s.waiting ?? 0,
    privacyOn: s.privacy === true,
    locked: s.locked === true,
  };
}

const rows: BotRow[] = SEEDS.map(row);
const first = rows[0] as BotRow;
const second = rows[1] as BotRow;
/** `asks`: how many questions the first of them has in it. */
const feedWith = (bots: string[], asks: number): BotFeed => ({ id: 'cli-launch', name: 'CLI launch', state: 'running', bots, asks: { [bots[0]!]: asks } });

function viewOf(r: BotRow, over: Partial<BotView> = {}): BotView {
  return {
    key: r.key,
    id: r.id,
    uid: r.uid,
    name: r.name,
    role: r.role,
    instructions: 'Be brief and kind. Ask before anything that costs money. Never reveal keys or addresses.',
    model: r.model,
    modelLabel: r.modelLabel,
    provider: { id: r.model.split('/')[0] ?? '', label: r.model.split('/')[0] ?? '', ready: 'unknown' }, // data.ts reads no readiness from the view: needsKey (FIXTURE_ONLY_STATES) is the one state with it
    yolo: false,
    yoloUnapplied: { pending: 0, refused: 0 },
    gate: null,
    turnRunning: r.status === 'working' || r.status === 'waiting',
    turnId: r.status === 'working' || r.status === 'waiting' ? 'turn-7f3a' : null,
    sessionModel: r.status === 'working' || r.status === 'waiting' ? r.model : null,
    pausedAtLimit: r.status === 'paused',
    queued: r.queued,
    tasksOpen: r.status === 'working' ? 2 : 0,
    allowedComputers: null,
    allowedAgents: null,
    guardrails: ['Never delete data without asking.', 'Stay inside the shop repository.'],
    guardrailCheck: 'strict',
    guardrailRevision: 3,
    checkerOk: true,
    routing: 'off',
    routingSet: { mode: 'off', light: null, heavy: null },
    async: false,
    waitSeconds: 30,
    realtimeMaxItems: 200,
    speech: { enabled: false, ready: null, why: null, config: null },
    // As a new Bot: nothing is set for its helpers, so they use what the Bot uses.
    workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { model: r.model, thinking: '', effort: '' }, follows: true, parallel: { mode: '', max: null } },
    // A view that names no backend: Hoody's own loop (data.ts leadOf).
    lead: { backend: 'llm', delegatedModel: '', sessionBackend: null },
    caps: { botExpect: true, botGateHttp: true, botTurnCancel: true },
    attention: [],
    createdAt: ago(60 * 24 * 12),
    ...over,
  };
}

function keyOf(id: string, name: string, over: Partial<LinkKey> = {}): LinkKey {
  return { id, name, prefix: `hk_${id.slice(-4)}`, enabled: true, allowlist: [], expiresAt: null, notes: '', holderNote: '', createdAt: ago(60 * 24 * 9), rotatedAt: null, ...over };
}

function linkOf(r: BotRow, over: Partial<BotLink> = {}): BotLink {
  const l = linkFields(r, over);
  // Open as the API's answer would show it: from the link's final fields.
  return { ...l, open: over.open ?? (l.status === 'active' && l.ownerEnabled && l.visitors) };
}

function linkFields(r: BotRow, over: Partial<BotLink>): Omit<BotLink, 'open'> {
  const label = `${r.id}-shop-bot`;
  return {
    id: `url-${r.id}`,
    label,
    url: `https://${label}.hoody.bot`,
    status: r.link === 'none' ? 'active' : r.link,
    statusReason: null,
    ownerEnabled: r.link !== 'disabled',
    visitors: r.linkPrivate !== true,
    cors: true,
    limits: { key_rpm: 60, bot_rpm: 120, key_concurrency: 4, bot_concurrency: 8 },
    keys: [
      keyOf('k1a2b3c4d5e6', 'website widget', { access: 'chat', accessChosen: true, files: false, allowlist: ['203.0.113.0/24'], notes: 'Used by the shop widget', holderNote: 'Questions about this key: ask the shop team.' }),
      keyOf('k9z8y7x6w5v4', 'ci checks', { access: 'full', accessChosen: true, files: false, enabled: false }),
      keyOf('k5t6u7i8o9p0', 'old demo', { access: 'full', accessChosen: false, files: false, expiresAt: ago(60 * 24 * 2) }),
    ],
    keysKnown: true,
    keyAccess: true,
    keyFiles: true,
    propagation: { state: 'applied', pending: 0, failed: 0, succeeded: 3, targets: 3 },
    // A list row carries no address state (the API sends it only on a single link's answer).
    address: { state: 'unknown', readyAt: null },
    revision: 1,
    botUid: '',
    createdAt: ago(60 * 24 * 12),
    ...over,
  };
}

function logRows(count: number): LogRow[] {
  const sample: Array<[LogRow['kind'], string, string | null]> = [
    ['user', 'Can you check why the last deploy of the shop failed?', null],
    ['bot', 'I opened a task to read the deploy log. It is working on it now.', null],
    ['note', 'Task "Read deploy log" started on atlas.', 'dispatch: task=Read deploy log computer=c-atlas'],
    ['report', 'The deploy failed because the build step ran out of memory. I suggest raising the limit to 2 GB.', null],
    ['user', 'Do that, but ask me before restarting anything.', null],
    ['bot', 'Understood. I will change the limit and ask before any restart.', null],
    ['provider', 'The model provider stopped the answer. Earlier steps may have completed.', 'abnormal_stop: refusal'],
    ['gone', 'Task "Read deploy log" finished.', null],
  ];
  return Array.from({ length: count }, (_, i) => {
    const [kind, text, raw] = sample[i % sample.length] as [LogRow['kind'], string, string | null];
    // The first message came through Telegram, the second through a key on the OpenAI-style door; later ones have no door recorded (a plain post).
    const sender = kind !== 'user' ? null : i === 0 ? { via: 'telegram', who: 'Sam' } : i === 4 ? { via: 'openai', who: 'key:website widget' } : null;
    return { seq: 100 + i, kind, text, at: ago((count - i) * 7), raw, delegateTitle: kind === 'note' || kind === 'gone' ? 'Read deploy log' : null, sessionId: kind === 'note' || kind === 'report' || kind === 'gone' ? 'sess-a1' : null, sender };
  });
}

// A Chief-like thread in markdown: paragraphs, lists, inline and fenced code, a secret, HTML-looking text and an
// Arabic message. The page draws it as prose, never as HTML.
const markdownRows: LogRow[] = ([
  ['user', 'Can you sum up yesterday\'s deploys?\nAlso: which ones failed?', { via: 'telegram', who: 'Sam' }],
  ['bot', 'Here is yesterday:\n\n1. **shop** deployed at 09:12, fine.\n2. **blog** failed: the build ran out of memory.\n\nWhat I did:\n- opened a task to read the log\n- raised the limit to `2 GB`\n\nThe new limit in `deploy.yml`:\n\n```yaml\nbuild:\n  memory: 2g\n```\n\nShall I restart the blog now?', null],
  ['user', 'Yes. The CDN key is sk-live_abcdefghijklmnop1234 if you need it.\nWhy does the banner show <b>Sale</b> instead of bold?', null],
  ['bot', 'Restarted, and I did not keep the key.\n\nThe banner template escapes HTML, so `<b>` shows as text and a <script>alert(1)</script> would too. Write **Sale** in the banner text instead.', null],
  ['user', 'هل يمكنك إعادة تشغيل المدونة غدًا أيضًا؟', null],
] as Array<[LogRow['kind'], string, LogRow['sender']]>).map(([kind, text, sender], i) => ({ seq: 300 + i, kind, text, at: ago((5 - i) * 3), raw: null, delegateTitle: null, sender }));

// Requests of the Bot's tasks in the thread, by the agent's own fields: one auto-approved, one a person denied (its first row says
// nothing of the end, its last does), a question without an answer in time, and two open: gate-1 has its card at the end (the state's gate).
const requestRow = (seq: number, title: string, text: string, gate: LogRow['gate'] & object): LogRow =>
  ({ seq, kind: 'note', text, at: ago((410 - seq) * 2), raw: null, delegateTitle: title, sessionId: 'sess-a1', sender: null, gate });
const requestRows: LogRow[] = [
  requestRow(401, 'Tidy the shop', '[gate] gate-a on sess-a1 "bash: npm run build" answered outside the Bot: auto-approved (allow everything is on)', { id: 'gate-a', ask: 'ok', text: 'bash: npm run build', end: 'auto_approved', more: false }),
  requestRow(402, 'Tidy the shop', '[gate] "Tidy the shop" asks approval gate-b: bash: rm -rf /home/user/old-shop (decide: approve, allow_session, deny)', { id: 'gate-b', ask: 'ok', text: 'bash: rm -rf /home/user/old-shop', end: 'denied', more: false }),
  requestRow(403, 'Tidy the shop', '[gate] gate-b on sess-a1 "bash: rm -rf /home/user/old-shop" answered outside the Bot: denied', { id: 'gate-b', ask: 'ok', text: 'bash: rm -rf /home/user/old-shop', end: 'denied', more: false }),
  requestRow(404, 'Weekly backup', '[gate] "Weekly backup" asks question gate-c: Keep the last 7 or the last 30 backups? (choices: 7, 30)', { id: 'gate-c', ask: 'question', text: 'Keep the last 7 or the last 30 backups?', end: 'timed_out', more: true }),
  requestRow(405, 'Garden costs', '[gate] "Garden costs" asks approval gate-d: edit_file: /home/user/garden-costs.csv (decide: approve, allow_session, deny)', { id: 'gate-d', ask: 'ok', text: 'edit_file: /home/user/garden-costs.csv', end: 'open', more: false }),
  requestRow(406, 'Tidy the shop', '[gate] "Tidy the shop" asks approval gate-1: npm run build (decide: approve, allow_session, deny)', { id: 'gate-1', ask: 'ok', text: 'bash: npm run build', end: 'open', more: false }),
];

// One turn of a Chief-like thread as the operator reads it (the reading-rhythm case): the Bot's numbered choices, a task's
// update, a one-word reply from the person, the Bot's answer, the task's report, then a summary with headings, inline code
// and a table; the next approval waits at the end (the state's gate).
const rhythmRows: LogRow[] = ([
  ['user', 'List all files on atlas, including the ones only root can read.', 'sess-chief', null, null],
  ['bot', 'I need one more approval before the task can go on.\n\nYour earlier "Approve" covered only the previous request. This is a separate one:\n\n1. **Approve**: let it run this one command\n2. **Approve for the session**: let this task run `bash` commands without asking again for the rest of this task (every later `bash` call by it, not just this one)\n3. **Deny**: refuse (tell me your reason or what you would prefer instead)', 'sess-chief', null, null],
  ['note', '[gate] gate-2cb2 on sess-a1 "bash: sudo find /root -xdev -type f -print 2>/dev/null >> /home/user/file-listing.txt; sort -u /home/user/file-listing.t…" answered outside the Bot: auto-approved (allow everything is on)', 'sess-a1', 'List all files on atlas', null],
  ['user', 'approve', null, null, null],
  ['bot', 'That request was already taken care of: allow everything was on, so it was approved just before your "approve" arrived. Nothing more is needed from you.\n\nThe task is going on with the full file listing. I will report when it finishes.', 'sess-chief', null, null],
  ['report', '[report] sess-a1 "List all files on atlas" completed: The full listing of **atlas** is ready. `/root` holds files only readable with sudo, included for a complete listing.\n\n**How it was made**\n- `find` ran once for each top-level folder, with sudo where it was needed.\n- `/proc`, `/sys`, `/dev` and `/run` are left out: they hold no files of their own.\n- One folder with secrets is on the deny list and was not read.\n\nThe list has one path on each line and is sorted, so two runs can be compared.\n\nclaims:\nBuilt a listing of 341,614 regular files on the whole computer.\nSaved it to /home/user/file-listing.txt (28 MB).\nChanged nothing else on the computer.', 'sess-a1', 'List all files on atlas', null],
  ['bot', 'The full file listing is done. Summary:\n\n### Files found: 341,614 regular files\n\nSaved to `/home/user/file-listing.txt` (28 MB). It leaves out `/proc`, `/sys`, `/dev`, `/run`, plus one deny-listed secrets folder.\n\n### Per top-level folder\n\n| Folder | Files |\n|---|---|\n| /usr | 218,346 |\n| /nix | 55,174 |\n| /hoody | 51,034 |\n| /var | 7,275 |\n| /root | 3,260 |\n| /home | 2,736 |\n| /opt | 2,228 |\n| /etc | 1,561 |\n\nWant me to break `/usr` down further, or look for the largest files?', 'sess-chief', null, null],
  ['user', 'Yes, the 20 largest files please. And check whether anything in /home/user is world-writable.', null, null, { via: 'telegram', who: 'Sam' }],
  ['bot', 'Starting both now on atlas. The size scan needs one more approval, below.', 'sess-chief', null, null],
] as Array<[LogRow['kind'], string, string | null, string | null, LogRow['sender']]>).map(([kind, text, sessionId, delegateTitle, sender], i) => ({
  seq: 500 + i,
  kind,
  text,
  at: ago(9 - i),
  raw: null,
  delegateTitle,
  sessionId,
  sender,
}));

// Three tasks and their reports as the agent writes them (parts/TaskReport.tsx): a long one in markdown with its machine's
// beginning, a short one of a task that failed, and one the agent cut. The first and last task are among the Bot's open ones.
const reportRows: LogRow[] = ([
  ['user', 'Does the deploy token of the Acme client still work? And why did the last deploy stop?', null, null],
  ['bot', 'I started two tasks on atlas: one checks the token, one reads the deploy log.', 'sess-chief', null],
  ['report', '[report] 3f2a9c14-7b0e-4d58-9a61-c27e5b8f4d10 "Check the deploy token" (self, default) completed: Both checks succeeded. The token works and may write to the shop repository.\n\n**Request 1: `GET https://api.example.com/user`**\n- HTTP status: **200**\n- Signed in as: `acme-deploy`\n- Scopes: `repo`, `read:org`\n\n**Request 2: `GET https://api.example.com/repos/acme/shop`**\n- HTTP status: **200**\n- Permissions: `push` is **true**, `admin` is **false**\n\n```json\n{\n  "login": "acme-deploy",\n  "permissions": { "admin": false, "push": true, "pull": true }\n}\n```\n\n### What is left\n\n| Check | Result |\n|---|---|\n| Token is valid | yes |\n| Token expires | in 12 days |\n\nRenew the token before it expires. Nothing was changed on the computer.', 'sess-a1', 'Check the deploy token'],
  ['report', '[report] 91c7d5e2-08af-4c3b-b6d4-5e1f7a20c983 "Read the shop\'s mail queue" (self, default) failed: The mail service did not answer on `atlas` after **3** tries.', '91c7d5e2-08af-4c3b-b6d4-5e1f7a20c983', 'Read the shop\'s mail queue'],
  ['gone', '[gone] d4b81f60-2c97-4e35-8f0a-6a93e7c1b254 "Watch the nightly backup" closed: could not be re-attached (unavailable)', 'd4b81f60-2c97-4e35-8f0a-6a93e7c1b254', 'Watch the nightly backup'],
  ['report', '[report] sess-a2 "Read the last deploy log" (self, default) completed: The build step ran out of memory at 09:12, so the deploy stopped before anything was copied.\n\n1. `npm run build` used 2.1 GB, and the limit is 2 GB.\n2. The step was tried **twice** and stopped at the same place.\n3. The shop still runs the version from yesterday.\n\nThe last lines of the log before it stopped were about the picture sizes of the product pages, which […]', 'sess-a2', 'Read the last deploy log'],
  ['bot', 'The token works, and the deploy stopped because the build ran out of memory. Shall I raise the limit to 3 GB and try again?', 'sess-chief', null],
] as Array<[LogRow['kind'], string, string | null, string | null]>).map(([kind, text, sessionId, delegateTitle], i) => ({
  seq: 700 + i,
  kind,
  text,
  at: ago(8 - i),
  raw: null,
  delegateTitle,
  sessionId,
  sender: null,
}));

// A reply whose table is wider than a phone's column (six columns, words in every one): on a phone it scrolls in its own
// region with every word whole; at 1440 it fits (activity.rhythm.spec.ts "a six-column table").
const wideTableRows: LogRow[] = ([
  ['user', 'Which services run on atlas, and how are they doing?', null, null],
  ['bot', 'Six services run on atlas:\n\n| Service | Description | Status | Memory | Restarts | Uptime |\n|---|---|---|---|---|---|\n| nginx | Reverse proxy for the shop | running | 212 MB | 0 | 14 days |\n| postgres | Main database | running | 1.4 GB | 1 | 14 days |\n| redis | Session cache | running | 96 MB | 0 | 6 days |\n| worker | Background jobs for orders | restarting | 380 MB | 12 | 3 minutes |\n| backup | Nightly backups to storage | stopped | 0 MB | 0 | none |\n| metrics | Collects server statistics | running | 74 MB | 2 | 9 days |\n\nThe worker keeps restarting. Want me to read its log?', 'sess-chief', null],
] as Array<[LogRow['kind'], string, string | null, string | null]>).map(([kind, text, sessionId, delegateTitle], i) => ({
  seq: 600 + i,
  kind,
  text,
  at: ago(2 - i),
  raw: null,
  delegateTitle,
  sessionId,
  sender: null,
}));

// A month-old thread that ends where the agent restarted under a running turn: a long history whose Bot reply names two
// pages on the computer itself (each address's Copy carries a visually hidden status line, an absolute box, mid-thread),
// the reply the restart cut short, then the three tasks it could not re-attach (queuedGone).
const MONTH = 60 * 24 * 30;
const goneTask = (seq: number, id: string, title: string): LogRow => ({
  seq,
  kind: 'gone',
  text: `[gone] ${id} "${title}" closed: could not be re-attached (unavailable)`,
  at: ago(MONTH),
  raw: null,
  delegateTitle: title,
  sessionId: id,
  sender: null,
});
const queuedGoneRows: LogRow[] = [
  ...logRows(24).map((r, i) => ({ ...r, at: ago(MONTH + 60 + (24 - i) * 7) })),
  { seq: 130, kind: 'bot', text: 'The blog answers on http://127.0.0.1:8110/ and the shop on http://127.0.0.1:3000/ now.', at: ago(MONTH + 50), raw: null, delegateTitle: null, sessionId: 'sess-chief', sender: null },
  ...logRows(8).map((r, i) => ({ ...r, seq: 140 + i, at: ago(MONTH + 40 - i * 4) })),
  { seq: 200, kind: 'user', text: 'Start the three inventory tasks on atlas. Tell me once they are all running.', at: ago(MONTH + 2), raw: null, delegateTitle: null, sessionId: null, sender: null },
  { seq: 201, kind: 'bot', text: '[response interrupted: the agent restarted]', at: ago(MONTH + 1), raw: null, delegateTitle: null, sessionId: 'sess-chief', sender: null },
  goneTask(202, '66b482dc-751a-4e05-aa89-0b6bdf8a204d', 'Inventory /home/user/blog and /home/user'),
  goneTask(203, '8f02134e-f007-409d-afd9-faf958c7cba7', 'Count posts and check disk'),
  goneTask(204, 'ebad576c-7734-4108-aae7-1b8e0d53f728', 'Processes, ports, and services'),
];

// A task's current step started a few minutes before the page was loaded (the row says how long it has run, against the clock).
const stepAgo = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();
const delegates: Delegate[] = [
  { sessionId: 'sess-a1', title: 'Read deploy log', state: 'working', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: ago(14), now: { kind: 'tool', tool: 'bash', since: stepAgo(2) }, asks: [] },
  { sessionId: 'sess-a2', title: 'Draft reply to a reader', state: 'waiting', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: 'Run a command that changes files in the shop repository', startedAt: ago(30), now: { kind: 'gate', tool: '', since: stepAgo(5) }, asks: [{ id: 'gate-a2-1', kind: 'approval', summary: 'Run a command that changes files in the shop repository' }] },
  { sessionId: 'sess-a3', title: 'Check dependencies', state: 'closed', computerId: 'c-cinder', model: 'hoody-ai/hoody-fast', waitingOn: null, startedAt: ago(600), lastReport: 'done: every dependency is current' },
];

// Tasks whose conversations the fixture agent holds (ask/fake.ts seeds s-wait waiting on an approval, s-today working and s-old
// answered on every fixture computer), so an open task shows its live conversation under hub:dev and in the shots.
const liveTasks: Delegate[] = [
  { sessionId: 's-wait', title: 'Deploy the staging site', state: 'waiting', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: 'bash: ./deploy.sh staging', startedAt: ago(40), now: { kind: 'gate', tool: '', since: stepAgo(3) }, asks: [{ id: 'gate-wait-1', kind: 'approval', summary: 'bash: ./deploy.sh staging' }] },
  { sessionId: 's-today', title: 'Fix the failing checkout tests', state: 'working', computerId: 'c-cinder', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: ago(20), now: { kind: 'tool', tool: 'bash', since: stepAgo(4) }, asks: [] },
  { sessionId: 's-old', title: 'Plan the backup job', state: 'idle', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: ago(90), asks: [], lastReport: 'done: the backup job runs every night at 02:00' },
];

// A helper on another model than its Bot's, on the fourth of a workflow's eight steps, on another computer, as the agent's row says it.
const claudeHelper = delegateOf({
  session_id: 'sess-a1', computer: 'c-cinder', title: 'Read deploy log', model: 'claude-sonnet-5-5', backend: 'acp', delegated_agent: 'claude', state: 'open', opened_at: stepAgo(14), open_gates: [],
  current_step: { kind: 'tool', tool: 'run_workflow', since: stepAgo(2), workflow: { name: 'read-logs', step_id: 'compare', step_idx: 4, total_steps: 8 } },
});

// Work: finished tasks. Their count is its own read (the agent's closed total) and the tasks are read by page when the tab opens them.
const closedTask = (n: number): Delegate => ({ sessionId: `sess-f${n}`, title: `Finished task ${n}`, state: 'closed', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: ago(700 + n) });
const manyClosed = Array.from({ length: 25 }, (_, i) => closedTask(i + 1));
const openTasks = delegates.filter((d) => d.state !== 'closed');

// The agent's `effective` values for a chat app: every setting at its default, with the overrides named by the state. A value the app
// or the chat sets itself shows its source; `settings` holds only those.
const CHAN_DEFAULTS: Record<string, unknown> = {
  dm_policy: 'owner', group_mode: 'owner_approves', mention_only: true, default_rights: ['chat'], blocked_users: [], blocked_chats: [], allowed_chats: [],
  unpaired_reply: 'hint', command_denied_reply: 'hint', pairing_ttl_minutes: 15, pairing_rights: ['chat'], max_principals: 8, pairing_user_burn_tries: 5,
  pairing_user_burn_minutes: 60, pairing_code_burn_tries: 20, gate_cards: 'on', gate_deciders: 'owner', decide_in_groups: false, gate_detail: 'summary',
  gate_ttl_minutes: 0, push_events: [], push_detail: 'brief', wake_replies: true, mirror_other_doors: false, home_chat: null, no_reply_notice: true,
  delivery_expiry_hours: 24, typing: true, reply_style: 'thread', format: 'rich', parse_mode: 'html', part_chars: 4096, split_at: 'paragraph', max_parts: 8,
  overflow_note: true, lang: 'en', show_sender_name: true, max_text_bytes: 65536, rate_user_per_min: 10, rate_user_per_hour: 20, rate_user_per_day: 100,
  rate_chat_per_min: 20, outbound_rate: 1, reconnect_backoff_max_seconds: 60, command_prefix: '/', chat_commands: ['status', 'stop', 'bind', 'unbind', 'help'],
  hide_secrets: true, enabled: true, channel_lease: true,
};
const settingsView = (own: Record<string, unknown> = {}, home: string | null = null): SettingsView => {
  const effective: Record<string, { value: unknown; source: string }> = {};
  for (const [k, v] of Object.entries(CHAN_DEFAULTS)) effective[k] = { value: k in own ? own[k] : v, source: k in own ? 'channel' : 'default' };
  effective.home_chat = { value: home, source: home ? 'channel' : 'default' };
  return { settings: own, effective };
};
const chatView = (own: Record<string, unknown> = {}): SettingsView => ({
  settings: own,
  effective: { mention_only: { value: own.mention_only ?? true, source: 'mention_only' in own ? 'chat' : 'default' }, reply_style: { value: own.reply_style ?? 'thread', source: 'reply_style' in own ? 'chat' : 'default' }, format: { value: 'rich', source: 'default' }, rate_user_per_min: { value: 10, source: 'default' }, rate_user_per_hour: { value: 20, source: 'default' }, rate_user_per_day: { value: 100, source: 'default' }, rate_chat_per_min: { value: 20, source: 'default' } },
});

const channelList: Channel[] = [
  {
    id: 'ch-tg', kind: 'telegram', label: 'Support chat', enabled: true, state: 'running', needsOwner: false, people: 3, chats: 2, homeChat: 'cht-support', reason: '', identity: { name: 'Atlas support', username: 'atlas_support_bot', inviteUrl: '' },
    principals: [
      { id: 'pr-ana', platformUser: '5151001', name: 'Ana', rights: ['chat', 'control', 'gates'], owner: true, lang: 'en' },
      { id: 'pr-ben', platformUser: '5151002', name: 'Ben', rights: ['chat', 'control'], owner: false, lang: '' },
      { id: 'pr-chi', platformUser: '5151003', name: '', rights: ['chat'], owner: false, lang: 'fr' },
    ],
    view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'] }, 'cht-support'), notes: [{ code: 'telegram_privacy_on', field: 'mention_only' }],
    chatRows: [
      { id: 'cht-support', platformChat: '-100123', kind: 'group', title: 'Support chat', state: 'approved', view: chatView({ reply_style: 'plain' }) },
      { id: 'cht-ana', platformChat: '5151001', kind: 'dm', title: 'Ana', state: 'approved', view: chatView() },
    ],
  },
  { id: 'ch-sl', kind: 'slack', label: 'Team workspace', enabled: true, state: 'needs_owner', needsOwner: true, people: 0, chats: 0, homeChat: null, reason: '', principals: [], chatRows: [], view: settingsView({ command_prefix: '!' }), notes: [] },
  {
    id: 'ch-dc', kind: 'discord', label: 'Community server', enabled: false, state: 'paused', needsOwner: false, people: 1, chats: 1, homeChat: null, reason: '',
    principals: [{ id: 'pr-dee', platformUser: '90210', name: 'Dee', rights: ['chat', 'control', 'gates'], owner: true, lang: 'en' }],
    view: settingsView({ dm_policy: 'allowlist', command_prefix: '!' }), notes: [],
    chatRows: [{ id: 'cht-general', platformChat: '4455', kind: 'group', title: 'general', state: 'muted', view: chatView() }],
  },
];
const telegramSetup: ChannelSetup = {
  kind: 'telegram',
  steps: ['Open Telegram and start a chat with @BotFather.', 'Send /newbot and follow the questions.', 'Copy the token BotFather gives you.'],
  needs: ['token'],
  available: true,
  manifest: '',
};
const slackSetup: ChannelSetup = {
  kind: 'slack',
  steps: ['Create a Slack app from the manifest.', 'Install it to your workspace and copy the bot token (xoxb-).', 'Create an app-level token (xapp-) with connections:write.'],
  needs: ['token', 'app_token'],
  available: true,
  manifest: '{"display_information":{"name":"Hoody Bot"},"settings":{"socket_mode_enabled":true}}',
};
const channelSettings: ChannelSettings = {
  ok: true, paused: false, maxChannels: 4, rateBotPerDay: 200,
  view: {
    settings: { max_channels: 4, rate_bot_per_day: 200 },
    effective: { lang: { value: 'en', source: 'default' }, max_channels: { value: 4, source: 'bot' }, rate_bot_per_day: { value: 200, source: 'bot' }, hide_secrets: { value: true, source: 'default' }, shared_identity: { value: 'off', source: 'default' }, channels_paused: { value: false, source: 'default' } },
  },
};

const offer: LinkOffer = { door: 'ready', suggestedLabel: 'quiet-amber-heron-bot', zone: 'hoody.bot' };
/** Another name at every read, as the API draws them ("Suggest another name"). Only in a browser page, where each load starts
 *  at the first: the terminal draws every sample in one run, so a name that depends on the reads before would move its frames. */
let offersRead = 0;
const offersInTurn = {
  get data(): LinkOffer {
    if (hostEnv().browserPage !== true) return offer;
    const names = [offer.suggestedLabel, 'smart-azure-bison-6gm4q', 'sleek-teal-otter-9gcu2', 'kind-indigo-wombat-d4mdp'];
    return { ...offer, suggestedLabel: names[offersRead++ % names.length] ?? '' };
  },
};

const minted: MintResult = {
  key: keyOf('knew00112233', 'new key', { access: 'chat', accessChosen: true, files: false }),
  // The shape the API mints and the chat page takes (hbk_ and 43 letters or digits), so its Save as HTML is offered; not a real key.
  secret: 'hbk_EXAMPLEnotArealKey0000000000000000000000000',
  curl: 'curl https://chief-shop-bot.hoody.bot/v1/models -H "Authorization: Bearer $HOODY_BOT_KEY"',
};

const newBotDone: NewBotResult = { state: 'done', botKey: first.key, name: first.name, link: linkOf(first), secret: minted.secret, keyAccess: 'chat' };

// ── base dataset and the states built on it ─────────────────────────────────────────

/** The agent's one line of a call: its first argument without line breaks, cut after 300 characters with "…". */
const lineOf = (command: string): string => {
  const line = [...`bash: ${command.split(/\s+/).filter(Boolean).join(' ')}`];
  return line.length > 300 ? `${line.slice(0, 300).join('')}…` : line.join('');
};
/** A command Chief wants to run, as an agent that sends no whole text names it (the line; the agent's pending_gate carries no tool and
 *  no helper, so a gate here never shows either), and the session that has the whole call (sessionRule). */
const asksToRun = (id: string, command: string): Gate => ({
  id,
  generation: 2,
  type: 'confirm',
  summary: lineOf(command),
  tool: null,
  advanced: null,
  session: CHIEF_SESSION,
  ...(lineCut({ summary: lineOf(command) }) ? { cut: true as const } : {}),
});

const confirmGate = asksToRun('gate-1', RUN_BUILD);
// The rhythm state's waiting approval: the size scan its thread ends on ("The size scan needs one more approval, below").
const rhythmGate = asksToRun('gate-3', RUN_SCAN);

const views: Record<string, BotView> = Object.fromEntries(rows.map((r) => [r.key, viewOf(r, r === first ? { gate: confirmGate } : {})]));
const links: Record<string, BotLink | null> = Object.fromEntries(rows.map((r) => [r.key, r.link === 'none' ? null : linkOf(r)]));
const delegateMap: Record<string, Delegate[]> = { [first.key]: delegates, [second.key]: delegates.slice(0, 1) };
const logs: Record<string, LogPage> = {
  [first.key]: { rows: logRows(14), live: 'up_to_date', hasOlder: true, archiveRows: 340 },
  [second.key]: { rows: logRows(5), live: 'up_to_date', hasOlder: false, archiveRows: 0 },
};
// A Bot on Claude Code: its log as the agent writes it, with a compaction note and turns that stopped on Claude Code codes (the
// [error] row's error_code, capability bot_row_error_code; the sentence is the agent's, kept under Advanced details).
const claudeError = (code: string, cause: string, next: string, seq: number, at: number): LogRow => ({
  seq,
  kind: 'error',
  text: `[error] The Bot's turn stopped on an error (${cause}), so what you asked was not carried out; anything it did earlier in this turn (an answered gate, a message to a delegate) may have gone through: check before repeating it. ${next}`,
  at: ago(at),
  raw: null,
  delegateTitle: null,
  sessionId: 'sess-chief',
  sender: null,
  errorCode: code,
});
const claudeRows: LogRow[] = [
  // An earlier conversation on Hoody AI models whose turn failed on a provider's sign-in: the same code (auth), not Claude Code's.
  { seq: 398, kind: 'error', text: "[error] The Bot's turn stopped on an error (the model provider refused the Bot's key), so what you asked was not carried out; anything it did earlier in this turn (an answered gate, a message to a delegate) may have gone through: check before repeating it. Add a working key for the provider, then send it again.", at: ago(60), raw: null, delegateTitle: null, sessionId: 'sess-before', sender: null, errorCode: 'auth' },
  { seq: 400, kind: 'user', text: 'Can you check why the last deploy of the shop failed?', at: ago(40), raw: null, delegateTitle: null, sessionId: null, sender: null },
  { seq: 401, kind: 'bot', text: 'I read the deploy log: the build step ran out of memory. I suggest raising the limit to 2 GB.', at: ago(39), raw: null, delegateTitle: null, sessionId: 'sess-chief', sender: null },
  { seq: 402, kind: 'compaction', text: "[compaction] Claude Code compacted the Bot's conversation on its own during this turn, not at the agent's compaction limit. The Bot keeps working; its identity card and guardrails ride its next message if the session lost them.", at: ago(30), raw: null, delegateTitle: null, sessionId: 'sess-chief', sender: null },
  { seq: 403, kind: 'user', text: 'Do that, but ask me before restarting anything.', at: ago(20), raw: null, delegateTitle: null, sessionId: null, sender: null },
  claudeError('auth', 'Claude Code is not logged in on the machine that runs it', 'Log Claude Code in on the computer that runs it (claude auth login there), then send it again.', 404, 19),
  claudeError(
    'prompt_replace_unavailable',
    "Claude Code there offers no option the agent can use to give it the Bot's own system prompt, so the turn was not started",
    `Claude Code on that computer failed the Bot's check prompt_replace_unavailable: update Claude Code (or the Hoody agent) on that computer, or switch the Bot to Hoody's own loop (PATCH /api/v1/agent/bots/chief with backend "llm", then POST /api/v1/agent/bots/chief/reset), then send it again.`,
    405,
    10,
  ),
];

// The archive: Chief has two pages (the newest, then the one before message 101), Support has none.
const archived = (from: number, count: number): LogRow[] => logRows(count).map((r, i) => ({ ...r, seq: from + i }));
const archives: Record<string, LogPage> = {
  [`${first.key}|`]: { rows: archived(101, 6), live: 'up_to_date', hasOlder: true, archiveRows: 0 },
  [`${first.key}|101`]: { rows: archived(1, 4), live: 'up_to_date', hasOlder: false, archiveRows: 0 },
  [`${second.key}|`]: { rows: [], live: 'up_to_date', hasOlder: false, archiveRows: 0 },
};
const channelMap: Record<string, { channels: Channel[] }> = {
  [first.key]: { channels: channelList },
};

const ok = { outcome: 'done' } as const;
const mutations = {
  createBot: { ...ok, data: newBotDone },
  saveSettings: { ...ok },
  decideGate: { ...ok, data: { replayed: false } },
  stopTurn: { ...ok, data: { matched: true } },
  botAction: { ...ok },
  createLink: { ...ok, data: linkOf(first) },
  patchLink: { ...ok, data: linkOf(first) },
  panic: { ...ok, data: linkOf(first, { status: 'disabled', ownerEnabled: false, keys: [] }) },
  repoint: { ...ok, data: linkOf(first) },
  mintKey: { ...ok, data: minted },
  rotateKey: { ...ok, data: minted },
  keyChange: { ...ok },
  keyRevokeAll: { ...ok, data: { revoked: 3 } },
  stopDelegate: { ...ok },
  sendMessage: { ...ok, data: { queued: false } },
  say: { ...ok, data: { messageId: 'msg-fx-1', state: 'posted', turnId: 'turn-7f3a' } },
  loadOlder: { ...ok, data: { rows: logRows(8).map((r, i) => ({ ...r, seq: 50 + i })), hasOlder: false } },
  channelChange: { ...ok, data: { issued: true, demo: { code: '4F7K-92QX', expiresAt: 0 } } },
  channelsPause: { ...ok },
} as const;

const audioModels: AudioModel[] = [
  { id: 'hoody-ai/hoody-stt', capabilities: ['stt'], languages: [], available: true, reason: '' },
  { id: 'hoody-ai/hoody-tts', capabilities: ['tts'], languages: [], available: true, reason: '' },
  { id: 'openai/gpt-4o-transcribe', capabilities: ['stt'], languages: ['en', 'pt', 'es'], available: true, reason: '' },
  { id: 'openai/gpt-4o-mini-tts', capabilities: ['tts'], languages: ['en'], available: true, reason: '' },
  { id: 'acme/speech-turbo', capabilities: ['tts'], languages: ['en', 'zh'], available: false, reason: 'no_credentials' },
];
const voices: Voice[] = [
  { id: 'alloy', languages: ['en'] },
  { id: 'nova', languages: ['en'] },
  { id: 'verse', languages: ['en'] },
];
const voiceReady: VoiceCheck = {
  ready: true,
  stt: { ok: true, model: 'hoody-ai/hoody-stt', voice: '', code: '', reason: '', message: '', retryable: null },
  tts: { ok: true, model: 'hoody-ai/hoody-tts', voice: 'alloy', code: '', reason: '', message: '', retryable: null },
};
const voiceBroken: VoiceCheck = {
  ready: false,
  stt: voiceReady.stt,
  tts: { ok: false, model: 'acme/speech-turbo', voice: '', code: 'speech_unavailable', reason: 'no_credentials', message: 'The speaking model has no credentials on this computer.', retryable: false },
};
const ownVoice: SpeechConfig = {
  raw: { stt_model: 'openai/gpt-4o-transcribe', tts_model: 'openai/gpt-4o-mini-tts', voice: 'nova', language: 'en', speed: 1.1, speak_wakes: false, speak_gates: true, stt_prompt: 'Hoody, Bot', limits: { tts_chars: 50000 } },
  sttModel: 'openai/gpt-4o-transcribe',
  ttsModel: 'openai/gpt-4o-mini-tts',
  voice: 'nova',
  language: 'en',
  speed: 1.1,
  speakWakes: false,
  speakGates: true,
};

/** Settings > Helpers: the realm's agents (general is the AI helper, on Hoody Fast) and Claude Code's models on the Bot's computer. */
const helperAgents: HelperAgents = {
  helperModel: 'hoody-ai/hoody-fast',
  botModel: '',
  agents: [
    { name: 'general', model: 'hoody-ai/hoody-fast', description: 'The everyday working agent' },
    { name: 'research', model: 'openai/gpt-5', description: 'Reads many sources and sums them up' },
    { name: 'writer', model: '', description: 'Writes texts people like to read' },
  ],
};
const claudeSet: agent.ClaudeSet = {
  state: 'ready',
  models: [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
    { id: 'sonnet', label: 'sonnet' },
  ],
  efforts: [...agent.EFFORTS],
};

const base = {
  rules: providerRules,
  helperAgents: { data: helperAgents },
  // The computer's agent lists Antigravity too (installed, signed in), so Runs on and Helpers offer it in the demo.
  claudeSet: { data: { ...claudeSet, agy: { state: 'ready' as const, models: [{ id: 'gemini-3-pro', label: 'Gemini 3 Pro' }], efforts: ['high' as const], signedOut: false } } },
  claudeOn: { data: claudeSet },
  // The shown computer's agent is signed in; agentSignInEnded is one that lost its sign-in while it runs.
  agentLogin: { data: 'ready' as AgentLoginSay },
  // Every computer's agent lists bot_backend (a current agent); runsOld is one that does not.
  leadCap: { data: true },
  // Every computer's agent takes a key that can only chat.
  keyAccessCap: { data: true },
  keyFilesCap: { data: true },
  // Every computer's agent takes a thinking level for helpers that follow their Bot.
  helperLevelCap: { data: true },
  // Every computer's agent has a thinking level for the Bot itself.
  botEffortCap: { data: true },
  // No Feeds there; inFeed and its neighbours have one.
  feedsCap: { data: false },
  feeds: { data: [] as BotFeed[] },
  audioTts: { data: audioModels },
  audioStt: { data: audioModels },
  audioVoices: { data: voices },
  voiceCheck: { data: voiceReady },
  computers: { data: computers },
  realms: { data: realms },
  bots: { data: rows },
  models: { data: models },
  linkOffer: { data: offer },
  myIp: { data: { ip: '203.0.113.57', version: 4 as const, city: 'Lisbon', region: 'Lisbon', country: 'PT', timezone: 'Europe/Lisbon', network: { asn: 'AS64500', name: 'Example Net' } } },
  view: { data: views },
  link: { data: links },
  delegates: { data: delegateMap },
  // Every computer's agent keeps files for a Bot; no Bot shared one (the shared states below).
  filesCap: { data: true },
  fileList: { data: {} as Record<string, ListedFiles> },
  sessionFolder: { data: {} as Record<string, string | null> },
  botFiles: { data: {} as Record<string, BotFiles> },
  log: { data: logs },
  archive: { data: archives },
  channels: { data: channelMap },
  // One page of finished tasks (under fixtures every page asked for answers with this one) and the agent's count of them.
  delegatesFinished: { data: { [first.key]: { rows: delegates.filter((d) => d.state === 'closed'), total: delegates.filter((d) => d.state === 'closed').length } } },
  delegatesClosedCount: { data: { ...Object.fromEntries(rows.map((r) => [r.key, 0])), [first.key]: delegates.filter((d) => d.state === 'closed').length } },
  delegatesClosedProof: { data: { ['closed:' + first.key]: delegates.filter((d) => d.state === 'closed') } },
  channelSettings: { data: { [first.key]: channelSettings } },
  channelSetup: { data: { [first.key]: telegramSetup } },
  ...mutations,
} as const;

/** A row as data.ts rowOf builds it from the Bot that viewOf also reads: the fields they share. */
const rowFromView = (r: BotRow, v: BotView): BotRow => ({
  ...r, name: v.name, role: v.role, uid: v.uid, model: v.model, modelLabel: v.modelLabel, queued: v.queued, status: statusOf(v),
  ...(v.tasksBusy !== undefined ? { tasksBusy: v.tasksBusy } : {}),
  ...(v.gate?.messageWaits ? { messageWaits: v.gate.messageWaits } : {}),
});

/** The list with the first Bot's row built from its page's view: the agent builds both from one Bot. */
const listFor = (v: BotView) => ({ bots: { data: rows.map((r) => (r === first ? rowFromView(r, v) : r)) } });

/** The view of the first Bot with changes, for the Bot states; its list row says the same. */
function withFirst(over: Partial<BotView>) {
  const v = viewOf(first, over);
  return { ...base, ...listFor(v), view: { data: { ...views, [first.key]: v } } };
}

/** Chief with nothing waiting: the quiet Bot page, and its list row idle. */
const quietView = viewOf(first, { turnRunning: false, turnId: null, sessionModel: null });
const quiet = { ...listFor(quietView), view: { data: { ...views, [first.key]: quietView } } };

/** Digest and Notes with three- and four-digit queues; their pages (manyQueued's views, one per changed row) read the same counts. */
// 120 and 4321 show the short form; 99, the longest full form, shows whole.
const manyQueuedRows = rows.map((r) =>
  r.id === 'digest' ? { ...r, queued: 120 } : r.id === 'notes' ? { ...r, status: 'queued' as const, queued: 4321 } : r.id === 'relay' ? { ...r, status: 'queued' as const, queued: 99 } : r,
);

function withLink(link: BotLink | null) {
  return { ...base, ...quiet, link: { data: { ...links, [first.key]: link } } };
}


const noRunningState = {
  ...base,
  computers: { data: computers.map((c) => ({ ...c, state: 'stopped' as const, hasMore: false, suspended: 0 })) },
  bots: { data: [] as BotRow[] },
};

/** States no current agent sends, kept because they guard a screen an older or a future agent reaches (fixtures.truth.test.ts):
 *  needsKey: the Bot view carries no provider readiness today (data.ts reads it as unknown), so the model's Fix never shows live;
 *    it also carries a model/provider attention data.ts never derives (attention comes only from chat apps);
 *  needsKeyChatsPausedBot: needsKey with a chat app's line beside it, while the apps are paused;
 *  noExpect: an agent older than the bot_expect capability (the Hub reads every capability as present today);
 *  newBotKeyLost, newBotNameTaken: createBotFlow (data.ts) never returns keylost or nametaken (its live twins are keyunknown and
 *    exists); kept for the drawer's two texts. */
export const FIXTURE_ONLY_STATES = ['needsKey', 'needsKeyChatsPausedBot', 'noExpect', 'newBotKeyLost', 'newBotNameTaken'] as const;

/** Where the terminal page gate draws a state that is seen on a Bot's page, not on the list (StateOpen): the home chat states in
 *  the chat app's drawer, the [channel] log row in the Bot's Activity. */
export const stateOpens: Readonly<Record<string, StateOpen>> = {
  botFiles: { path: `?sel=${first.key}` },
  botFilesHeld: { path: `?sel=${first.key}` },
  botFilesDisabled: { path: `?sel=${first.key}` },
  botFilesUnlisted: { path: `?sel=${first.key}` },
  botFilesUnread: { path: `?sel=${first.key}` },
  botFilesLegacy: { path: `?sel=${first.key}` },
  botFilesTooLarge: { path: `?sel=${first.key}` },
  botFilesUnavailable: { path: `?sel=${first.key}` },
  botFilesDropUnknown: { path: `?sel=${first.key}` },
  botFileDeliveryUnknown: { path: `?sel=${first.key}` },
  // What a Bot shared stands on its Files tab.
  shared: { path: `?sel=${first.key}&tab=files` },
  sharedNone: { path: `?sel=${first.key}&tab=files` },
  sharedOne: { path: `?sel=${first.key}&tab=files` },
  sharedMany: { path: `?sel=${first.key}&tab=files` },
  sharedLost: { path: `?sel=${first.key}&tab=files` },
  sharedStopped: { path: `?sel=${first.key}&tab=files` },
  sharedStarting: { path: `?sel=${first.key}&tab=files` },
  sharedAttention: { path: `?sel=${first.key}&tab=files` },
  sharedNoneStopped: { path: `?sel=${first.key}&tab=files` },
  sharedLoading: { path: `?sel=${first.key}&tab=files` },
  sharedRefused: { path: `?sel=${first.key}&tab=files` },
  sharedOld: { path: `?sel=${first.key}&tab=files` },
  made: { path: `?sel=${first.key}&tab=files` },
  madeNone: { path: `?sel=${first.key}&tab=files` },
  madeMany: { path: `?sel=${first.key}&tab=files` },
  madeStopped: { path: `?sel=${first.key}&tab=files` },
  channelCopied: { path: `?sel=${first.key}&tab=apps&app=ch-tg` },
  channelHomeAuto: { path: `?sel=${first.key}&tab=apps&app=ch-tg` },
  channelHomeMissing: { path: `?sel=${first.key}&tab=apps&app=ch-tg` },
  channelHomeMissingOne: { path: `?sel=${first.key}&tab=apps&app=ch-tg` },
  channelResultLost: { path: `?sel=${first.key}&tab=apps&app=ch-tg` },
  logChannel: { path: `?sel=${first.key}` },
  rhythm: { path: `?sel=${first.key}` },
  // The address line of a link is on its Link tab.
  linkAddressPending: { path: `?sel=${first.key}&tab=link` },
  linkAddressFailed: { path: `?sel=${first.key}&tab=link` },
  linkAddressLive: { path: `?sel=${first.key}&tab=link` },
  linkAddressLiveNowPrivate: { path: `?sel=${first.key}&tab=link` },
  linkAddressReadyOld: { path: `?sel=${first.key}&tab=link` },
  linkAddressLiveOff: { path: `?sel=${first.key}&tab=link` },
  linkAddressUnknown: { path: `?sel=${first.key}&tab=link` },
  linkAddressReadyApplying: { path: `?sel=${first.key}&tab=link` },
  linkAddressWorking: { path: `?sel=${first.key}&tab=link` },
  // The notice about keys made before a key could be limited stands over the key list.
  oldKeys: { path: `?sel=${first.key}&tab=link` },
  keyNoChoice: { path: `?sel=${first.key}&tab=link` },
  // That a key can send files stands in its row of the key list.
  keySendsFiles: { path: `?sel=${first.key}&tab=link` },
  // Tasks whose conversations the agent holds are seen on the Bot's Tasks tab.
  tasksLive: { path: `?sel=${first.key}&tab=work` },
  // The question stands in the Bot's chat; that its answer was not used is said once it is sent.
  answerNotUsed: { path: `?sel=${first.key}` },
  // What is known of a call that waits for approval stands on the card in the Bot's chat.
  waitingApproveMessage: { path: `?sel=${first.key}` },
  waitingApproveOnly: { path: `?sel=${first.key}` },
  asksThree: { path: `?sel=${first.key}` },
  requestRows: { path: `?sel=${first.key}` },
  waitingApproveLong: { path: `?sel=${first.key}` },
  waitingApproveWide: { path: `?sel=${first.key}` },
  waitingApproveText: { path: `?sel=${first.key}` },
  waitingApproveUnread: { path: `?sel=${first.key}` },
  waitingApproveBegins: { path: `?sel=${first.key}` },
  waitingApproveOther: { path: `?sel=${first.key}` },
};

/** The agent's [channel] rows for logChannel, parsed as logOf parses them (its failure rows through channelLog). */
const channelRows: LogRow[] = [
  '[channel] Support chat: Ana paired',
  NO_HOME_ROW,
  "[channel] An update was not sent on a chat channel: its home chat can no longer receive it. Check the chat app's home chat.",
  "[channel] An update was not sent on a chat channel: it was queued, then wake_replies was turned off in the chat app's settings.",
].map((text, i) => {
  const failed = channelFailure('channel', text);
  return { seq: 200 + i, kind: failed ? ('channel' as const) : ('note' as const), text: failed?.text ?? text, at: ago(4 - i), raw: null, delegateTitle: null, sessionId: null, sender: null, ...(failed?.say ? { say: failed.say } : {}) };
});

const fileSettings = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'],
  any_type_owner: false, max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7,
  max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const sampleCsv = 'month,orders\nMay,42\nJune,53\n';
const sampleChart = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAKAAAABaCAIAAACwpMoFAAABM0lEQVR4nO3boU0EQABE0WuGwrAUgKETWsSg0CAuqBUECNz8vOTbTWb36b28vL59u/uHp58c1x90+clhwLcf4HiA4wGOBzge4HiA4wGOBzge4HiA4wGOBzge4HiA4wGOBzge4HiA4wGOBzge4HiA4wG+dvf4/Iv9+3U+A3wN8CHAgGcCfAgw4JkAHwIMeCbAhwADngnwIcCAZwJ8CDDgmQAfAgx4JsCHvg18g695g5MAAwa8PAkwYMDLkwADBrw8CTBgwMuTAAMGvDwJMGDAy5MAAwa8PAkwYMDLkwADBrw8CTBgwMuTAAMGvDwJMGDAy5MAAwa8PAkwYMDLkwADBrw8CTDgLwB/ICmcH/7xAMcDHA9wPMDxAMcDHA9wPMDxAMcDHA9wPMDxAMcDHA9wPMDx3gEw5+DvjIGHrgAAAABJRU5ErkJggg=='), (ch) => ch.charCodeAt(0));
const exampleFiles = [
  { id: 'bf_7KQ2M9T4XW1HB3ZD', ref: 'f1', name: 'chart.png', kind: 'image', media_type: 'image/png', width: 160, height: 90, size: sampleChart.length, state: 'released' },
  { id: 'bf_7KQ2M9T4XW1HB3ZE', ref: 'f2', name: 'orders.csv', kind: 'csv', media_type: 'text/csv', size: sampleCsv.length, state: 'bound' },
  // The agent zeroes the size of an expired or deleted file (`size: 0`, never omitted).
  { id: 'bf_7KQ2M9T4XW1HB3ZF', ref: 'f3', name: 'notes.md', kind: 'markdown', media_type: 'text/markdown', size: 0, state: 'expired' },
];
const sampleItems = [
  { seq: 101, role: 'user', text: 'Here are the monthly orders.', at: ago(3), files: exampleFiles.slice(1) },
  { seq: 102, role: 'bot', text: '', at: ago(1), files: exampleFiles.slice(0, 1) },
];
const sampleLog = logOf({ items: sampleItems });

/** The folders "+" browses (From a computer…), the same on every sample computer, in the files program's
 *  listing shape. The Bot works in the shop's folder; the database is too large to add to a message. */
const BOT_FOLDER = '/home/ada/projects/shop';
const folders: Record<string, { dirs: string[]; files: [string, number][] }> = {
  '/home': { dirs: ['ada'], files: [] },
  '/home/ada': { dirs: ['projects'], files: [['todo.txt', 212]] },
  '/home/ada/projects': { dirs: ['shop'], files: [] },
  [BOT_FOLDER]: { dirs: ['reports', 'src'], files: [['README.md', 2_310], ['customers.sqlite', 48_200_000], ['orders.csv', sampleCsv.length]] },
  [`${BOT_FOLDER}/reports`]: { dirs: [], files: [['october.md', 5_120]] },
  [`${BOT_FOLDER}/src`]: { dirs: [], files: [['cart.ts', 4_100]] },
};
const folderTime = Math.floor(Date.parse('2026-11-10T09:00:00Z') / 1000);
const folderRules = [
  reply(rootRoute, answers.ok({ breadcrumb: '', paths: [{ path_type: 'Dir', name: 'home', mtime: folderTime, size: 0 }], allow_upload: false, allow_delete: false })),
  reply(folderRoute, (req: FixtureRequest) => {
    const path = '/' + (req.path.split('?')[0] ?? '').split('/').slice(4).filter(Boolean).map(decodeURIComponent).join('/');
    if (path === `${BOT_FOLDER}/orders.csv`) return answers.bytes(new TextEncoder().encode(sampleCsv), 'text/csv');
    const at = folders[path];
    if (!at) return answers.refused(404, 'NOT_FOUND');
    const entries = [
      ...at.dirs.map((name) => ({ name, is_dir: true, size: 0, modified: folderTime, type: 'dir', mode: '755' })),
      ...at.files.map(([name, size], i) => ({ name, is_dir: false, size, modified: folderTime - i * 3_600, type: 'file', mode: '644' })),
    ];
    return answers.ok({ path, count: entries.length, skipped: [], entries });
  }),
];

/** The agent's row for a file the Bot shared whose delivery could not be confirmed (file_delivery_unknown, role system). */
const fileUnknownRow = { seq: 104, role: 'system', kind: 'file_delivery_unknown', text: "File delivery could not be confirmed. Check the Bot's files before retrying.", at: ago(1), session_id: 'sess-chief' };

/**
 * The Bot files states. `lead`: the Bot's own session read (GET /sessions/{id}): 'on' has file tools, 'off' is a conversation
 * started before them (started without bot_file_tools). `refuse`: the message route's refusal (status, code, details).
 * `dropped`: with `cut`, the key's receipt says the Bot dropped the message for this reason. `rows`: more log rows. `unread`: the
 * agent's list of what it can do is never answered.
 */
function filesState({ cut = false, accept = true, listed = true, unread = false, only, lead = 'on', refuse, dropped, rows: extra = [] }: {
  cut?: boolean; accept?: boolean; listed?: boolean; unread?: boolean; only?: number; lead?: 'on' | 'off';
  refuse?: { status: number; code: string; details?: Record<string, unknown> }; dropped?: string; rows?: readonly object[];
} = {}) {
  // Receipts by the Idempotency-Key the send carried, where the fixture transport hands it over (a by-key read of any other
  // key is then message_not_found); an agent call whose key it does not hand over keeps one receipt for this state.
  const receipts = new Map<string, object>();
  const keep = (req: FixtureRequest, receipt: object) => { receipts.set(req.idem ?? '*', receipt); };
  let nextRef = 4;
  const deleted = new Set<string>();
  const fileFrom = (req: FixtureRequest) => exampleFiles.find((file) => req.path.endsWith(`/${file.id}`));
  const rules = [
    ...folderRules,
    reply(versionRoute, unread ? answers.refused(503, 'service_unavailable') : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null,
      capabilities: listed ? [{ name: 'bot_files', supported: true, available: true }] : [],
    })),
    reply(ROUTES.sendMessage, async (req) => {
      const body = objectOf(req.body);
      const attachments = Array.isArray(body?.attachments) ? body.attachments as InlineFile[] : [];
      if (attachments.length > 4 || (!attachments.length && !(typeof body?.text === 'string' && body.text))) return answers.refused(400, 'bad_request');
      // A text-only message is taken whatever the Files settings say.
      if (!attachments.length) {
        const n = nextRef++;
        const message = { message_id: `msg-${n}`, state: 'posted', turn_id: `turn-${n}` };
        keep(req, message);
        return cut ? answers.lost(10) : { status: 202, body: message };
      }
      if (!accept) return answers.refused(415, 'files_not_accepted');
      // A size refusal only for a file that is over the limit it names (the owner lowered it after this page read it).
      const over = typeof refuse?.details?.max_bytes === 'number' ? refuse.details.max_bytes : undefined;
      if (refuse && (over === undefined || attachments.some(({ data }) => atob(data).length > over))) return { status: refuse.status, body: { code: refuse.code, message: 'refused', ...(refuse.details ? { details: refuse.details } : {}) } };
      // The declared type must fit the bytes, as the agent checks them: a picture is one only by its signature.
      const picture = (b: string) => /^(?:\x89PNG\r\n\x1a\n|\xff\xd8\xff|GIF8[79]a)/.test(b);
      if (attachments.some(({ media_type, data }) => media_type.startsWith('image/') !== picture(atob(data)))) return answers.refused(422, 'file_invalid');
      const start = nextRef;
      nextRef += attachments.length;
      const files = await Promise.all(attachments.map(async ({ name, media_type, data }, i) => {
        const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const sha256 = Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('');
        const kind = media_type === 'image/png' || media_type === 'image/jpeg' || media_type === 'image/gif' ? 'image'
          : media_type === 'text/csv' ? 'csv' : media_type === 'text/markdown' ? 'markdown' : media_type === 'application/json' ? 'json'
          : media_type === 'text/plain' ? 'text' : 'other';
        const number = start + i;
        const id = `bf_${String(number).padStart(16, '0')}`;
        return { ref: `f${number}`, id, kind, media_type, name, sha256, state: 'bound', size: bytes.length };
      }));
      const message = { message_id: `msg-${start}`, state: 'posted', turn_id: `turn-${start}` };
      keep(req, dropped !== undefined
        ? { message_id: message.message_id, state: 'dropped', reason: dropped, files: files.map(({ id, sha256 }) => ({ id, sha256 })) }
        : { ...message, files: files.map(({ id, sha256 }) => ({ id, sha256 })) });
      if (cut) return answers.lost(10);
      return { status: 202, body: { ...message, files: files.map(({ sha256: _sha256, ...file }) => file) } };
    }),
    reply(botMessageByKey, (req) => {
      const found = receipts.get(decodeURIComponent(req.path.slice(req.path.lastIndexOf('/') + 1))) ?? receipts.get('*');
      return found ? answers.ok(found) : answers.refused(404, 'message_not_found');
    }),
    // The Bot's own session, attached: its lead has file tools, or (its lead says 'off') it started before them.
    reply(agent.agentRoutes.session, (req) => req.path.endsWith('/sess-chief')
      ? answers.ok({
        session: { id: 'sess-chief', cwd: BOT_FOLDER, origin: { kind: 'bot', bot_uid: first.uid, bot_id: first.id, realm: first.realm } },
        attached: true,
        started: lead === 'on' ? { backend: 'llm', bot_file_tools: true } : { backend: 'llm' },
      })
      : answers.refused(404, 'not_found')),
    reply(ROUTES.fileContent, (req) => [...deleted].some((id) => req.path.endsWith(`/${id}/content`)) ? answers.refused(404, 'file_not_found')
      : req.path.includes(exampleFiles[0]!.id)
      ? answers.bytes(sampleChart, 'image/png')
      : req.path.includes(exampleFiles[1]!.id) && req.query.variant === 'original'
        ? answers.bytes(new TextEncoder().encode(sampleCsv), 'application/octet-stream')
        : answers.refused(404, 'file_not_found')),
    reply(ROUTES.file, (req) => {
      const file = fileFrom(req);
      return file && deleted.has(file.id) ? answers.ok({ file: { ...file, state: 'deleted', size: 0, width: undefined, height: undefined } })
        : answers.refused(404, 'file_not_found');
    }),
    reply(ROUTES.fileDelete, (req) => {
      const file = fileFrom(req);
      if (req.query.expect_uid !== first.uid) return answers.refused(412, 'bot_changed');
      if (!file) return answers.refused(404, 'file_not_found');
      deleted.add(file.id);
      return answers.lost(10);
    }),
    ...providerRules,
  ];
  const chosen = only === undefined ? (extra.length ? logOf({ items: [...sampleItems, ...extra] }) : sampleLog) : logOf({ items: [
    { seq: 103, role: 'bot', text: '', at: ago(2), files: [exampleFiles[only]] },
    ...extra,
  ] });
  const usage = fileUsageOf({ day: '2026-10-23', files_today: 3, bytes_today: 93493, disk_bytes: 485327, disk_max_bytes: fileSettings.max_disk_bytes, vision_turns_today: 1 });
  return {
    ...withFirst({ files: filePolicyOf({ ...fileSettings, accept_owner: accept }), fileUsage: usage, gate: null, attention: [], turnRunning: false, queued: 0, sessionId: 'sess-chief' }),
    rules,
    log: { data: { ...logs, [first.key]: chosen } },
    archive: { data: { ...archives, [`${first.key}|`]: chosen } },
  };
}

// Answer shapes only. The same classifier, list and recovery actions run in fixtures and live.
const problems = {
  Stopped: { state: 'stopped' },
  Starting: { state: 'starting' },
  Attention: { state: 'attention' },
  Address: { readError: { kind: 'not_sent', code: 'NO_AGENT_URL' } },
  SignedOut: { agentOut: true, readError: { status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } } },
  // An older agent's refusal, which does not say whether it is signed out.
  SignInUnsure: { agentOut: true, readError: { status: 503, code: 'restriction_unknown' } },
  // The agent's own access rule: a 401 asks for a password, a 403 keeps the Hub out (never the Hoody sign-in).
  Password: { readError: { status: 401, route: 'GET /bots' } },
  Locked: { readError: { status: 403, route: 'GET /bots' } },
  Realm: { readError: { status: 403, code: 'REALM_SCOPE_FORBIDDEN' } },
  ChooseRealm: { readError: { kind: 'not_sent', code: 'AGENT_REALM_REQUIRED' } },
  Access: { readError: { status: 403 } },
  Permission: { readError: { kind: 'not_sent', code: 'TOKEN_LACKS', perm: 'resources.bot_urls' } },
  Paused: { readError: { status: 503, code: 'daemon_paused' } },
  Update: { readError: { status: 426, code: 'needs_update' } },
  Timeout: { readError: { status: 0, kind: 'unreachable', code: 'TIMEOUT' } },
  Unreachable: { readError: { status: 0, kind: 'unreachable', code: 'NETWORK' } },
  Service: { readError: { status: 502 } },
  Rate: { readError: { status: 429, retryAfterMs: 30000 } },
  Unknown: { readError: { status: 422, code: 'BAD_ANSWER' } },
} satisfies Record<string, Partial<Computer>>;

function readProblems(...kinds: (keyof typeof problems)[]) {
  const names = manyComputers(kinds.length);
  const cs = kinds.map((kind, i): Computer => {
    const problem: Partial<Computer> = problems[kind];
    const { id, name } = names[i]!;
    return {
      ...computers[0]!, ...(i ? { id, name } : {}),
      listState: problem.state ? 'ok' : 'failed', ...problem,
    };
  });
  // Keep an answered list alongside a stopped computer to exercise its inline Start.
  if (kinds.length === 1 && kinds[0] === 'Stopped') cs.push({ ...computers[2]!, hasMore: false });
  return { ...base, computers: { data: cs }, bots: { data: [] as BotRow[] } };
}

// The Board's Bot tiles (state boardGates: the Board's waiting tiles, its pictures and terminal goldens): Bots on the shared
// world's atlas in Global, read by the Board's own keys. Gatekeeper and Second wait on an approval, Quiet waits on nothing,
// Limit is paused at its own-action limit, Elsewhere has an approval but another program serves it. GET /bots on atlas
// answers them as the agent does (core's list: the Board picker, the shell badge); the tile views are the same Bots.
const worldAtlas = fixtureWorld.computers.find((c) => c.name === 'atlas');
const WORLD_ATLAS_ID = worldAtlas?.id ?? 'c-atlas';
const BOARD_SEEDS: Seed[] = [
  { id: 'gatekeeper', name: 'Gatekeeper', computer: WORLD_ATLAS_ID, realm: 'global', role: 'Asks before it deploys', status: 'waiting', link: 'none', idle: 3 },
  { id: 'second', name: 'Second', computer: WORLD_ATLAS_ID, realm: 'global', role: 'Asks before it deletes', status: 'waiting', link: 'none', idle: 5 },
  { id: 'quiet', name: 'Quiet', computer: WORLD_ATLAS_ID, realm: 'global', role: 'Waits on nothing', status: 'idle', link: 'none', idle: 30 },
  { id: 'limit', name: 'Limit', computer: WORLD_ATLAS_ID, realm: 'global', role: 'Paused at its limit', status: 'paused', link: 'none', idle: 40 },
  { id: 'elsewhere', name: 'Elsewhere', computer: WORLD_ATLAS_ID, realm: 'global', role: 'Another agent program serves this Bot', status: 'idle', link: 'none', idle: 50, locked: true },
];
const boardRows: BotRow[] = BOARD_SEEDS.map(row);
const boardGateOf = (r: BotRow): Gate => ({ id: `gate-${r.id}`, generation: 2, type: 'confirm', summary: `${r.name}: ${RUN_BUILD}`, tool: null, advanced: null, text: RUN_BUILD });
const boardViews: Record<string, BotView> = Object.fromEntries(boardRows.map((r) => [r.key, viewOf(r, r.status === 'waiting' ? { gate: boardGateOf(r) } : {})]));
// The agent's wire rows of GET /bots: a pending gate, the own-action count and limit, and the served-elsewhere flag.
const boardWire = boardRows.map((r) => ({
  id: r.id,
  realm: r.realm,
  name: r.name,
  // pending_gate is always there (the wire contract): null when none waits.
  pending_gate: r.status === 'waiting' || r.locked ? { session_id: `session-${r.id}`, gate_id: `gate-${r.id}`, generation: 2, type: 'confirm', summary: confirmGate.summary } : null,
  autonomy: r.status === 'paused' ? { used: 20, max: 20 } : { used: 2, max: 20 },
  ...(r.locked ? { owned_elsewhere: true } : {}),
}));
const boardBotsRule = reply(botsListRoute, (req: FixtureRequest) =>
  answers.ok(req.target?.container.id === WORLD_ATLAS_ID ? { items: boardWire, suspended_count: 0, meta: { total: boardWire.length } } : { items: [], suspended_count: 0, meta: { total: 0 } }),
);
const boardGates = {
  ...base,
  computers: { data: [{ ...(computers[0] as Computer), id: WORLD_ATLAS_ID }] },
  bots: { data: boardRows },
  view: { data: boardViews },
  rules: [...providerRules, boardBotsRule],
};

// The Bot's tab "Feed" with its cards (parts/InFeed.tsx FeedTab): Bots of the computer and the realm the Hub shows, the ones the Feed's
// own sample asks for. The Feed's page has states of the same names (`beside`, `besideNone`), so a whole Hub shows both together:
// two of the Bots are in two Feeds, with the ids and the numbers of questions that sample gives them.
const BESIDE_REALM = fixtureWorld.realms[0]?.id ?? 'global';
const BESIDE_FEEDS: BotFeed[] = [
  { id: 'feed_0001', name: 'CLI launch', state: 'running', bots: ['support-desk', 'release-notes'], asks: { 'support-desk': 6 } },
  { id: 'feed_000l', name: 'API docs', state: 'running', bots: ['support-desk', 'release-notes'], asks: { 'release-notes': 6 } },
];
const besideRows: BotRow[] = ([
  { id: 'support-desk', name: 'Support desk', computer: WORLD_ATLAS_ID, realm: BESIDE_REALM, role: 'Answers questions about my-cli and drafts replies', status: 'idle', link: 'none', idle: 2 },
  { id: 'release-notes', name: 'Release notes', computer: WORLD_ATLAS_ID, realm: BESIDE_REALM, role: 'Writes what changed, once a week', status: 'idle', link: 'none', idle: 40 },
  { id: 'scout', name: 'Scout', computer: WORLD_ATLAS_ID, realm: BESIDE_REALM, role: 'Watches similar tools', status: 'idle', link: 'none', idle: 55 },
  { id: 'front-desk', name: 'Front desk', computer: WORLD_ATLAS_ID, realm: BESIDE_REALM, role: 'Welcomes visitors', status: 'idle', link: 'active', idle: 8 },
] satisfies Seed[]).map(row);
const besideWith = (feeds: BotFeed[]) => ({
  ...base,
  computers: { data: [{ ...(computers[0] as Computer), id: WORLD_ATLAS_ID }] },
  bots: { data: besideRows },
  view: { data: Object.fromEntries(besideRows.map((r) => [r.key, viewOf(r, { turnRunning: false, turnId: null, sessionModel: null })])) },
  link: { data: Object.fromEntries(besideRows.map((r) => [r.key, r.link === 'none' ? null : linkOf(r)])) },
  log: { data: Object.fromEntries(besideRows.map((r, i) => [r.key, { rows: logRows(i === 0 ? 14 : 5), live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 }])) },
  delegates: { data: Object.fromEntries(besideRows.map((r) => [r.key, [] as Delegate[]])) },
  feedsCap: { data: true },
  feeds: { data: feeds },
  rules: [
    reply(versionRoute, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [providers.CAPS.device, 'feeds', 'feed_effort'].map((name) => ({ name, supported: true, available: true })) })),
    ...providerRules,
  ],
});

// The Files tab (made/fixtures.ts): Chief, idle. The `shared` states are what an agent answers today, read by the live parser; the
// `made` ones bring lists ready made, with what no agent says yet: a file's place, a site's port, what was not shared.
const madeTasks: Delegate[] = [...MADE_TASKS, ...MANY_TASKS].map((x) => ({ sessionId: x.id, title: x.title, state: 'closed', computerId: x.computerId, model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: x.startedAt, lastReport: x.lastReport }));
const madeLog: LogRow[] = ([
  ['user', 'Please make a page for the spring sale, with a banner. And compare the prices with last year.', null, null, 100],
  ['bot', 'I started two tasks on atlas: one builds the page, one compares the prices.', 'sess-chief', null, 97],
  ['report', '[report] sess-b2 "Compare the spring prices" (self, default) completed: 48 prices compared, 3 changed. The table has both years side by side, and the report says why.', 'sess-b2', 'Compare the spring prices', 60],
  ['report', '[report] sess-b1 "Build the spring sale page" (self, default) completed: The page is ready. It has the banner on top and the three offers under it.', 'sess-b1', 'Build the spring sale page', 48],
  ['bot', 'Both are done. The spring sale page is up, and three prices changed since last year.', 'sess-chief', null, 46],
] as Array<[LogRow['kind'], string, string | null, string | null, number]>).map(([kind, text, sessionId, delegateTitle, at], i) => ({ seq: 800 + i, kind, text, at: stepAgo(at), raw: null, delegateTitle, sessionId, sender: null }));
const madeWith = (files: BotFiles, view: Partial<BotView> = {}) => ({
  ...withFirst({ gate: null, attention: [], turnRunning: false, turnId: null, sessionModel: null, queued: 0, ...view }),
  botFiles: { data: { [first.key]: files } },
  delegates: { data: { ...delegateMap, [first.key]: [] as Delegate[] } },
  delegatesFinished: { data: { [first.key]: { rows: [...madeTasks, ...delegates.filter((d) => d.state === 'closed')], total: madeTasks.length + 1 } } },
  delegatesClosedCount: { data: { [first.key]: madeTasks.length + 1 } },
  log: { data: { ...logs, [first.key]: { rows: madeLog, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } },
});
const madeFull = madeWith(sampleFull);
// atlas stops while the Bot's page is open (or starts again, or needs attention): its Bots leave the list, the page keeps what was read.
const atlasIs = (state: Exclude<Computer['state'], 'running'>) => ({
  computers: { data: computers.map((c) => (c.id === 'c-atlas' ? { ...c, state, hasMore: false } : c)) },
  bots: { data: rows.filter((r) => r.computerId !== 'c-atlas') },
});
const atlasStopped = atlasIs('stopped');
const sharedWith = (files: readonly SampleRow[]) => ({
  ...madeWith(sampleNone, { sessionId: 'sess-chief' }),
  botFiles: { data: {} as Record<string, BotFiles> },
  fileList: { data: { [first.key]: listedOf({ items: files, next_cursor: '' }) } },
  sessionFolder: { data: { ...sharedFolders } },
  rules: [
    reply(ROUTES.fileContent, (req) => {
      const file = files.find((f) => req.path.includes(f.id));
      const got = file ? sampleBytes(file) : null;
      return got ? answers.bytes(got.bytes, got.type) : answers.refused(404, 'file_not_found');
    }),
    ...providerRules,
  ],
});
const sharedFull = sharedWith(sharedRows);

export default defineFixtures({
  default: 'many',
  states: {
    made: madeFull,
    madeNone: { ...madeWith(sampleNone), log: { data: logs } },
    madeMany: madeWith(sampleMany),
    madeStopped: { ...madeFull, ...atlasStopped },
    shared: sharedFull,
    sharedNone: { ...sharedWith([]), log: { data: logs } },
    sharedOne: sharedWith(sharedRows.slice(2, 3)),
    sharedMany: sharedWith(manyRows),
    sharedLost: sharedWith(lostRows),
    sharedStopped: { ...sharedFull, ...atlasStopped },
    sharedStarting: { ...sharedFull, ...atlasIs('starting') },
    sharedAttention: { ...sharedFull, ...atlasIs('attention') },
    sharedNoneStopped: { ...sharedWith([]), sessionFolder: { data: {} }, log: { data: logs }, ...atlasStopped },
    sharedLoading: { ...sharedFull, fileList: { pending: true as const } },
    sharedRefused: { ...sharedFull, fileList: { error: 'server' as const } },
    sharedOld: { ...sharedFull, filesCap: { data: false } },
    beside: besideWith(BESIDE_FEEDS),
    besideNone: besideWith([]),
    // One Feed of three Bots: this one asks and two others do, and only the others ask.
    besideOthers: besideWith([{ ...BESIDE_FEEDS[0]!, bots: ['support-desk', 'release-notes', 'scout'], asks: { 'support-desk': 2, 'release-notes': 1, scout: 1 } }]),
    besideQuiet: besideWith([{ ...BESIDE_FEEDS[0]!, bots: ['support-desk', 'release-notes', 'scout'], asks: { 'release-notes': 1, scout: 2 } }]),
    buyer: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] }, rules: buyerFixtures('buyer') },
    eligible: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] }, rules: buyerFixtures('eligible') },
    availabilityUnread: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] }, rules: buyerFixtures('availabilityUnread') },
    many: base,
    readStopped: readProblems('Stopped'),
    readStarting: readProblems('Starting'),
    readAttention: readProblems('Attention'),
    readAddress: readProblems('Address'),
    readSignedOut: readProblems('SignedOut'),
    agentSignInEnded: { ...base, agentLogin: { data: 'ended' as AgentLoginSay } },
    readPassword: readProblems('Password'),
    readLocked: readProblems('Locked'),
    readRealm: readProblems('Realm'),
    readChooseRealm: readProblems('ChooseRealm'),
    readAccess: readProblems('Access'),
    readPermission: readProblems('Permission'),
    readPaused: readProblems('Paused'),
    readUpdate: readProblems('Update'),
    readTimeout: readProblems('Timeout'),
    readUnreachable: readProblems('Unreachable'),
    readService: readProblems('Service'),
    readRate: readProblems('Rate'),
    readUnknown: readProblems('Unknown'),
    readStoppedMany: readProblems('Stopped', 'Stopped', 'Stopped', 'Stopped', 'Stopped', 'Stopped'),
    readOutage: readProblems('Stopped', 'Stopped', 'Stopped', 'Unreachable', 'Unreachable', 'Unreachable', 'Unreachable', 'Unreachable', 'Unreachable', 'Unreachable'),
    readServices: readProblems('Paused', 'Update', 'Service', 'Timeout'),
    readRights: readProblems('Locked', 'Access', 'Permission', 'Realm', 'ChooseRealm'),
    readAccount: readProblems('SignedOut', 'Password', 'Address'),
    readMixed: readProblems('Starting', 'Attention', 'Rate', 'Unknown'),

    // The rail spec's states (kit/layouts/railgrid.spec.ts): paused computers' notices, and names too long for a rail.
    railPaused: (() => {
      const cs = [
        { ...(computers[0] as Computer), id: 'c-atlas', name: 'sunny-red-lemur', suspended: 2 },
        { ...(computers[2] as Computer), id: 'c-cinder', name: 'daring-mint-walrus', hasMore: false },
        { ...(computers[1] as Computer), id: 'c-boreal', name: 'glad-silver-falcon', state: 'running' as const, suspended: 1 },
      ];
      const pick = rows.filter((r) => r.id === 'chief' || r.id === 'scout').map((r) => ({ ...r, name: r.id === 'chief' ? 'bright-crimson-lynx' : 'Chief', status: 'idle' as const }));
      return { ...base, computers: { data: cs }, bots: { data: pick }, view: { data: { ...views, ...Object.fromEntries(pick.map((r) => [r.key, viewOf(r)])) } } };
    })(),
    railLong: (() => {
      const nm = 'a-computer-name-that-goes-on-and-on-and-on-to-sixty-three-chars';
      const cs = [
        { ...(computers[0] as Computer), name: nm, suspended: 12, hasMore: true },
        { ...(computers[2] as Computer), name: 'cinder-production-worker-eu-central-01', listState: 'failed' as const, hasMore: false },
      ];
      // cinder's list failed: no Bot of it was read (data.ts useBots).
      const pick = rows
        .slice(0, 8)
        .map((r, i) => (i % 2 ? r : { ...r, name: `${r.name} with a very long Bot name that keeps going past the rail edge` }))
        .filter((r) => r.computerId !== 'c-cinder');
      return { ...base, computers: { data: cs }, bots: { data: pick }, view: { data: { ...views, ...Object.fromEntries(pick.map((r) => [r.key, { ...views[r.key]!, name: r.name }])) } } };
    })(),
    // Bots on one computer: only atlas has Bots and no computer has a note, so the list does not group by computer and draws its
    // Computer column (hidden once the Bots span computers). table.fit.test, page.spec.
    oneComputer: { ...base, computers: { data: computers.map((c) => ({ ...c, hasMore: false })) }, bots: { data: rows.filter((r) => r.computerId === 'c-atlas') } },
    // The same with a computer name that fits a 180 px column but not 166 px: the link ends in an ellipsis inside its cell.
    longComputer: {
      ...base,
      computers: { data: computers.map((c) => (c.id === 'c-atlas' ? { ...c, name: 'production-worker-01' } : { ...c, hasMore: false })) },
      bots: { data: rows.filter((r) => r.computerId === 'c-atlas') },
    },
    railOne: { ...base, computers: { data: [computers[0] as Computer] }, bots: { data: rows.filter((r) => r.id === 'chief') } },
    railGroups: (() => {
      const cs = Array.from({ length: 7 }, (_, i) => ({ ...(computers[0] as Computer), id: i === 0 ? 'c-atlas' : `c-g${i}`, name: i === 0 ? 'atlas' : `computer-${i}`, suspended: i === 2 ? 1 : 0 }));
      const moved = rows.slice(0, 21).map((r, i) => ({ from: r.key, row: { ...r, computerId: cs[i % 7]!.id, key: botKey(cs[i % 7]!.id, r.realm, r.id) } }));
      const pick = moved.map((m) => m.row);
      // Each moved Bot's page sits under its new key (the agent reads a Bot by its computer).
      return { ...base, computers: { data: cs }, bots: { data: pick }, view: { data: { ...views, ...Object.fromEntries(moved.map((m) => [m.row.key, { ...views[m.from]!, key: m.row.key }])) } } };
    })(),
    noComputer: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] } },
    // Computer colours (core worldColours): atlas blue; cinder takes cedar's value, which is not a hex colour (no mark).
    colours: { ...base, computers: { data: computers.map((c) => (c.id === 'c-atlas' ? { ...c, color: worldColours.atlas } : c.id === 'c-cinder' ? { ...c, color: worldColours.cedar } : c)) } },
    // An empty list has nothing past it: no computer reads "more than listed" (meta.total is 0).
    empty: { ...base, bots: { data: [] as BotRow[] }, computers: { data: computers.map((c) => ({ ...c, hasMore: false })) } },
    // Two of atlas's Bots are paused after a sign-in change: the list notice with its Resume button.
    suspendedNotice: { ...base, computers: { data: computers.map((c) => (c.id === 'c-atlas' ? { ...c, suspended: 2 } : c)) } },
    // atlas has two notes in one notice (more Bots than listed, and 2 paused): Resume still ends the notice.
    // A running computer with every Bot paused and none listed: the table draws its empty state, the notes stay above it.
    suspendedNoBots: { ...base, bots: { data: [] as BotRow[] }, computers: { data: computers.map((c) => (c.id === 'c-atlas' ? { ...c, suspended: 2, hasMore: false } : { ...c, hasMore: false })) } },
    suspendedCombined: { ...base, computers: { data: computers.map((c) => (c.id === 'c-atlas' ? { ...c, suspended: 2, hasMore: true } : c)) } },
    noRunning: {
      ...base,
      computers: { data: computers.map((c) => ({ ...c, state: 'stopped' as const, hasMore: false, suspended: 0 })) },
      bots: { data: [] as BotRow[] },
    },
    // No computer running, one with a long name: the Start column holds the chip button whatever the name.
    noRunningLong: { ...noRunningState, computers: { data: noRunningState.computers.data.map((c) => (c.id === 'c-atlas' ? { ...c, name: 'production-worker-eu-central-01' } : c)) } },
    // The start of a stopped computer got no answer (a 5xx): the change stays held, the page never resends it.
    startUnknown: { ...noRunningState, rules: [...providerRules, ...lifecycleFixtures.unknown] },
    partial: {
      ...base,
      computers: {
        data: [
          computers[0] as Computer,
          { ...(computers[1] as Computer), state: 'starting' as const },
          { ...(computers[2] as Computer), listState: 'failed' as const, readError: { status: 504 }, hasMore: false },
        ],
      },
      bots: { data: rows.filter((r) => r.computerId !== 'c-cinder') },
    },
    error: { ...base, computers: { error: 'server' as const }, bots: { error: 'server' as const } },
    pending: { ...base, bots: { pending: true as const }, computers: { pending: true as const } },
    // Bot page states
    waitingApprove: withFirst({ gate: confirmGate, attention: [] }),
    // The same with no task that waits as well.
    waitingApproveOnly: { ...withFirst({ gate: confirmGate, attention: [] }), delegates: { data: { ...delegateMap, [first.key]: [] } } },
    // The same approval while a message waits behind it.
    waitingApproveMessage: withFirst({ gate: { ...confirmGate, messageWaits: 'one' }, queued: 1, attention: [] }),
    // Calls longer than the one line of the Bot's own read (cut after 300 characters): the session has them whole.
    waitingApproveLong: { ...withFirst({ gate: asksToRun('gate-24', RUN_LINES), attention: [] }), rules: [sessionRule('gate-24', RUN_LINES), ...providerRules] },
    waitingApproveWide: { ...withFirst({ gate: asksToRun('gate-2000', RUN_WIDE), attention: [] }), rules: [sessionRule('gate-2000', RUN_WIDE), ...providerRules] },
    // The session does not answer, but the Bot's own read has the whole text (an agent that sends it).
    waitingApproveText: { ...withFirst({ gate: { ...asksToRun('gate-24', RUN_LINES), text: RUN_LINES }, attention: [] }), rules: [reply(agent.agentRoutes.session, answers.refused(503, 'service_unavailable')), ...providerRules] },
    // The session does not answer: only the beginning of the command is known.
    waitingApproveUnread: { ...withFirst({ gate: asksToRun('gate-24', RUN_LINES), attention: [] }), rules: [reply(agent.agentRoutes.session, answers.refused(503, 'service_unavailable')), ...providerRules] },
    // The same, from an agent that sends the beginning as it is written (a command over its limit of 64 KB).
    waitingApproveBegins: { ...withFirst({ gate: { ...asksToRun('gate-24', RUN_LINES), begins: RUN_LINES }, attention: [] }), rules: [reply(agent.agentRoutes.session, answers.refused(503, 'service_unavailable')), ...providerRules] },
    // The session waits on another approval than the one the Bot's read names.
    waitingApproveOther: { ...withFirst({ gate: asksToRun('gate-24', RUN_LINES), attention: [] }), rules: [sessionRule('gate-25', RUN_BUILD), ...providerRules] },
    waitingAnswer: withFirst({ gate: { ...confirmGate, id: 'gate-2', type: 'question', summary: 'Which branch should I deploy from: main or release?', tool: null, advanced: null } }),
    // The same question, answered in another window a moment before: the agent refuses this answer and says so.
    answerNotUsed: {
      ...withFirst({ gate: { ...confirmGate, id: 'gate-2', type: 'question', summary: 'Which branch should I deploy from: main or release?', tool: null, advanced: null } }),
      decideGate: { outcome: 'failed' as const, code: 'gate_already_answered' },
    },
    gateRecovery: { ...withFirst({ gate: confirmGate }), decideGate: { outcome: 'pending' as const } },
    idle: { ...base, ...quiet },
    working: withFirst({ turnRunning: true, turnId: 'turn-7f3a', tasksOpen: 2, queued: 1 }),
    // The Bot and its helper at work on different models: the helper's card says both (parts/TaskAbout).
    workingOtherModel: { ...withFirst({ gate: null, attention: [], turnRunning: true, turnId: 'turn-7f3a', tasksOpen: 1, tasksBusy: 1, queued: 0 }), delegates: { data: { ...delegateMap, [first.key]: [claudeHelper] } } },
    // Paused at its limit once the turn that spent the last unit has ended (the agent's refusal comes after it).
    paused: withFirst({ pausedAtLimit: true, autonomy: { used: 20, max: 20 }, turnRunning: false, turnId: null, sessionModel: null }),
    // Three- and four-digit queues, for the list's status column (it shows the short form, the full count stays).
    manyQueued: { ...base, bots: { data: manyQueuedRows }, view: { data: { ...views, ...Object.fromEntries(manyQueuedRows.filter((r, i) => r !== rows[i]).map((r) => [r.key, viewOf(r)])) } } },
    // The Bot's only attention is a chat app (no gate), so the header's Fix is the primary button.
    chatAppAttention: withFirst({ gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }] }),
    // Two groups ask the first Bot's Telegram app to be let in, whose privacy is on; one approved group it cannot read.
    chatsWaiting: {
      ...withFirst({ gate: null, attention: [{ row: 'channels', key: 'chatwait' }], turnRunning: false, turnId: null, sessionModel: null }),
      bots: { data: rows.map((r) => (r === first ? { ...r, status: 'idle' as const, chatsWaiting: 2, privacyOn: true } : r)) },
      channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, chats: 4, chatRows: [...c.chatRows.map((x) => (x.id === 'cht-support' ? { ...x, canRead: false } : x)), { id: 'cht-ask-1', platformChat: '-100777', kind: 'group' as const, title: 'Release night', state: 'requested', view: chatView() }, { id: 'cht-ask-2', platformChat: '-100778', kind: 'group' as const, title: 'Design team', state: 'requested', view: chatView() }] } : c)) } } },
    },
    needsKey: withFirst({ provider: { id: 'openai', label: 'openai', ready: 'needs_key' }, model: 'openai/gpt-5', modelLabel: specLabel('openai/gpt-5'), attention: [{ row: 'model', key: 'provider' }] }),
    // The first Bot follows the AI page (no model of its own). The agents read names no Bots pin, so it answers with
    // the bot agent's shipped Hoody Free; with the agents read failed the Hub cannot tell which, and says the Bots default.
    // One state builds both the page and its list row (withFirst → listFor), so they agree on every field.
    followsAiPage: withFirst({ model: '', modelLabel: 'Bots default (AI page)', provider: { id: '', label: '', ready: 'unknown' } }),
    followsAiPageUnread: { ...withFirst({ model: '', modelLabel: 'Bots default (AI page)', provider: { id: '', label: '', ready: 'unknown' } }), helperAgents: { error: 'server' as const } },
    voiceOwn: withFirst({ speech: { enabled: true, ready: null, why: null, config: ownVoice } }),
    voiceBroken: { ...base, voiceCheck: { data: voiceBroken } },
    voiceCheckLost: { ...base, voiceCheck: { error: 'server' as const } },
    voiceModelsLost: { ...base, audioTts: { error: 'server' as const }, audioStt: { error: 'server' as const } },
    voiceSaveRefused: { ...withFirst({ speech: { enabled: true, ready: null, why: null, config: ownVoice } }), saveSettings: { outcome: 'failed' as const, code: 'model_unavailable' } },
    // Helpers with a model of their own: an ordinary one, and one of the person's plan with an ordinary one beside it.
    workersOwn: withFirst({ workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { model: 'openai/gpt-5', thinking: '', effort: '' }, follows: false, parallel: { mode: '', max: null } } }),
    workersClaude: withFirst({ workers: { known: true, backend: 'acp', allowed: ['llm', 'acp'], agent: 'claude', model: 'claude-sonnet-5-5', options: { model: 'hoody-ai/hoody-free', thinking: '', effort: '' }, follows: false, parallel: { mode: '', max: null } } }),
    // A combined model answers for the Bot, which its helpers cannot use: there is no checkbox, only the list.
    workersCombined: withFirst({ model: 'fusion/duo', modelLabel: specLabel('fusion/duo'), provider: { id: 'fusion', label: 'fusion', ready: 'unknown' }, workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { model: 'hoody-ai/hoody-free', thinking: '', effort: '' }, follows: false, parallel: { mode: '', max: null } } }),
    // A model per task, a model of the plan beside them, two agents to work as.
    workersRouting: withFirst({
      workers: { known: true, backend: 'llm', allowed: ['llm', 'acp'], agent: 'claude', model: '', options: { model: 'hoody-ai/hoody-free', thinking: '', effort: '' }, follows: false, parallel: { mode: '', max: null } },
      routing: 'auto',
      routingSet: { mode: 'auto', light: { model: 'hoody-ai/hoody-free', thinking: '' }, heavy: { model: 'openai/gpt-5', thinking: 'high' } },
      allowedAgents: ['research', 'writer'],
    }),
    workersOld: withFirst({ workers: { known: false, backend: 'llm', allowed: ['llm'], agent: '', model: '' } }),
    // Runs on: a Bot whose conversation runs on Claude Code (haiku), with its log; one saved back to Hoody AI models whose conversation
    // still runs on Claude Code (the switch waits for a restart); a computer whose agent is too old to offer the choice.
    runsClaude: {
      ...withFirst({ lead: { backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' }, sessionId: 'sess-chief', sessionModel: 'haiku', turnRunning: false, turnId: null, gate: null }),
      log: { data: { ...logs, [first.key]: { rows: claudeRows, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } },
    },
    runsWaiting: withFirst({ lead: { backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' }, sessionId: 'sess-chief', sessionModel: 'haiku', turnRunning: false, turnId: null, gate: null }),
    runsOld: { ...withFirst({ turnRunning: false, turnId: null, gate: null, sessionModel: null }), leadCap: { data: false } },
    // A model-only save while the Claude Code conversation runs haiku: sonnet waits for a restart (header and Details say both).
    runsModelNext: withFirst({ lead: { backend: 'acp', delegatedModel: 'sonnet', sessionBackend: 'acp' }, sessionId: 'sess-chief', sessionModel: 'haiku', turnRunning: false, turnId: null, gate: null }),
    // A view whose Runs on the Hub cannot read (data.ts leadOf undefined): the header says it can't tell, never Hoody AI models.
    runsUnread: (() => {
      const v = viewOf(first, { turnRunning: false, turnId: null, gate: null, sessionModel: null });
      delete (v as Partial<BotView>).lead;
      return { ...base, ...listFor(v), view: { data: { ...views, [first.key]: v } } };
    })(),
    runsRefused: { ...withFirst({ lead: { backend: 'acp', delegatedModel: 'haiku', sessionBackend: null }, turnRunning: false, turnId: null, gate: null, sessionModel: null }), saveSettings: { outcome: 'failed' as const, code: 'model_unavailable' } },
    workersRefused: { ...withFirst({ workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { model: 'openai/gpt-5', thinking: '', effort: '' }, follows: false, parallel: { mode: '', max: null } } }), saveSettings: { outcome: 'failed' as const, code: 'model_unavailable' } },
    // The first Bot's conversation in markdown.
    markdown: { ...withFirst({ gate: null, attention: [] }), log: { data: { ...logs, [first.key]: { rows: markdownRows, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } } },
    // One busy turn (rhythmRows): choices, a task update, a one-word reply, a task report, a summary with headings and a
    // table, and the next approval waiting at the end. The reading rhythm of the thread is judged on it.
    rhythm: { ...withFirst({ gate: rhythmGate, attention: [] }), rules: [sessionRule(rhythmGate.id, RUN_SCAN), ...providerRules], log: { data: { ...logs, [first.key]: { rows: rhythmRows, live: 'up_to_date' as const, hasOlder: true, archiveRows: 0 } } } },
    // Task reports in the thread (reportRows): a long one, a failed one, one the agent cut.
    taskReport: { ...withFirst({ gate: null, attention: [], turnRunning: false, turnId: null, sessionModel: null }), log: { data: { ...logs, [first.key]: { rows: reportRows, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } } },
    // A reply with a six-column table (wideTableRows): on a phone it scrolls in its own region, every word whole.
    wideTable: { ...withFirst({ gate: null, attention: [] }), log: { data: { ...logs, [first.key]: { rows: wideTableRows, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } } },
    // A long thread whose last reply names a page on the computer itself: the address is not a link, its Copy is (Prose),
    // and Copy's hidden status line ends the thread. The Bot pane scrolls to the thread's end and no further (scroll.end.spec).
    localLinkEnd: {
      ...withFirst({ gate: null, attention: [] }),
      log: { data: { ...logs, [first.key]: { rows: [...logRows(14), { seq: 120, kind: 'bot' as const, text: 'All 8 pages answer on http://127.0.0.1:8110/ now.', at: ago(1), raw: null, delegateTitle: null, sessionId: null, sender: null }], live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } },
    },
    noExpect: withFirst({ caps: { botExpect: false, botGateHttp: false, botTurnCancel: false } }),
    // After the agent restarted: three messages queued, the reply cut short, and three tasks that could not be re-attached
    // (long [gone] rows). Beside the list the pane stays as tall as its box and the thread scrolls in its own (scroll.end.spec).
    queuedGone: {
      ...withFirst({ gate: null, attention: [], turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 0, queued: 3 }),
      log: { data: { ...logs, [first.key]: { rows: queuedGoneRows, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } },
    },
    autoApprove: withFirst({ yolo: true }),
    // Link states
    noLink: withLink(null),
    noLinkNames: { ...withLink(null), linkOffer: offersInTurn },
    // The addresses read has not answered, or failed: no row can say whether its Bot has an address.
    linkReadPending: { ...base, ...quiet, link: { pending: true as const } },
    linkReadFailed: { ...base, ...quiet, link: { error: 'server' as const } },
    // Delete Bot stopped at its link (data.ts deleteBotFlow): only the project's owner may remove it, so the Bot stays.
    deleteLinkOwnerOnly: { ...base, botAction: { outcome: 'failed' as const, code: 'BOT_LINK_OWNER_ONLY' } },
    linkPropagating: withLink(linkOf(first, { propagation: { state: 'pending', pending: 2, failed: 0, succeeded: 1, targets: 3 } })),
    // A link the server made at 8 o'clock UTC (tests set the clock just after it). The API cannot say whether its
    // address answers (a server without the address check), so the page falls back on the created time.
    linkFresh: withLink(linkOf(first, { createdAt: '2026-10-25T08:00:00.000Z' })),
    // The API's address check of a new link (useLinkAddress reads the link itself): still spreading, blocked, and just
    // live (15 s before the instant the terminal frames are drawn at, scripts/term/clock.ts GOLDEN_NOW; tests set that clock).
    linkAddressPending: { ...withLink(linkOf(first, { createdAt: ago(0.25) })), linkAddress: { data: { address: { state: 'pending', readyAt: null }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    linkAddressFailed: { ...withLink(linkOf(first, { createdAt: ago(10) })), linkAddress: { data: { address: { state: 'failed', readyAt: null }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    // Still spreading, but the link's publication to its server failed: it may not start working by itself.
    linkAddressStalled: { ...withLink(linkOf(first, { createdAt: ago(3) })), linkAddress: { data: { address: { state: 'pending', readyAt: null }, speaks: true, at: '', uid: '', applied: false, failed: true, rev: null } } },
    linkAddressLive: { ...withLink(linkOf(first, { createdAt: '2026-11-11T08:58:30.000Z' })), linkAddress: { data: { address: { state: 'ready', readyAt: '2026-11-11T08:59:45.000Z' }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    // The same just-live address, but the newer read of the link shows its visitors turned off (changed elsewhere since the
    // list was read): the page says nothing about the address.
    linkAddressLiveNowPrivate: { ...withLink(linkOf(first, { createdAt: '2026-11-11T08:58:30.000Z' })), linkAddress: { data: { address: { state: 'ready', readyAt: '2026-11-11T08:59:45.000Z' }, speaks: false, at: '', uid: '', applied: true, failed: false, rev: null } } },
    // An older link whose address answers (read on the link): no line.
    linkAddressReadyOld: { ...withLink(linkOf(first)), linkAddress: { data: { address: { state: 'ready', readyAt: ago(60 * 24 * 12) }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    // The link's own read cannot say whether its address answers (unknown): the page claims nothing about the address.
    linkAddressUnknown: { ...withLink(linkOf(first)), linkAddress: { data: { address: { state: 'unknown', readyAt: null }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    // The address answers, but the change that opened the link is still on its way to its server: not "Online" yet.
    linkAddressReadyApplying: { ...withLink(linkOf(first)), linkAddress: { data: { address: { state: 'ready', readyAt: ago(60 * 24 * 12) }, speaks: true, at: '', uid: '', applied: false, failed: false, rev: null } } },
    // An older link whose address answers: the lasting "Online" status (its shot). Its own link id: the page keeps what it
    // saw of each link for the page's life (a link seen still applying owes the serving wait before "Online"), and the
    // terminal gate draws every case in one process, so a case before it showing the same link would hold the word back.
    linkAddressWorking: { ...withLink(linkOf(first, { id: `url-${first.id}-addr` })), linkAddress: { data: { address: { state: 'ready', readyAt: ago(60 * 24 * 12) }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    // The same just-live address on a link that is off: the page says nothing about the address.
    linkAddressLiveOff: { ...withLink(linkOf(first, { createdAt: '2026-11-11T08:58:30.000Z', status: 'disabled', ownerEnabled: false })), linkAddress: { data: { address: { state: 'ready', readyAt: '2026-11-11T08:59:45.000Z' }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    linkFrozen: withLink(linkOf(first, { status: 'frozen', statusReason: 'The account has an unpaid balance.' })),
    linkOff: withLink(linkOf(first, { status: 'disabled', statusReason: 'owner_disabled', ownerEnabled: false })),
    // Visitors off (a link pairing made for an answering Bot starts this way): only the owner's other Bots can ask it.
    linkPrivate: withLink(linkOf(first, { visitors: false })),
    // The link turned off while its visitors are off too.
    linkOffPrivate: withLink(linkOf(first, { status: 'disabled', ownerEnabled: false, visitors: false })),
    // A frozen link whose visitors are off.
    linkFrozenPrivate: withLink(linkOf(first, { status: 'frozen', statusReason: 'The account has an unpaid balance.', visitors: false })),
    // The Bot and its Feed (parts/InFeed.tsx): in one with questions, in one without, in none though there is one, in none and none
    // there, a list that cannot be read, and open to visitors, which keeps it out of every Feed.
    inFeed: { ...withLink(null), feedsCap: { data: true }, feeds: { data: [feedWith([first.id, second.id], 3)] } },
    inFeedQuiet: { ...withLink(null), feedsCap: { data: true }, feeds: { data: [feedWith([first.id], 0)] } },
    feedOther: { ...withLink(null), feedsCap: { data: true }, feeds: { data: [feedWith([second.id], 2)] } },
    feedNone: { ...withLink(null), feedsCap: { data: true }, feeds: { data: [] as BotFeed[] } },
    feedUnread: { ...withLink(null), feedsCap: { data: true }, feeds: { error: 'server' as const } },
    feedVisitors: { ...withLink(linkOf(first)), feedsCap: { data: true }, feeds: { data: [feedWith([second.id], 2)] } },
    // The suggestion carries no zone: it is read from the address of a link that exists, or unknown before the first link.
    noModels: { ...base, rules: providerRulesFor([]), models: { data: [] as ModelRow[] } },
    manyModels: { ...base, rules: providerRulesFor(manyModels), models: { data: manyModels } },
    claudePlan: { ...base, rules: claudePlanRules, models: { data: planModels } },
    claudeSignedIn: { ...base, rules: claudeSignedInRules, models: { data: planModels } },
    // A Bot that answers with the person's own Claude on a level, its helpers on another model of it with another level.
    claudeThinks: {
      ...withFirst({ lead: { backend: 'acp', delegatedModel: 'claude-sonnet-5-6', sessionBackend: 'acp' }, effort: 'medium', turnRunning: false, turnId: null, gate: null,
        workers: { known: true, backend: 'acp', allowed: ['acp'], agent: 'claude', model: 'claude-haiku-5-5', options: { model: '', thinking: '', effort: 'high' }, follows: false, parallel: { mode: '', max: null } } }),
      rules: claudeSignedInRules, models: { data: planModels },
    },
    // The computer's agent is slow to answer: the chooser waits, then shows the real list.
    modelsSlow: { ...base, rules: providerRulesFor(models, 20000) },
    modelsSoon: { ...base, rules: providerRulesFor(models, 3000) },
    // The computer's agent is not answering yet (a computer just made): its model reads fail with a gateway error after a
    // moment, so New Bot's Create says the check failed (Try again, Use it anyway), never "checking".
    modelsDown: {
      ...base,
      rules: [
        reply(providers.providerRoutes.version, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null })),
        reply(providers.providerRoutes.providers, answers.pending5xx(502, 1500)),
        reply(providers.providerRoutes.models, answers.pending5xx(502, 1500)),
      ],
    },
    models7k: (() => {
      const m = models7kRules();
      return { ...base, rules: m.rules, models: { data: m.data } };
    })(),
    zoneFromLink: { ...base, linkOffer: { data: { ...offer, zone: '' } } },
    zoneOtherDomain: {
      ...base,
      link: { data: Object.fromEntries(rows.map((r) => [r.key, r.link === 'none' ? null : { ...linkOf(r), url: `https://${r.id}-shop-bot.pals.example.test` }])) },
      linkOffer: { data: { ...offer, zone: '' } },
    },
    newBotModelRefused: { ...base, createBot: { outcome: 'failed' as const, code: 'model_unavailable' } },
    myIpV6: { ...base, myIp: { data: { ip: '2001:db8::7', version: 6 as const, country: 'PT', city: 'Porto' } } },
    zoneUnknown: { ...base, link: { data: Object.fromEntries(Object.keys(links).map((k) => [k, null])) }, linkOffer: { data: { ...offer, zone: '' } } },
    linkNoZone: { ...withLink(linkOf(first, { url: '' })), linkOffer: { data: { ...offer, door: 'unavailable' as const, zone: '' } } },
    keyLost: { ...base, ...quiet, rotateKey: { outcome: 'pending' as const } },
    noKeys: withLink(linkOf(first, { keys: [] })),
    // An answer that carried no key list (data.ts linkOf: keysKnown false): the keys are unknown, not none.
    keysUnknown: withLink(linkOf(first, { keys: [], keysKnown: false })),
    // A link with its own call limits (the glance says them, not the 60 / 120 defaults).
    linkLimits: withLink(linkOf(first, { limits: { key_rpm: 30, bot_rpm: 90 } })),
    // A first link whose create was refused, or got no answer (the page stays on the drawer).
    linkCreateFailed: { ...withLink(null), createLink: { outcome: 'failed' as const, code: 'url_create_failed' } },
    linkCreateUnknown: { ...withLink(null), createLink: { outcome: 'pending' as const } },
    // A first link whose create answers late (done after 600 ms): what the person does meanwhile must stand.
    linkCreateSlow: { ...withLink(linkOf(first, { keys: [] })), createLink: { outcome: 'done' as const, data: linkOf(first, { keys: [] }), delayMs: 600 } },
    revokeAllUnknown: { ...base, ...quiet, keyRevokeAll: { outcome: 'pending' as const } },
    keysFull: withLink(linkOf(first, { keys: Array.from({ length: 20 }, (_, i) => keyOf(`kfull${String(i).padStart(7, '0')}`, `key ${i + 1}`)) })),
    botFiles: filesState(),
    botFilesHeld: filesState({ cut: true }),
    botFilePicture: filesState({ only: 0 }),
    botFileDocument: filesState({ only: 1 }),
    botFileExpired: filesState({ only: 2 }),
    botFilesDisabled: filesState({ accept: false }),
    botFilesUnlisted: filesState({ listed: false }),
    botFilesUnread: filesState({ unread: true }),
    // A conversation started before the lead had file tools: no attach, and the composer says a restart turns files on.
    botFilesLegacy: filesState({ lead: 'off' }),
    // The owner lowered "Maximum file size" to 4 bytes after this page read the settings: a 5-byte file is over it, and the
    // agent's refusal names the limit and that setting (the any-type shape is covered by the unit tests).
    botFilesTooLarge: filesState({ refuse: { status: 413, code: 'file_too_large', details: { max_bytes: 4, switch: 'max_file_bytes' } } }),
    // The agent's own 503 on a send: the message was not queued (an inline file may have been stored), so the draft stays.
    botFilesUnavailable: filesState({ refuse: { status: 503, code: 'service_unavailable', details: { reason: 'outcome_unknown' } } }),
    // A cut send whose key now says the Bot dropped it with its delivery unknown: held, Stop tracking only.
    botFilesDropUnknown: filesState({ cut: true, dropped: 'outcome_unknown' }),
    // A file the Bot shared whose delivery could not be confirmed (the agent's file_delivery_unknown row).
    botFileDeliveryUnknown: filesState({ only: 0, rows: [fileUnknownRow] }),
    // Activity, work, chat apps
    // The same Bot with no open task: nothing in flight, the activity line empty (its height kept).
    quietNoTasks: { ...base, ...quiet, delegates: { data: { ...delegateMap, [first.key]: [] } } },
    // More open tasks than a glance holds, two of them waiting: the tab has its search and its headings.
    manyTasks: {
      ...withFirst({ turnRunning: true, turnId: 'turn-7f3a', tasksOpen: 14, queued: 0 }),
      delegates: { data: { ...delegateMap, [first.key]: [...openTasks, liveTasks[0] as Delegate, ...Array.from({ length: 11 }, (_, i) => ({ ...(openTasks[0] as Delegate), sessionId: `sess-m${i + 1}`, title: `Check the order export, part ${i + 1}`, startedAt: ago(15 + i) }))] } },
    },
    // The reads of all three tabs still on their way, or answered with a server error.
    tabsLoading: { ...base, ...quiet, delegates: { pending: true as const }, channels: { pending: true as const }, link: { pending: true as const } },
    tabsRefused: { ...base, ...quiet, delegates: { error: 'server' as const }, channels: { error: 'server' as const }, link: { error: 'server' as const } },
    // Names longer than a phone's line in all three tabs: tasks, chat apps, keys and the address.
    longNames: {
      ...withFirst({ gate: null, attention: [], turnRunning: true, turnId: 'turn-7f3a', tasksOpen: 2, queued: 0 }),
      delegates: { data: { ...delegateMap, [first.key]: [
        { ...(openTasks[0] as Delegate), title: 'Read the deploy log of the staging shop and write down every warning that was not there last week', computerId: 'c-cinder' },
        { ...(openTasks[1] as Delegate), title: 'Draft a reply to the reader who asked about the refund_policy_for_orders_outside_the_country_2026' },
      ] } },
      channels: { data: { [first.key]: { channels: channelList.map((c) => ({ ...c, label: c.id === 'ch-tg' ? 'Support chat for customers in Portugal, Spain and Italy' : c.id === 'ch-sl' ? 'team-workspace-for-the-northern-warehouse-and-returns' : c.label })) } } },
      link: { data: { ...links, [first.key]: linkOf(first, {
        url: 'https://chief-shop-bot-for-the-northern-warehouse.hoody.bot',
        keys: [
          keyOf('k1a2b3c4d5e6', 'website widget on the shop and the partner pages in four languages', { access: 'chat', accessChosen: true, allowlist: ['203.0.113.0/24'], notes: 'Used by the shop widget and the two partner pages until the end of the season' }),
          keyOf('k9z8y7x6w5v4', 'ci_checks_nightly_build_and_release_pipeline_main', { access: 'full', accessChosen: true, enabled: false }),
        ],
      }) } },
    },
    // At work with no open task: the line says the Bot is working, with its Stop.
    workingNoTasks: { ...withFirst({ turnRunning: true, turnId: 'turn-7f3a', queued: 0 }), delegates: { data: { ...delegateMap, [first.key]: [] } } },
    reconnecting: { ...base, ...quiet, log: { data: { ...logs, [first.key]: { ...(logs[first.key] as LogPage), live: 'reconnecting' as const } } } },
    noStream: { ...base, ...quiet, log: { data: { ...logs, [first.key]: { ...(logs[first.key] as LogPage), live: 'no_stream' as const } } } },
    logEmpty: { ...base, ...quiet, log: { data: { ...logs, [first.key]: { rows: [], live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } } },
    logError: { ...base, ...quiet, log: { error: 'server' as const } },
    stopUnknown: { ...base, ...quiet, stopDelegate: { outcome: 'pending' as const } },
    stopFailed: { ...base, ...quiet, stopDelegate: { outcome: 'failed' as const, code: 'stop_failed' } },
    stopNotSent: { ...base, ...quiet, stopDelegate: { outcome: 'not_sent' as const, code: 'READ_BACK_FIRST' } },
    // The stop went through and a program the task started may still run.
    stopLeft: { ...base, ...quiet, stopDelegate: { ...ok, data: { programMayRun: true } } },
    noChannels: { ...base, ...quiet, channels: { data: { [first.key]: { channels: [] } } } },
    // Telegram runs and asks nothing, Discord is paused, Slack is not connected: the tab's marks in all three kinds.
    channelsSome: { ...base, ...quiet, bots: { data: quiet.bots.data.map((r) => (r.key === first.key ? { ...r, chatApps: ['telegram' as const, 'discord' as const] } : r)) }, channels: { data: { [first.key]: { channels: channelList.filter((c) => c.kind !== 'slack').map((c) => ({ ...c, notes: [] })) } } } },
    channelsPaused: { ...base, ...quiet, channels: { data: { [first.key]: { channels: channelList.map((c) => ({ ...c, state: 'paused' as const, enabled: false })) } } }, channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } } },
    // The Bot has its chat apps paused while the list still reads them as running (the apps' own state follows later).
    channelsPausedBot: { ...base, ...quiet, channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } } },
    // The Bot's view still says a chat app needs a fix (a group waiting, no owner) while its channel settings
    // already say the apps are paused (one refetch after the pause, or a second writer until the poll): a paused app asks nothing.
    chatsWaitingPausedBot: {
      ...withFirst({ gate: null, attention: [{ row: 'channels', key: 'chatwait' }], turnRunning: false, turnId: null, sessionModel: null }),
      bots: { data: rows.map((r) => (r === first ? { ...r, status: 'idle' as const, chatsWaiting: 2, privacyOn: true } : r)) },
      channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } },
    },
    // Both of the chat apps' lines at once (an app with no owner, and a group waiting), while the apps are paused: neither may leave a Fix.
    chatAppsBothPausedBot: {
      ...withFirst({ gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }, { row: 'channels', key: 'chatwait' }], turnRunning: false, turnId: null, sessionModel: null }),
      bots: { data: rows.map((r) => (r === first ? { ...r, status: 'idle' as const, chatsWaiting: 2, privacyOn: true } : r)) },
      channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } },
    },
    // The model needs a key as well: pausing the apps takes only the chat apps' line away, the Fix to the settings stays.
    needsKeyChatsPausedBot: {
      ...withFirst({ gate: null, provider: { id: 'openai', label: 'openai', ready: 'needs_key' }, model: 'openai/gpt-5', modelLabel: specLabel('openai/gpt-5'), attention: [{ row: 'model', key: 'provider' }, { row: 'channels', key: 'chatwait' }], turnRunning: false, turnId: null, sessionModel: null }),
      bots: { data: rows.map((r) => (r === first ? { ...r, status: 'idle' as const, chatsWaiting: 2, privacyOn: true, model: 'openai/gpt-5', modelLabel: specLabel('openai/gpt-5') } : r)) },
      channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } },
    },
    chatAppAttentionPausedBot: {
      ...withFirst({ gate: null, attention: [{ row: 'channels', key: 'chatapp', why: 'awaiting_owner' }], turnRunning: false, turnId: null, sessionModel: null }),
      channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } },
    },
    noChannelsPaused: { ...base, ...quiet, channels: { data: { [first.key]: { channels: [] } } }, channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } } },
    pauseUnknown: { ...base, ...quiet, channelsPause: { outcome: 'pending' as const } },
    // New Bot flow outcomes
    newBotUnknown: { ...base, createBot: { outcome: 'pending' as const } },
    newBotNameTaken: { ...base, createBot: { outcome: 'done' as const, data: { ...newBotDone, state: 'nametaken' as const, secret: null } } },
    newBotNoLink: { ...base, createBot: { outcome: 'done' as const, data: { ...newBotDone, link: null, secret: null } } },
    // A new Bot whose link's create answer says its address is still spreading, and so does the read after it.
    newBotLinkPending: { ...base, createBot: { outcome: 'done' as const, data: { ...newBotDone, link: { ...newBotDone.link!, address: { state: 'pending' as const, readyAt: null } } } }, linkAddress: { data: { address: { state: 'pending', readyAt: null }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null } } },
    newBotKeyLost: { ...base, createBot: { outcome: 'done' as const, data: { ...newBotDone, state: 'keylost' as const, secret: null } } },
    channelChangeFailed: { ...base, channelChange: { outcome: 'failed' as const, code: 'channel_failed' } },
    // Two keys from before a key could be limited, and one the owner has decided about.
    oldKeys: { ...base, link: { data: { ...links, [first.key]: linkOf(first, { keys: [
      keyOf('k1a2b3c4d5e6', 'website widget', { access: 'full', accessChosen: false }),
      keyOf('k9z8y7x6w5v4', 'ci checks', { access: 'full', accessChosen: false, enabled: false }),
      keyOf('k2w3e4r5t6y7', 'team chat', { access: 'full', accessChosen: true }),
    ] }) } } },
    // A key that can send files.
    keySendsFiles: { ...base, link: { data: { ...links, [first.key]: linkOf(first, { keys: [keyOf('k1a2b3c4d5e6', 'website widget', { access: 'chat', accessChosen: true, files: true })] }) } } },
    // An API that offers no choice of what a key can do: neither the link nor a key says anything of it.
    keyNoChoice: { ...base, link: { data: { ...links, [first.key]: linkOf(first, { keyAccess: false, keyFiles: false, keys: [keyOf('k1a2b3c4d5e6', 'website widget'), keyOf('k9z8y7x6w5v4', 'ci checks', { enabled: false })] }) } } },
    // A key change the agent refuses (a key's Pause, Resume or Revoke).
    keyChangeFailed: { ...base, keyChange: { outcome: 'failed' as const, code: 'key_failed' } },
    noFinished: { ...base, ...quiet, delegates: { data: { ...delegateMap, [first.key]: openTasks } }, delegatesFinished: { data: { [first.key]: { rows: [], total: 0 } } }, delegatesClosedCount: { data: { [first.key]: 0 } } },
    // Tasks whose conversations the fixture agent holds: opening one shows it live (an approval waiting, a working turn, an answered one).
    tasksLive: { ...base, delegates: { data: { ...delegateMap, [first.key]: liveTasks } } },
    // The Bot itself idle (no turn, nothing of its own waiting) while two of its tasks work in the background, one of them on an
    // approval, and a third finished its work (a quiet thread that must not look stuck): the dock's background line, the
    // header and the list row say so.
    tasksBackground: { ...withFirst({ turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 3, tasksBusy: 2 }), delegates: { data: { ...delegateMap, [first.key]: liveTasks } } },
    // The same Bot as an agent lists it that says how many of its tasks wait for a person: its row needs you (data.ts rowOf).
    tasksWaiting: {
      ...withFirst({ turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 3, tasksBusy: 2 }),
      bots: { data: rows.map((r) => (r === first ? { ...r, status: 'waiting' as const, ownStatus: 'idle' as const, tasksBusy: 2, tasksWaiting: 1 } : r)) },
      delegates: { data: { ...delegateMap, [first.key]: liveTasks } },
    },
    // Three requests at once: the Bot's own approval, one of a task whose conversation is live, and a question of a task whose
    // conversation this agent cannot read (its card says so, with the way to the task).
    // The thread's rows about requests: the one whose card stands at the end is not said twice.
    requestRows: { ...withFirst({ gate: confirmGate, attention: [] }), delegates: { data: { ...delegateMap, [first.key]: [] } }, log: { data: { ...logs, [first.key]: { rows: requestRows, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } } },
    asksThree: {
      ...withFirst({ gate: confirmGate, attention: [], tasksOpen: 3, tasksBusy: 2 }),
      bots: { data: rows.map((r) => (r === first ? { ...r, status: 'waiting' as const, tasksBusy: 2, tasksWaiting: 2 } : r)) },
      delegates: { data: { ...delegateMap, [first.key]: liveTasks.map((d) => (d.sessionId === 's-old' ? { ...d, sessionId: 's-gone', state: 'waiting' as const, idle: false, asks: [{ id: 'gate-old-1', kind: 'question' as const, summary: 'Keep the last 7 or the last 30 backups?' }] } : d)) } },
    },
    // A task of the first Bot waits, and groups ask its chat app to be let in.
    tasksAndGroupsWaiting: {
      ...withFirst({ gate: null, attention: [{ row: 'channels', key: 'chatwait' }], turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 1, tasksBusy: 1 }),
      bots: { data: rows.map((r) => (r === first ? { ...r, status: 'waiting' as const, ownStatus: 'idle' as const, tasksBusy: 1, tasksWaiting: 1, chatsWaiting: 2 } : r)) },
    },
    // No Bot needs the person as far as the agent says, but one has two tasks at work and its agent does not say whether they
    // wait (an older one): the summary must not say "Nothing waiting".
    tasksUntold: {
      ...withFirst({ turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 3, tasksBusy: 2 }),
      bots: { data: rows.filter((r) => r.status !== 'paused').map((r) => ({ ...r, chatsWaiting: 0, ...(r === first ? { status: 'idle' as const, tasksBusy: 2 } : {}) })) },
    },
    // Bots whose agent does not say when they were last active (an older one): nothing is said of it, never "first message".
    activityUnknown: { ...base, bots: { data: rows.map((r) => ({ ...r, lastActivityAt: undefined })) } },
    // The same Bot once that work is done: its one open task is idle (its report in), so no background line and the header
    // says Idle again.
    tasksDone: { ...withFirst({ turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 1, tasksBusy: 0 }), delegates: { data: { ...delegateMap, [first.key]: liveTasks.slice(2) } } },
    // The open list holds only open tasks (it may be cut); the count and the pages of finished ones come from their own reads.
    manyFinished: { ...base, ...quiet, delegates: { data: { ...delegateMap, [first.key]: openTasks } }, delegatesFinished: { data: { [first.key]: { rows: manyClosed.slice(15, 25), total: 25 } } }, delegatesClosedCount: { data: { [first.key]: 25 } } },
    // A count the page cannot read (the open tasks stay as in the base state): the button still offers the finished tasks, without a number.
    finishedCountLost: { ...base, ...quiet, delegatesClosedCount: { error: 'server' as const } },
    channelSetupSlack: { ...base, channelSetup: { data: { [first.key]: slackSetup } } },
    channelSetupUnavailable: { ...base, channelSetup: { data: { [first.key]: { ...telegramSetup, available: false } } } },
    // The agent-side hold refused the press before sending it (another change of the app is still being read back).
    channelChangeNotSent: { ...base, channelChange: { outcome: 'not_sent' as const, code: 'READ_BACK_FIRST' } },
    channelChangePending: { ...base, channelChange: { outcome: 'pending' as const } },
    // Two Bots with chat apps read: a draft opened on one must not follow the person to the other.
    channelsBoth: { ...base, channels: { data: { [first.key]: { channels: channelList }, [second.key]: { channels: channelList } } }, channelSettings: { data: { [first.key]: channelSettings, [second.key]: channelSettings } } },
    // A chat app that has people but no owner, with direct messages on the pairing policy: the agent does not flag it
    // needs_owner, yet its first owner can only pair with an owner code (redeemed under the owner and pairing policies).
    channelOwnerless: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, principals: c.principals.map((p) => ({ ...p, owner: false })), view: settingsView({ dm_policy: 'pairing' }) } : c)) } } } },
    // The same, with direct messages open to anyone: the agent never redeems an owner code under that policy.
    channelOwnerlessOpen: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, principals: c.principals.map((p) => ({ ...p, owner: false })), view: settingsView({ dm_policy: 'open' }) } : c)) } } } },
    // Direct messages take invite codes only under the pairing policy: this app has it (the base app is owner-only).
    channelPairing: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'], dm_policy: 'pairing' }, 'cht-support') } : c)) } } } },
    // Telegram refuses to connect while the bot has a webhook set: the agent's conflict state.
    channelWebhook: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, state: 'stopped' as const, reason: 'webhook_set' } : c)) } } } },
    // This computer is a copy: the agent pauses the app here (it belongs to the computer this one was copied from) and still calls it enabled.
    channelCopied: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, state: 'paused' as const, reason: 'other_computer' } : c)) } } } },
    newBotFailed: { ...base, createBot: { outcome: 'failed' as const, code: 'bot_exists' } },
    // A group sent /bind and waits for the owner's approval: the Telegram app also has privacy mode on (its note).
    channelGroupAsks: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, chats: 3, chatRows: [...c.chatRows, { id: 'cht-test', platformChat: '-100777', kind: 'group' as const, title: 'testgroup', state: 'requested', view: chatView() }] } : c)) } } } },
    // The group steps follow the app's group access (open: a requested group is already read; off; allowlist).
    channelGroupOpen: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, chats: 3, view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'], group_mode: 'open' }, 'cht-support'), chatRows: [...c.chatRows, { id: 'cht-test', platformChat: '-100777', kind: 'group' as const, title: 'testgroup', state: 'requested', view: chatView() }] } : c)) } } } },
    channelGroupsOff: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-sl' ? { ...c, view: settingsView({ command_prefix: '!', group_mode: 'off' }) } : c)) } } } },
    // A group access value this page does not know (a newer agent): the steps make no claim.
    channelGroupModeUnknown: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, chats: 3, view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'], group_mode: 'members_vote' }, 'cht-support'), chatRows: [...c.chatRows, { id: 'cht-test', platformChat: '-100777', kind: 'group' as const, title: 'testgroup', state: 'requested', view: chatView() }] } : c)) } } } },
    channelGroupAllowlist: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-sl' ? { ...c, view: settingsView({ command_prefix: '!', group_mode: 'allowlist' }) } : c)) } } } },
    // The agent sent no privacy note: privacy may be off, or never checked (the step stays unknown).
    channelPrivacyUnknown: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, notes: [] } : c)) } } } },
    // Mentions only off while Telegram privacy is on: Telegram still passes only commands and replies.
    channelMentionAllPrivacy: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'], mention_only: false }, 'cht-support') } : c)) } } } },
    // The home chat (agent home rule): Ana is the only person and her direct message the only chat, nobody chose a home, so the
    // agent names it as the automatic home (home source owner_dm, note home_chat_default).
    channelHomeAuto: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, homeChat: null, people: 1, chats: 1, principals: c.principals.slice(0, 1), chatRows: c.chatRows.filter((x) => x.id === 'cht-ana'), view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'] }), notes: [{ code: 'home_chat_default', field: 'home_chat' }], home: { chatId: 'cht-ana', platformChat: '5151001', kind: 'dm' as const, source: 'owner_dm' as const } } : c)) } } } },
    // Nobody chose a home and the app has three people and a group: updates are not sent (note home_chat_missing), and one was
    // dropped (last_error no_home_chat). Two chats may be the home: the hint opens Settings.
    channelHomeMissing: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, homeChat: null, view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'] }), notes: [{ code: 'home_chat_missing', field: 'home_chat' }], lastError: { code: 'no_home_chat', at: ago(4) } } : c)) } } } },
    // The same with one chat that may be the home (Ana's direct message; Ben pairs later): the hint makes it the home.
    channelHomeMissingOne: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, homeChat: null, people: 2, chats: 1, principals: c.principals.slice(0, 2), chatRows: c.chatRows.filter((x) => x.id === 'cht-ana'), view: settingsView({ gate_deciders: 'named', push_events: ['report', 'gate'] }), notes: [{ code: 'home_chat_missing', field: 'home_chat' }] } : c)) } } } },
    // A result was not sent (last_error result_not_sent). The home chat is there.
    channelResultLost: { ...base, channels: { data: { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, lastError: { code: 'result_not_sent', at: ago(4) } } : c)) } } } },
    // The Bot's log with the chat app's rows as the agent writes them (kind channel, "[channel] " tag), read the way the page
    // reads them (channelLog): an audit row stays a note as written; the no-home and the home-gone drops are failure rows, in
    // the page's words; an update stopped by a setting after it was queued is a calm failure row.
    logChannel: { ...base, ...quiet, log: { data: { ...logs, [first.key]: { rows: [...(logs[first.key] as LogPage).rows, ...channelRows], live: 'up_to_date' as const, hasOlder: true, archiveRows: 340 } } } },
    boardGates,
    // The ready-made Bots. The data is the page's usual one; the state's name says what is shown (none, as on live) or
    // how Add ends (ready/samplePlay.ts PLAYS). In every other state Add ends ready.
    readyNothing: base,
    readyProposed: { ...base, models: { data: proposedModels }, rules: providerRulesFor(proposedModels) },
    // Backup Keeper with nothing to copy from: the one other computer is off, or serves another realm. Its Bots are not listed.
    readyAlone: { ...base, bots: { data: rows.filter((r) => r.computerId !== 'c-cinder') }, computers: { data: computers.filter((c) => c.name !== 'cinder') } },
    readyOtherRealm: { ...base, bots: { data: rows.filter((r) => r.computerId !== 'c-cinder') }, computers: { data: computers.filter((c) => c.name !== 'boreal').map((c): Computer => (c.name === 'cinder' ? { ...c, listState: 'other_realm', hasMore: false } : c)) } },
    readyWorking: base,
    readyUnsure: base,
    readyRefused: base,
    readyFolder: base,
    readyAgentOld: base,
    readyNoBot: base,
    readyHalf: base,
    readyUnchecked: base,
    readyNotSent: base,
    readyMaybeSent: base,
    readyMaybeStill: base,
    readyResting: base,
    readyNoProgram: base,
    readySignedOut: {
      ...base,
      computers: { data: computers.map((c): Computer => (c.name === 'atlas' ? { ...c, listState: 'failed', suspended: 0, hasMore: false, ...problems.SignedOut } : c)) },
      bots: { data: rows.filter((r) => r.computerId !== 'c-atlas') },
    },
  },
});
