import { buyerFixtures } from '@core';
// Fake-API states of the bots page for hub:dev, hub:shots, tests and specs.
// The list states (many, empty, none running, partial, error, pending) and the Bot states
// (waiting for approval or an answer, gate recovery, working, paused, link and key states,
// chat app states) all build on one base dataset; each state changes only what it names.
import { fixtureAgentDoing, fixtureWorld, answers, botsListRoute, hostEnv, manyComputers, lifecycleFixtures, providers, queryClient, reply, versionRoute, worldColours, plan, type FixtureRequest, type FixtureRule, agent } from '@core';
import { botMessageByKey } from '@ask/io';
import { defineFixtures, fixtureStore, type StateOpen } from '@app/fixtures';
import { folderRoute, putRoute, rootRoute } from '../files/fixtures.links';
import { ROUTES, logOf, delegateOf, withNames } from './data';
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
import { PEER_ROUTES } from './peers.data';
import { listedOf, type BotFiles, type ListedFiles } from './made.logic';
import { MADE_TASKS, MANY_TASKS, lostRows, manyRows, sampleBytes, sampleFull, sampleMany, sampleNone, sharedFolders, sharedRows, type SampleRow } from './made/fixtures';
import { linkCheckOf } from './linkCheck';
import { botKey, statusOf } from './logic';
import { specLabel } from './models.logic';
import { lineCut } from './gateWhole';
import { countryFlag, loadCatalogue7k } from '@kit';
import { samplePlay } from './ready/samplePlay';
import { installReadySample, installSampleDecides, installSampleFirst, installSampleHears, installSampleLetsIn, installSampleMakes, installSampleSaves, installSampleStops, tellSampleTail, type SampleOrder } from './ready/sampleSeam';
import { piecesOf, sampleAnswer, sampleAsk } from './sampleTalk';
import { wholeWorld } from '../ai/fixtures.links';
import { crewCounts, SAMPLE_CREWS, type SampleAgent } from '../ai/parts/sampleAgents';
import { madeOnWire, sampleMade, type SampleMade } from '../ai/parts/sampleMade';
import { sampleAnswered, sampleStopped, sampleWrittenTo } from '../ai/parts/sampleStops';
import { sampleTaskStops } from './parts/sampleTaskStops';
import { appSamples, discordSetup, slackManifestSetup } from './parts/apps/samples';
import { exportRules } from './export/fixtures';
import { saidRules } from './start/samples';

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

// As the account's own list: Global is no row of it, the page adds it.
const realms: RealmInfo[] = [
  { id: R_MAIN, name: 'Acme client', isGlobal: false },
  { id: R_LAB, name: 'Personal', isGlobal: false },
];

const models: ModelRow[] = [
  { spec: 'hoody-ai/hoody-free', label: 'Hoody Free', provider: 'hoody-ai', providerLabel: 'Hoody AI', source: 'provider', ready: 'ready', computerDefault: true },
  { spec: 'hoody-ai/hoody-fast', label: 'Hoody Fast', provider: 'hoody-ai', providerLabel: 'Hoody AI', source: 'provider', ready: 'ready', computerDefault: false },
  { spec: 'openai/gpt-5', label: 'GPT-5', provider: 'openai', providerLabel: 'OpenAI', source: 'provider', ready: 'needs_key', computerDefault: false, reasoning: true, efforts: ['low', 'medium', 'high'] },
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
/** Only Chief's own session: every other one is another page's to answer (the AI page's chats), or core's 404. */
const ofChief = (req: FixtureRequest) => req.path.endsWith(`/${CHIEF_SESSION}`);
/** GET /sessions/{id} of Chief's session: the approval it waits on, with the whole call. */
const sessionRule = (id: string, command: string): FixtureRule => reply(agent.agentRoutes.session, answers.ok({
  session: { id: CHIEF_SESSION },
  attached: true,
  pending_gate: { id, generation: 2, type: 'confirm', tool_name: 'bash', gate_cause: 'policy', risk: 'write', human_only: false, params: { command }, lease_required: false },
}), { when: ofChief });
const providerRules: FixtureRule[] = [...exportRules((id) => Object.entries(logs).find(([k]) => k.endsWith(id))?.[1].rows, R_MAIN), ...saidRules,...providerRulesFor(models), reply(agent.agentRoutes.acp, answers.ok({ status: 'ok', report: { agents: signedInAgents } })), sessionRule('gate-1', RUN_BUILD)];

/** A computer whose agent lists Claude Code and an Anthropic that needs a key: the chooser's Anthropic setup offers the
 *  Claude plan beside the API key (the agent names each provider's methods, as a current agent does). */
const planModels: ModelRow[] = [
  ...models,
  { spec: 'anthropic/claude-sonnet', label: 'Claude Sonnet', provider: 'anthropic', providerLabel: 'Anthropic', source: 'provider', ready: 'needs_key', computerDefault: false },
];
// As a real computer answers: it names every model, also where nobody ever signed in and the program is not there yet.
const claudeNames = {
  aliases: ['fable', 'haiku', 'opus', 'sonnet'],
  models: [['fable-5', 'Fable 5'], ['fable-5-1', 'Fable 5.1'], ['fable-5-2', 'Fable 5.2'], ['haiku-4-5', 'Haiku 4.5'], ['haiku-5-5', 'Haiku 5.5'], ['opus-5-6', 'Opus 5.6'], ['sonnet-5-6', 'Sonnet 5.6']].map(([id, label]) => ({ id: `claude-${id}`, label: `Claude ${label}` })),
  efforts: agent.EFFORTS,
};
const claudeReport = (row: { installed: boolean; install_state: string; logged_in: string; enabled: boolean; startable: boolean }, more: readonly object[] = []) => reply(agent.agentRoutes.acp, answers.ok({
  status: 'ok',
  report: { agents: [{ name: 'claude', ...row, login_verified: row.logged_in === 'logged_in', setup_user: 'ada', install_hint: plan.COMMANDS.install, login_hint: plan.COMMANDS.login }, ...more] },
  claude_code: claudeNames,
}));
/** The whole Hub's computer: signed in to Claude and to Google, and it names the models of both, so a Bot can be made on either. */
const bothPlans = reply(agent.agentRoutes.acp, answers.ok({
  status: 'ok', report: { agents: signedInAgents }, claude_code: claudeNames,
  antigravity: { models: [{ id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }], efforts: ['low', 'high'], tier: null, quota: null, importable: false },
}));
const notInstalled = { installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false };
/** Neither Claude's program nor Google's is on the computer yet; its agent knows both plans. */
const claudePlanRules: FixtureRule[] = [
  ...providerRulesFor(planModels),
  claudeReport(notInstalled, [{ name: 'antigravity', ...notInstalled, setup_user: 'ada', install_hint: plan.AGY_INSTALL, login_hint: '' }]),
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
 * The model picker's benchmark: the real chat catalogue, 206 providers and 7,042 models, of which only Hoody Free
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
  { id: 'support', name: 'Support', computer: 'c-atlas', realm: R_MAIN, role: 'Answers questions about my-app and drafts replies', status: 'working', link: 'off', idle: 0, apps: ['discord'] },
  { id: 'digest', name: 'Digest', computer: 'c-atlas', realm: R_MAIN, role: 'Writes the daily summary of what changed', status: 'queued', link: 'none', idle: 12, queued: 2 },
  { id: 'scout', name: 'Scout', computer: 'c-cinder', realm: R_MAIN, role: 'Watches deploys and reports failures', status: 'idle', link: 'active', model: 'openai/gpt-5', idle: 55, apps: ['telegram'] },
  { id: 'ledger', name: 'Ledger', computer: 'c-cinder', realm: R_LAB, role: 'Keeps the monthly numbers tidy', status: 'paused', link: 'none', idle: 180 },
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

/** Reports nobody has looked at, by the Bot's id (`unseenReports`). */
const reportsOf: Readonly<Record<string, BotRow['report']>> = {
  chief: { seq: 112, at: Date.now() - 40 * 60_000, title: 'Morning summary', firstLine: 'Three deploys went out and one invoice is still open.', failed: false },
  support: { seq: 4, at: Date.now() - 3 * 3_600_000, title: 'Unanswered questions', firstLine: 'Two questions are still waiting for an answer.', failed: false },
  scout: { seq: 4, at: Date.now() - 5 * 3_600_000, title: 'Nightly deploy check', firstLine: 'The app did not answer, so the check could not run.', failed: true },
  notes: { seq: 4, at: Date.now() - 9 * 3_600_000, title: 'Notes of the week', firstLine: 'Five meetings were filed.', failed: false },
};
/** What a Bot has written and nobody has seen (`unseen_messages`, same state). */
const wroteOf: Readonly<Record<string, NonNullable<BotRow['wrote']>>> = {
  digest: { seq: 504, at: Date.now() - 12 * 60_000, title: '', firstLine: 'The release notes are ready. Two links still need a look.', failed: false, message: true },
};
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
    guardrails: ['Never delete data without asking.', 'Stay inside the my-app repository.'],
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
    // What an agent of today says of every Bot: it takes files, within these limits.
    files: filePolicyOf({
      accept_owner: true, any_type_owner: false, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json', 'pdf'], supported_kinds: ['image', 'text', 'markdown', 'csv', 'json', 'pdf'],
      max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
    }),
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

/** A link's id as the API writes one (bu_ and 24 hex digits), made from its Bot's. The Logs fixtures log calls under the same. */
const linkId = (id: string) => `bu_${Array.from(id, (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').padEnd(24, '0').slice(0, 24)}`;

function linkFields(r: BotRow, over: Partial<BotLink>): Omit<BotLink, 'open'> {
  const label = `${r.id}-my-app-bot`;
  return {
    id: linkId(r.id),
    label,
    url: `https://${label}.hoody.bot`,
    status: r.link === 'none' ? 'active' : r.link,
    statusReason: null,
    ownerEnabled: r.link !== 'disabled',
    visitors: r.linkPrivate !== true,
    cors: true,
    limits: { key_rpm: 60, bot_rpm: 120, key_concurrency: 4, bot_concurrency: 8 },
    keys: [
      keyOf('k1a2b3c4d5e6', 'my-app chat', { access: 'chat', accessChosen: true, files: false, allowlist: ['203.0.113.0/24'], notes: 'Chat on the my-app page', holderNote: 'Questions about this key: ask Ada.' }),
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
    ['user', 'Can you check why the last deploy of my-app failed?', null],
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
    const sender = kind !== 'user' ? null : i === 0 ? { via: 'telegram', who: 'Sam' } : i === 4 ? { via: 'openai', who: 'key:my-app chat' } : null;
    return { seq: 100 + i, kind, text, at: ago((count - i) * 7), raw, delegateTitle: kind === 'note' || kind === 'gone' ? 'Read deploy log' : null, sessionId: kind === 'note' || kind === 'report' || kind === 'gone' ? 'sess-a1' : null, sender };
  });
}

// A Chief-like thread in markdown: paragraphs, lists, inline and fenced code, a secret, HTML-looking text and an
// Arabic message. The page draws it as prose, never as HTML.
const markdownRows: LogRow[] = ([
  ['user', 'Can you sum up yesterday\'s deploys?\nAlso: which ones failed?', { via: 'telegram', who: 'Sam' }],
  ['bot', 'Here is yesterday:\n\n1. **blog** deployed at 09:12, fine.\n2. **my-app** failed: the build ran out of memory.\n\nWhat I did:\n- opened a task to read the log\n- raised the limit to `2 GB`\n\nThe new limit in `deploy.yml`:\n\n```yaml\nbuild:\n  memory: 2g\n```\n\nShall I restart my-app now?', null],
  ['user', 'Yes. The CDN key is sk-live_abcdefghijklmnop1234 if you need it.\nWhy does the banner show <b>Beta</b> instead of bold?', null],
  ['bot', 'Restarted, and I did not keep the key.\n\nThe banner template escapes HTML, so `<b>` shows as text and a <script>alert(1)</script> would too. Write **Beta** in the banner text instead.', null],
  ['user', 'هل يمكنك إعادة تشغيل المدونة غدًا أيضًا؟', null],
] as Array<[LogRow['kind'], string, LogRow['sender']]>).map(([kind, text, sender], i) => ({ seq: 300 + i, kind, text, at: ago((5 - i) * 3), raw: null, delegateTitle: null, sender }));

// Requests of the Bot's tasks in the thread, by the agent's own fields: one auto-approved, one a person denied (its first row says
// nothing of the end, its last does), a question without an answer in time, and two open: gate-1 has its card at the end (the state's gate).
const requestRow = (seq: number, title: string, text: string, gate: LogRow['gate'] & object): LogRow =>
  ({ seq, kind: 'note', text, at: ago((410 - seq) * 2), raw: null, delegateTitle: title, sessionId: 'sess-a1', sender: null, gate });
const requestRows: LogRow[] = [
  requestRow(401, 'Tidy the build folder', '[gate] gate-a on sess-a1 "bash: npm run build" answered outside the Bot: auto-approved (allow everything is on)', { id: 'gate-a', ask: 'ok', text: 'bash: npm run build', end: 'auto_approved', more: false }),
  requestRow(402, 'Tidy the build folder', '[gate] "Tidy the build folder" asks approval gate-b: bash: rm -rf /home/user/old-build (decide: approve, allow_session, deny)', { id: 'gate-b', ask: 'ok', text: 'bash: rm -rf /home/user/old-build', end: 'denied', more: false }),
  requestRow(403, 'Tidy the build folder', '[gate] gate-b on sess-a1 "bash: rm -rf /home/user/old-build" answered outside the Bot: denied', { id: 'gate-b', ask: 'ok', text: 'bash: rm -rf /home/user/old-build', end: 'denied', more: false }),
  requestRow(404, 'Weekly backup', '[gate] "Weekly backup" asks question gate-c: Keep the last 7 or the last 30 backups? (choices: 7, 30)', { id: 'gate-c', ask: 'question', text: 'Keep the last 7 or the last 30 backups?', end: 'timed_out', more: true }),
  requestRow(405, 'Server costs', '[gate] "Server costs" asks approval gate-d: edit_file: /home/user/server-costs.csv (decide: approve, allow_session, deny)', { id: 'gate-d', ask: 'ok', text: 'edit_file: /home/user/server-costs.csv', end: 'open', more: false }),
  requestRow(406, 'Tidy the build folder', '[gate] "Tidy the build folder" asks approval gate-1: npm run build (decide: approve, allow_session, deny)', { id: 'gate-1', ask: 'ok', text: 'bash: npm run build', end: 'open', more: false }),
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
  ['report', '[report] 3f2a9c14-7b0e-4d58-9a61-c27e5b8f4d10 "Check the deploy token" (self, default) completed: Both checks succeeded. The token works and may write to the my-app repository.\n\n**Request 1: `GET https://api.example.com/user`**\n- HTTP status: **200**\n- Signed in as: `acme-deploy`\n- Scopes: `repo`, `read:org`\n\n**Request 2: `GET https://api.example.com/repos/ada/my-app`**\n- HTTP status: **200**\n- Permissions: `push` is **true**, `admin` is **false**\n\n```json\n{\n  "login": "acme-deploy",\n  "permissions": { "admin": false, "push": true, "pull": true }\n}\n```\n\n### What is left\n\n| Check | Result |\n|---|---|\n| Token is valid | yes |\n| Token expires | in 12 days |\n\nRenew the token before it expires. Nothing was changed on the computer.', 'sess-a1', 'Check the deploy token'],
  ['report', '[report] 91c7d5e2-08af-4c3b-b6d4-5e1f7a20c983 "Read the app\'s mail queue" (self, default) failed: The mail service did not answer on `atlas` after **3** tries.', '91c7d5e2-08af-4c3b-b6d4-5e1f7a20c983', 'Read the app\'s mail queue'],
  ['gone', '[gone] d4b81f60-2c97-4e35-8f0a-6a93e7c1b254 "Watch the nightly backup" closed: could not be re-attached (unavailable)', 'd4b81f60-2c97-4e35-8f0a-6a93e7c1b254', 'Watch the nightly backup'],
  ['report', '[report] sess-a2 "Read the last deploy log" (self, default) completed: The build step ran out of memory at 09:12, so the deploy stopped before anything was copied.\n\n1. `npm run build` used 2.1 GB, and the limit is 2 GB.\n2. The step was tried **twice** and stopped at the same place.\n3. The app still runs the version from yesterday.\n\nThe last lines of the log before it stopped were about the picture sizes of the help pages, which […]', 'sess-a2', 'Read the last deploy log'],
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
  ['bot', 'Six services run on atlas:\n\n| Service | Description | Status | Memory | Restarts | Uptime |\n|---|---|---|---|---|---|\n| nginx | Reverse proxy for my-app | running | 212 MB | 0 | 14 days |\n| postgres | Main database | running | 1.4 GB | 1 | 14 days |\n| redis | Session cache | running | 96 MB | 0 | 6 days |\n| worker | Background jobs for builds | restarting | 380 MB | 12 | 3 minutes |\n| backup | Nightly backups to storage | stopped | 0 MB | 0 | none |\n| metrics | Collects server statistics | running | 74 MB | 2 | 9 days |\n\nThe worker keeps restarting. Want me to read its log?', 'sess-chief', null],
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
  { seq: 130, kind: 'bot', text: 'The blog answers on http://127.0.0.1:8110/ and my-app on http://127.0.0.1:3000/ now.', at: ago(MONTH + 50), raw: null, delegateTitle: null, sessionId: 'sess-chief', sender: null },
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
  { sessionId: 'sess-a2', title: 'Draft reply to a reader', state: 'waiting', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: 'Run a command that changes files in the my-app repository', startedAt: ago(30), now: { kind: 'gate', tool: '', since: stepAgo(5) }, asks: [{ id: 'gate-a2-1', kind: 'approval', summary: 'Run a command that changes files in the my-app repository' }] },
  { sessionId: 'sess-a3', title: 'Check dependencies', state: 'closed', computerId: 'c-cinder', model: 'hoody-ai/hoody-fast', waitingOn: null, startedAt: ago(600), lastReport: 'done: every dependency is current' },
];

// Tasks whose conversations the fixture agent holds (ask/fake.ts seeds s-wait waiting on an approval, s-today working and s-old
// answered on every fixture computer), so an open task shows its live conversation under hub:dev and in the shots.
const liveTasks: Delegate[] = [
  { sessionId: 's-wait', title: 'Deploy the staging site', state: 'waiting', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: 'bash: ./deploy.sh staging', startedAt: ago(40), now: { kind: 'gate', tool: '', since: stepAgo(3) }, asks: [{ id: 'gate-wait-1', kind: 'approval', summary: 'bash: ./deploy.sh staging' }], lastReport: 'done: the build is ready, the upload to staging comes next' },
  { sessionId: 's-today', title: 'Fix the failing sign-up tests', state: 'working', computerId: 'c-cinder', model: 'claude-sonnet-5-5', backend: 'acp', delegatedAgent: 'claude', waitingOn: null, startedAt: ago(20), now: delegateOf({ session_id: 's-today', title: '', state: 'open', opened_at: ago(20), open_gates: [], current_step: { kind: 'tool', tool: 'run_workflow', since: stepAgo(2), workflow: { name: 'fix-tests', step_id: 'mail', step_idx: 4, total_steps: 6 } } }).now ?? { kind: 'tool', tool: 'bash', since: stepAgo(2) }, asks: [], lastReport: 'done: three of the five tests pass again, the other two fail on the mail step' },
  { sessionId: 's-old', title: 'Plan the backup job', state: 'idle', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: ago(90), now: { kind: 'idle', tool: '', since: stepAgo(62) }, asks: [], lastReport: 'done: the backup job runs every night at 02:00' },
];

/** Twelve open tasks for the small window over the conversation's line, the first with a step just begun, one with a title of 170 letters. */
const longTasks: Delegate[] = [
  { sessionId: 's-long', title: 'Test website and hourly alerts', state: 'working', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: stepAgo(1), now: { kind: 'tool', tool: 'bash', since: stepAgo(0) }, asks: [] },
  { sessionId: 's-failed', title: 'Move the old build logs to the archive', state: 'idle', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: ago(50), asks: [], lastReport: 'failed: the archive disk is full, nothing was moved' },
  ...liveTasks,
  { sessionId: 's-end', title: 'Clean up the preview folders', state: 'stopping', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: ago(12), asks: [] },
  ...['Compare the two release branches line by line, write down every setting that differs, say for each one which side is right, and leave the list in the folder of the release', 'Read the crash reports of last night', 'Update the packages of the relay', 'Write the release notes', 'Check the links in the docs', 'Measure the start of the CLI'].map((title, i): Delegate => (
    { sessionId: `s-more${i}`, title, state: 'working', computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: stepAgo(30 + i), now: i % 2 ? { kind: 'model', tool: '', since: stepAgo(i + 1) } : { kind: 'tool', tool: 'read_file', since: stepAgo(i + 4) }, asks: [] })),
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
  delivery_expiry_hours: 24, typing: true, stream_answers: true, reply_style: 'thread', format: 'rich', parse_mode: 'html', part_chars: 4096, split_at: 'paragraph', max_parts: 8,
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
  { id: 'ch-sl', kind: 'slack', label: 'Team workspace', enabled: true, state: 'needs_owner', needsOwner: true, people: 0, chats: 0, homeChat: null, reason: '', identity: { name: 'Atlas', username: 'atlas', inviteUrl: '', team: 'my-app' }, principals: [], chatRows: [], view: settingsView({ command_prefix: '!' }), notes: [] },
  {
    id: 'ch-dc', kind: 'discord', label: 'Community server', enabled: false, state: 'paused', needsOwner: false, people: 1, chats: 1, homeChat: null, reason: '', identity: { name: 'Atlas', username: 'atlas-bot', inviteUrl: '' },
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
  curl: 'curl https://chief-my-app-bot.hoody.bot/v1/models -H "Authorization: Bearer $HOODY_BOT_KEY"',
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
// Digest sent files in its chat: a text, a report in Markdown, a table and a PDF. Each lies in the agent's store (fileContent), and a copy
// saved on the computer is there from then on.
const digest = rows.find((r) => r.id === 'digest')!;
const DIGEST_SESSION = 'sess-digest';
const DIGEST_FOLDER = '/home/ada/projects/digest';
const sentTexts: readonly (readonly [string, string, string, string, string])[] = [
  ['bf_4D1G3ST0F1K3S001', 'Bot-activity-2026-12-30.txt', 'text', 'text/plain', 'Bot activity, December 30, 2026\n\n09:12  Read the deploy log of my-app\n09:15  Raised the build memory to 2 GB\n09:31  Restarted my-app after your OK\n09:58  Wrote this summary\n'],
  ['bf_4D1G3ST0F1K3S002', 'summary.md', 'markdown', 'text/markdown', '# What changed today\n\nThe build of **my-app** runs again. It had run out of memory.\n\n| Program | Before | Now |\n| --- | --- | --- |\n| my-app | failed | runs |\n| blog | runs | runs |\n\n## Next\n\n- Watch the memory of the next build\n- Remove the old build folder\n'],
  ['bf_4D1G3ST0F1K3S003', 'build-times.csv', 'csv', 'text/csv', 'day,build,seconds\nMonday,my-app,212\nTuesday,my-app,498\nWednesday,my-app,187\n'],
  ['bf_4D1G3ST0F1K3S004', 'A-very-long-name-of-a-report-about-every-build-of-the-last-quarter-2026.pdf', 'pdf', 'application/pdf', '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n'],
];
const sentFile = (i: number) => { const [id, name, kind, media_type, text] = sentTexts[i]!; return { id, ref: `f${i + 1}`, name, kind, media_type, size: new TextEncoder().encode(text).length, state: 'released' }; };
const digestLog = logOf({ items: [
  { seq: 501, role: 'user', text: 'Send me what you did this morning as a file.', at: ago(14) },
  { seq: 502, role: 'bot', text: 'Bot activity, December 30, 2026, 09:58 UTC', at: ago(12), files: [sentFile(0)] },
  { seq: 503, role: 'user', text: 'And the summary with the build times, please.', at: ago(6) },
  { seq: 504, role: 'bot', text: 'Here they are.', at: ago(5), files: [sentFile(1), sentFile(2), sentFile(3)] },
] });
const digestSaved = new Map<string, Blob>();
const kitPath = (req: FixtureRequest): string => '/' + (req.path.split('?')[0] ?? '').split('/').slice(4).filter(Boolean).map(decodeURIComponent).join('/');
const digestRules: FixtureRule[] = [
  reply(ROUTES.fileContent, (req) => { const one = sentTexts.find(([id]) => req.path.includes(id)); return one ? answers.bytes(new TextEncoder().encode(one[4]), 'application/octet-stream') : answers.refused(404, 'file_not_found'); }, { when: (req) => sentTexts.some(([id]) => req.path.includes(id)) }),
  reply(agent.agentRoutes.session, answers.ok({ session: { id: DIGEST_SESSION, cwd: DIGEST_FOLDER, origin: { kind: 'bot', bot_uid: digest.uid, bot_id: digest.id, realm: digest.realm } }, attached: true, started: { backend: 'llm', bot_file_tools: true } }), { when: (req) => req.path.endsWith(`/${DIGEST_SESSION}`) }),
  reply(putRoute, (req) => {
    const path = kitPath(req);
    if (digestSaved.has(path)) return answers.refused(412, 'PRECONDITION_FAILED');
    digestSaved.set(path, req.body as Blob);
    return answers.ok({ success: true, path });
  }, { when: (req) => kitPath(req).startsWith(`${DIGEST_FOLDER}/`) }),
];
const logs: Record<string, LogPage> = {
  [first.key]: { rows: logRows(14), live: 'up_to_date', hasOlder: true, archiveRows: 340 },
  [second.key]: { rows: logRows(5), live: 'up_to_date', hasOlder: false, archiveRows: 0 },
  [digest.key]: digestLog,
};
views[digest.key] = viewOf(digest, { sessionId: DIGEST_SESSION });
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
  { seq: 400, kind: 'user', text: 'Can you check why the last deploy of my-app failed?', at: ago(40), raw: null, delegateTitle: null, sessionId: null, sender: null },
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
  // Scout's talk (scoutTalk) came by these chats.
  ...Object.fromEntries(rows.filter((r) => r.id === 'scout').map((r) => [r.key, { channels: channelList.slice(0, 1).map((c) => ({ ...c, label: 'Deploys', notes: [], identity: { name: 'Scout', username: 'scout_deploys_bot', inviteUrl: '' }, chatRows: [...c.chatRows.slice(1), { ...c.chatRows[0]!, title: 'Release team' }] })) }])),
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
  rules: [...digestRules, ...providerRules],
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
  // Every computer's agent can keep a limit a day.
  dayLimitCap: { data: true },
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
  // Not said whose project the computer is in: the form is offered.
  projectOwner: { data: '' },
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
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json', 'pdf'],
  supported_kinds: ['image', 'text', 'markdown', 'csv', 'json', 'pdf'],
  any_type_owner: false, max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7,
  max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const sampleCsv = 'month,errors\nMay,42\nJune,53\n';
const sampleChart = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAKAAAABaCAIAAACwpMoFAAABM0lEQVR4nO3boU0EQABE0WuGwrAUgKETWsSg0CAuqBUECNz8vOTbTWb36b28vL59u/uHp58c1x90+clhwLcf4HiA4wGOBzge4HiA4wGOBzge4HiA4wGOBzge4HiA4wGOBzge4HiA4wGOBzge4HiA4wG+dvf4/Iv9+3U+A3wN8CHAgGcCfAgw4JkAHwIMeCbAhwADngnwIcCAZwJ8CDDgmQAfAgx4JsCHvg18g695g5MAAwa8PAkwYMDLkwADBrw8CTBgwMuTAAMGvDwJMGDAy5MAAwa8PAkwYMDLkwADBrw8CTBgwMuTAAMGvDwJMGDAy5MAAwa8PAkwYMDLkwADBrw8CTDgLwB/ICmcH/7xAMcDHA9wPMDxAMcDHA9wPMDxAMcDHA9wPMDxAMcDHA9wPMDx3gEw5+DvjIGHrgAAAABJRU5ErkJggg=='), (ch) => ch.charCodeAt(0));
const exampleFiles = [
  { id: 'bf_7KQ2M9T4XW1HB3ZD', ref: 'f1', name: 'chart.png', kind: 'image', media_type: 'image/png', width: 160, height: 90, size: sampleChart.length, state: 'released' },
  { id: 'bf_7KQ2M9T4XW1HB3ZE', ref: 'f2', name: 'errors.csv', kind: 'csv', media_type: 'text/csv', size: sampleCsv.length, state: 'bound' },
  // The agent zeroes the size of an expired or deleted file (`size: 0`, never omitted).
  { id: 'bf_7KQ2M9T4XW1HB3ZF', ref: 'f3', name: 'notes.md', kind: 'markdown', media_type: 'text/markdown', size: 0, state: 'expired' },
];
const sampleItems = [
  { seq: 101, role: 'user', text: 'Here are the monthly errors.', at: ago(3), files: exampleFiles.slice(1) },
  { seq: 102, role: 'bot', text: '', at: ago(1), files: exampleFiles.slice(0, 1) },
];
const sampleLog = logOf({ items: sampleItems });

/** The folders "+" browses (From a computer…), the same on every sample computer, in the files program's
 *  listing shape. The Bot works in the app's folder; the database is too large to add to a message. */
const BOT_FOLDER = '/home/ada/projects/my-app';
const folders: Record<string, { dirs: string[]; files: [string, number][] }> = {
  '/home': { dirs: ['ada'], files: [] },
  '/home/ada': { dirs: ['projects'], files: [['todo.txt', 212]] },
  '/home/ada/projects': { dirs: ['my-app'], files: [] },
  [BOT_FOLDER]: { dirs: ['reports', 'src'], files: [['README.md', 2_310], ['users.sqlite', 48_200_000], ['errors.csv', sampleCsv.length]] },
  [`${BOT_FOLDER}/reports`]: { dirs: [], files: [['october.md', 5_120]] },
  [`${BOT_FOLDER}/src`]: { dirs: [], files: [['signup.ts', 4_100]] },
};
const folderTime = Math.floor(Date.parse('2026-11-10T09:00:00Z') / 1000);
const folderRules = [
  reply(rootRoute, answers.ok({ breadcrumb: '', paths: [{ path_type: 'Dir', name: 'home', mtime: folderTime * 1000, size: 0 }], allow_upload: false, allow_delete: false })),
  reply(folderRoute, (req: FixtureRequest) => {
    const path = '/' + (req.path.split('?')[0] ?? '').split('/').slice(4).filter(Boolean).map(decodeURIComponent).join('/');
    if (path === `${BOT_FOLDER}/errors.csv`) return answers.bytes(new TextEncoder().encode(sampleCsv), 'text/csv');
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

/** The files of a message as the agent names them in its answer, from `start` on: the page takes no answer that leaves one out. */
async function filesTaken(attachments: readonly InlineFile[], start: number) {
  return Promise.all(attachments.map(async ({ name, media_type, data }, i) => {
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
}

/** A message with files, in every sample that has no answer of its own for it (filesState has). Words alone go another way (`say`). */
const attached = (req: FixtureRequest): InlineFile[] => { const a = objectOf(req.body)?.attachments; return Array.isArray(a) ? a as InlineFile[] : []; };
let nextTaken = 900;
const takesFilesRule = reply(ROUTES.sendMessage, async (req) => {
  const start = nextTaken;
  nextTaken += attached(req).length;
  const files = await filesTaken(attached(req), start);
  return { status: 202, body: { message_id: `msg-${start}`, state: 'posted', turn_id: `turn-${start}`, files: files.map(({ sha256: _sha256, ...file }) => file) } };
}, { when: (req) => attached(req).length > 0 });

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
      const files = await filesTaken(attachments, start);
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
    reply(agent.agentRoutes.session, answers.ok({
      session: { id: CHIEF_SESSION, cwd: BOT_FOLDER, origin: { kind: 'bot', bot_uid: first.uid, bot_id: first.id, realm: first.realm } },
      attached: true,
      started: lead === 'on' ? { backend: 'llm', bot_file_tools: true } : { backend: 'llm' },
    }), { when: ofChief }),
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

// A Bot of a Feed that asks for a photo or a file: the same names as the states of the Feed's page, whose card holds the box for them
// (parts/AnswerBox.tsx). `accept` false: files are switched off for this Bot. `failsFirst`: the first one does not arrive.
const besideFiles = ({ accept = true, failsFirst = false } = {}) => {
  const of = besideWith(BESIDE_FEEDS);
  let n = 0;
  return {
    ...of,
    view: { data: Object.fromEntries(besideRows.map((r) => [r.key, viewOf(r, { turnRunning: false, turnId: null, sessionModel: null, files: filePolicyOf({ ...fileSettings, accept_owner: accept }) })])) },
    rules: [
      reply(versionRoute, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [providers.CAPS.device, 'feeds', 'feed_effort', 'bot_files'].map((name) => ({ name, supported: true, available: true })) })),
      reply(ROUTES.fileUpload, (req) => {
        n++;
        if (failsFirst && n === 1) return answers.refused(503, 'service_unavailable');
        const name = typeof req.query.name === 'string' ? req.query.name : 'photo.jpg';
        return answers.ok({ file: { id: `bf_7KQ2M9T4XW1HB4${String(n).padStart(2, '0')}`, ref: `f${n}`, name, kind: 'image', media_type: 'image/jpeg', size: 1200, state: 'staged' } });
      }),
      ...providerRules,
    ],
  };
};

// The Files tab (made/fixtures.ts): Chief, idle. The `shared` states are what an agent answers today, read by the live parser; the
// `made` ones bring lists ready made, with what no agent says yet: a file's place, a site's port, what was not shared.
const madeTasks: Delegate[] = [...MADE_TASKS, ...MANY_TASKS].map((x) => ({ sessionId: x.id, title: x.title, state: 'closed', computerId: x.computerId, model: 'hoody-ai/hoody-free', waitingOn: null, startedAt: x.startedAt, lastReport: x.lastReport }));
const madeLog: LogRow[] = ([
  ['user', 'Please make a start page for my-app, with a banner. And compare the prices with last year.', null, null, 100],
  ['bot', 'I started two tasks on atlas: one builds the page, one compares the prices.', 'sess-chief', null, 97],
  ['report', '[report] sess-b2 "Compare the plan prices" (self, default) completed: 48 prices compared, 3 changed. The table has both years side by side, and the report says why.', 'sess-b2', 'Compare the plan prices', 60],
  ['report', '[report] sess-b1 "Build the start page" (self, default) completed: The page is ready. It has the banner on top and the three plans under it.', 'sess-b1', 'Build the start page', 48],
  ['bot', 'Both are done. The start page is up, and three prices changed since last year.', 'sess-chief', null, 46],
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
/** Chief's thread as given, with no open task beside it. */
const chatEndsOn = (chat: LogRow[]) => ({
  log: { data: { ...logs, [first.key]: { rows: chat, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } },
  delegates: { data: { ...delegateMap, [first.key]: [] } },
});
const onClaude = withFirst({ lead: { backend: 'acp', delegatedModel: 'opus', sessionBackend: 'acp' }, sessionId: 'sess-chief', sessionModel: 'opus', turnRunning: false, turnId: null, gate: null, attention: [] });
const inMinutes = (n: number): string => new Date(Date.now() + n * 60_000).toISOString();
const failedChat: LogRow[] = [
  { seq: 500, kind: 'user', text: 'Did last night\'s backup of the my-app database work?', at: stepAgo(34), raw: null, delegateTitle: null, sessionId: null, sender: null },
  { seq: 501, kind: 'bot', text: 'Yes. It is 412 MB and I read it back once: all 38 tables are there.', at: stepAgo(33), raw: null, delegateTitle: null, sessionId: 'sess-chief', sender: null },
  { seq: 502, kind: 'user', text: 'Move the backups to the storage on birch, and keep the last 14.', at: stepAgo(6), raw: null, delegateTitle: null, sessionId: null, sender: null },
];
const failedRow = (code: string, cause: string): LogRow => ({
  seq: 503, kind: 'error', at: stepAgo(4), raw: null, delegateTitle: null, sessionId: 'sess-chief', sender: null, errorCode: code,
  text: `[error] The Bot's turn stopped on an error (${cause}), so what you asked was not carried out; anything it did earlier in this turn may have gone through: check before repeating it.`,
});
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

// The whole Hub together: the same Bots as `many`, on the shared world's atlas, and the menu's list of Bots answers with them. So the
// Bot that is open is the one the menu marks.
// cinder's Bots stand on atlas too: the shared world has no cinder, so the menu could not name them and would count fewer than the page.
// They live in the realm the sample Hub opens with, as the AI page's sample has them (wholeWorld): no press asks for a realm it does not list.
const WORLD_REALM = fixtureWorld.realms[0]!;
// The other pages' samples count from this moment, this page's from one fixed instant: its times move along, so the menu and the talk
// say the same of one message.
const SINCE = Date.now() - NOW;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/;
const onWorldAtlas = <T,>(v: T): T => {
  if (v === 'Acme client') return WORLD_REALM.name as T;
  // A step's own time counts from this moment already (stepAgo).
  if (typeof v === 'string' && TIME.test(v) && Date.parse(v) < NOW + SINCE / 2) return new Date(Date.parse(v) + SINCE).toISOString() as T;
  if (typeof v === 'string') return v.replaceAll('c-atlas', WORLD_ATLAS_ID).replaceAll('c-cinder', WORLD_ATLAS_ID).replaceAll(R_MAIN, WORLD_REALM.id).replaceAll(R_LAB, WORLD_REALM.id) as T;
  if (Array.isArray(v)) return v.map(onWorldAtlas) as T;
  if (v === null || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [onWorldAtlas(k), onWorldAtlas(x)])) as T;
};
const { rules: baseRules, ...baseReads } = base;
/** Only in the whole Hub's sample: a Bot made a minute ago, to which nobody wrote yet. */
const justMade = row({ id: 'patch', name: 'Patch', computer: 'c-atlas', realm: R_MAIN, role: 'Keeps the dependencies of my-app up to date', status: 'idle', link: 'none', idle: null });
const withMade = <T extends { bots: { data: BotRow[] }; view: { data: Record<string, BotView> } }>(of: T) => ({
  bots: { data: [...of.bots.data, justMade] },
  view: { data: { ...of.view.data, [justMade.key]: viewOf(justMade, { createdAt: ago(1) }) } },
});
const wholeWire = [...rows, justMade].filter((r) => !r.locked && !r.id.startsWith('helper-')).map((r) => ({
  id: r.id,
  uid: r.uid,
  realm: r.realm === 'global' ? r.realm : WORLD_REALM.id,
  name: r.name,
  turn_running: r.status === 'working',
  last_activity: onWorldAtlas(r.lastActivityAt),
  queued: r.status === 'queued' ? 1 : 0,
  // The very request the Bot itself names (confirmGate): another id would read as one decided elsewhere.
  pending_gate: r.status === 'waiting' ? { session_id: CHIEF_SESSION, gate_id: confirmGate.id, generation: confirmGate.generation, type: 'confirm', summary: RUN_BUILD } : null,
  // One of Chief's agents waits too (the chat s-wait of the AI pages' sample).
  waiting_delegates: r.status === 'waiting' ? 1 : 0,
  autonomy: r.status === 'paused' ? { used: 20, max: 20 } : { used: 2, max: 20 },
}));
// With all realms shown the Feed page shows the Feeds of Global. The Bots of the sample's Feed (feed/sample/team) are there by the same
// names, and each opens the page of the one it is named after. Marked as served elsewhere, so that no menu lists or counts them twice.
const FEED_TEAM = ['chief', 'support', 'ledger', 'notes'];
const globalWire = wholeWire.filter((r) => FEED_TEAM.includes(r.id)).map((r) => ({ ...r, uid: `${r.uid}-global`, realm: 'global', turn_running: false, queued: 0, pending_gate: null, waiting_delegates: 0, autonomy: { used: 2, max: 20 }, owned_elsewhere: true }));
const inGlobal = <T,>(of: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(of).flatMap(([key, v]) => {
  const [computer, realm, id] = key.split('~');
  return realm === WORLD_REALM.id && FEED_TEAM.includes(id ?? '') ? [[`${computer}~global~${id}`, v]] : [];
}));
// A message sent in the sample stands in the talk, and the Bot answers it a moment later. What Chief waited for ends with it, as the
// page says beside the box.
const heard = new Map<string, LogRow[]>();
/** The turn each Bot of the sample is at, from the message to its answer's row. */
const atWork = new Map<string, string>();
/** What a Bot of the sample waits for in its turn, and how it goes on. */
const askedIn = new Map<string, { gate: Gate; go: (yes: boolean) => void }>();
/** Chief's thread goes twice over the same story: the older questions in other words, so its outline names four, not two pairs. */
const OLDER: Readonly<Record<number, string>> = { 100: 'Why did the staging deploy stop last night?', 104: 'Raise it, and tell me before you restart anything.' };
/** The task of that story is over: it has a name of its own, since Chief's open tasks (liveTasks) are others. */
const STORY_TASK = (v: string): string => v.replaceAll('Read deploy log', 'Read the build log');
const scoutRow = rows.find((r) => r.id === 'scout');
/** A reply with the address of a program, twice (the second one has no mark of its own), and the agent's lines on who can open it. */
const PREVIEW_HOST = `${'f1'.repeat(12)}-c0a7150000000000000000a1-http-3000.sg1.cloud.example`;
const previewReply = (seq: number, answer: string): LogRow => {
  const line = `Checked by Hoody for this message:\n${answer}`;
  const { words, answers } = linkCheckOf(`The preview is up: https://${PREVIEW_HOST}/\n\nThe new page is at https://${PREVIEW_HOST}/pricing\n\n${line}`, line);
  return { seq, kind: 'bot', text: words, check: answers, at: ago(11), raw: null, delegateTitle: null, sessionId: null, sender: null };
};
const scoutTalk: LogRow[] = [
  { seq: 401, kind: 'user', text: 'Watch the deploys of my-app and tell me when one fails.', at: ago(130), raw: null, delegateTitle: null, sessionId: null, sender: null },
  { seq: 402, kind: 'bot', text: 'I look every 10 minutes and write to you here when a deploy fails.', at: ago(129), raw: null, delegateTitle: null, sessionId: null, sender: null },
  { seq: 403, kind: 'bot', text: 'The last two deploys went through. Nothing to do for you.', at: ago(55), raw: null, delegateTitle: null, sessionId: null, sender: null },
  // The same Bot from a phone: its owner in Telegram, and somebody of the team in a group it is in.
  { seq: 404, kind: 'user', text: 'Did the one at noon go through as well?', at: ago(41), raw: null, delegateTitle: null, sessionId: null, sender: { via: 'telegram', who: 'Ana' }, chat: { channel: 'ch-tg', chat: '5151001' }, messageId: 'msg-404' },
  { seq: 405, kind: 'bot', text: 'Yes, at 12:04. It took 48 seconds and all 38 checks passed.', at: ago(40), raw: null, delegateTitle: null, sessionId: null, sender: null, messageIds: ['msg-404'] },
  { seq: 406, kind: 'user', text: 'Which version is live now?', at: ago(19), raw: null, delegateTitle: null, sessionId: null, sender: { via: 'telegram', who: 'Ben' }, chat: { channel: 'ch-tg', chat: '-100123' }, messageId: 'msg-406' },
  { seq: 407, kind: 'bot', text: '**Version 2.14.0** is live since 12:04.\n\nThe one before it, 2.13.6, is kept for 7 days, so you can go back to it at any time.', at: ago(19), raw: null, delegateTitle: null, sessionId: null, sender: null, messageIds: ['msg-406'] },
  { seq: 408, kind: 'user', text: 'Can I see the preview of the pricing page?', at: ago(12), raw: null, delegateTitle: null, sessionId: null, sender: null },
  previewReply(409, `- https://${PREVIEW_HOST}/ : Anyone who has this link can open it. If the site has its own login, that still applies.`),
];
// A Bot nobody has written to has an empty log, not none: its page then shows how to start.
const unwritten: Record<string, LogPage> = Object.fromEntries(rows.map((r) => [r.key, { rows: [], live: 'up_to_date', hasOlder: false, archiveRows: 0 }]));
const worldLogs = onWorldAtlas<Record<string, LogPage>>({ ...unwritten, ...logs, [first.key]: { ...logs[first.key]!, rows: logs[first.key]!.rows.map((r) => ({ ...r, text: STORY_TASK(OLDER[r.seq] ?? r.text), raw: r.raw === null ? null : STORY_TASK(r.raw), delegateTitle: r.delegateTitle === null ? null : STORY_TASK(r.delegateTitle) })) }, ...(scoutRow ? { [scoutRow.key]: { rows: scoutTalk, live: 'up_to_date' as const, hasOlder: false, archiveRows: 0 } } : {}), [justMade.key]: { rows: [], live: 'up_to_date', hasOlder: false, archiveRows: 0 } });
const wholeNow = onWorldAtlas(withMade({ bots: { data: rows }, view: { data: views } }));
const worldViews = wholeNow.view.data;
const worldRows = wholeNow.bots.data;
const wholeQuiet = onWorldAtlas(withMade(quiet));
/** Of those in Global only the one whose page is open has a row, so the list names nobody twice. */
const globalShown = (): BotRow[] => {
  // A terminal has no address bar to read (the name `location` alone is refused there).
  const hash = hostEnv().browserPage !== true || typeof location === 'undefined' ? '' : decodeURIComponent(location.hash);
  return wholeQuiet.bots.data.filter((r) => FEED_TEAM.includes(r.id)).map((r) => ({ ...r, key: Object.keys(inGlobal({ [r.key]: r }))[0] ?? r.key, realm: 'global' })).filter((r) => hash.includes(r.key));
};
// A Bot made with New Bot in this visit is there from then on: in the list, in the menu and with a page of its own, on the model that was
// picked. As live, nobody has written to it yet, unless it is a ready-made one, which gets its first message (samplePlay.ts).
const newOnes = new Map<string, { bot: SampleMade; order: SampleOrder }>();
const newRow = ({ bot, order }: { bot: SampleMade; order: SampleOrder }): BotRow => {
  const onPlan = plan.leadOfSpec(order.model).backend === 'acp';
  const model = onPlan ? 'hoody-ai/hoody-free' : order.model;
  return {
    ...onWorldAtlas(row({ id: bot.id, name: bot.name, computer: 'c-atlas', realm: R_MAIN, role: '', status: Date.now() < bot.busyUntil ? 'working' : 'idle', link: order.withLink ? 'active' : 'none', model, idle: null })),
    uid: bot.uid, lastActivityAt: bot.lastActivity,
    ...(onPlan ? { modelLabel: plan.planModelName(order.model), modelSpec: order.model } : {}),
  };
};
const newView = (made: { bot: SampleMade; order: SampleOrder }): BotView => {
  const { order } = made;
  const lead = plan.leadOfSpec(order.model);
  const of = newRow(made);
  return viewOf(of, {
    instructions: order.instructions, yolo: order.yolo, guardrails: [], effort: order.effort as NonNullable<BotView['effort']>, tasksOpen: 0, createdAt: new Date(Number(made.bot.uid.slice(4))).toISOString(),
    lead: { backend: lead.backend, delegatedModel: lead.model, sessionBackend: null, ...(lead.agent === 'antigravity' ? { delegatedAgent: 'antigravity' as const } : {}) },
  });
};
const newLink = (made: { bot: SampleMade; order: SampleOrder }): BotLink | null => (made.order.withLink ? linkOf(newRow(made)) : null);
const ofNew = <T,>(of: (made: { bot: SampleMade; order: SampleOrder }) => T): Record<string, T> => Object.fromEntries([...newOnes].map(([k, made]) => [k, of(made)]));
const noTalk = (): LogPage => ({ rows: [], live: 'up_to_date', hasOlder: false, archiveRows: 0 });
/** The whole Hub, where the first message to a new Bot does not arrive the first time. */
const FIRST_ENDS = { newBotFirstLost: { outcome: 'pending' }, newBotFirstRefused: { outcome: 'failed', code: 'service_unavailable', status: 503 } } as const;
const firstTold = new Set<string>();
installSampleFirst((key) => {
  const end = FIRST_ENDS[fixtureStore.get().state as keyof typeof FIRST_ENDS];
  if (!end || firstTold.has(key)) return null;
  firstTold.add(key);
  return end;
});
installSampleMakes((order) => {
  const { state } = fixtureStore.get();
  if (state !== null && state !== 'wholeHub' && !(state in FIRST_ENDS)) return null;
  const bot: SampleMade = { id: order.id, uid: `new-${Date.now()}`, name: order.name, realm: WORLD_REALM.id, lastActivity: null, busyUntil: 0 };
  const key = botKey(WORLD_ATLAS_ID, bot.realm, bot.id);
  const made = { bot, order };
  newOnes.set(key, made);
  sampleMade.push(bot);
  // Its page opens at once: what is read already gets it now, so that no moment says it does not exist.
  const put = <T,>(name: string, value: T) => queryClient.setQueriesData<Record<string, T>>({ queryKey: ['fx', 'bots', name] }, (old) => old && { ...old, [key]: value });
  put('view', newView(made));
  put('log', noTalk());
  put('link', newLink(made));
  put('delegates', []);
  queryClient.setQueriesData<BotRow[]>({ queryKey: ['fx', 'bots', 'bots'] }, (old) => old && [...old, newRow(made)]);
  setTimeout(() => void queryClient.invalidateQueries(), 50);
  return { botKey: key, link: newLink(made) };
});
installSampleHears((key, text) => {
  const row = (kind: 'user' | 'bot', words: string, at: number): LogRow => ({ seq: 10_000 + (heard.get(key)?.length ?? 0), kind, text: words, at: new Date(at).toISOString(), raw: null, delegateTitle: null, sessionId: null, sender: null });
  const now = Date.now();
  const nth = (heard.get(key) ?? []).filter((r) => r.kind === 'user').length;
  const answer = sampleAnswer(nth), asks = sampleAsk(nth), turn = `sample-${key}-${now}`;
  const whole = piecesOf(answer).reduce((ms, p) => ms + p.ms, 0);
  const mine = newOnes.get(key)?.bot;
  if (mine) {
    mine.lastActivity = new Date(now).toISOString();
    mine.busyUntil = now + whole;
    setTimeout(() => void queryClient.invalidateQueries(), whole + 100);
  }
  heard.set(key, [...(heard.get(key) ?? []), row('user', text, now)]);
  sampleAnswered.add(key.split('~').pop() ?? '');
  sampleWrittenTo.add(key.split('~').pop() ?? '');
  // The sample is read once: again now, and when the answer is there.
  const again = () => queryClient.invalidateQueries({ queryKey: ['fx', 'bots'] });
  atWork.set(key, turn);
  askedIn.delete(key);
  setTimeout(() => void again(), 50);
  const over = () => sampleStopped.has(key.split('~').pop() ?? '') || atWork.get(key) !== turn;
  const end = () => { if (atWork.get(key) === turn) atWork.delete(key); };
  /** Writes one reply piece by piece. `last`: called before its row is read, unless the turn was over before its last word. */
  const reply = (words: string, id: string, last: () => void) => {
    const pieces = piecesOf(words);
    const write = (n: number) => {
      const p = pieces[n];
      if (p && !over()) {
        setTimeout(() => {
          tellSampleTail(key, { sid: turn, key: id, text: words.slice(0, p.to), done: n === pieces.length - 1, writing: n < pieces.length - 1 });
          write(n + 1);
        }, p.ms);
        return;
      }
      // Its row comes a moment after its last word, and takes its place.
      setTimeout(() => {
        heard.set(key, [...(heard.get(key) ?? []), row('bot', p ? words.slice(0, pieces[Math.max(0, n - 1)]?.to ?? 0) : words, Date.now())]);
        if (p || over()) end(); else last();
        void again().then(() => tellSampleTail(key, null));
      }, 150);
    };
    write(0);
  };
  reply(answer, turn, asks ? () => {
    askedIn.set(key, {
      gate: { id: `gate-${turn}`, generation: 1, type: 'confirm', summary: `bash: ${asks.command}`, text: asks.command, tool: null, advanced: null },
      go: (yes) => {
        void again();
        if (!over()) reply(yes ? asks.allowed : asks.refused, `${turn}-2`, end);
      },
    });
  } : end);
});
// A decision: the Bot goes on with the same turn, or leaves it.
installSampleDecides((key, yes) => {
  const asked = askedIn.get(key);
  askedIn.delete(key);
  if (asked) { asked.go(yes); return; }
  // The question it had from the start: decided, the Bot rests, in every list.
  sampleAnswered.add(key.split('~').pop() ?? '');
  void queryClient.invalidateQueries();
});
// A Stop: the Bot takes it at once and rests a moment later, as the real one does. Its tasks run on: a Stop ends its own turn only.
installSampleStops((key) => setTimeout(() => {
  sampleStopped.add(key.split('~').pop() ?? '');
  void queryClient.invalidateQueries();
}, 1200));
// A group that was let in stays so for this visit (the state appGroupFlow shows it), and so does the answer about a Feed.
const sampleIn = new Set<string>();
const sampleFeedAnswers = new Map<string, 'yes' | 'no'>();
const answeredFor = (id: string) => { const a = sampleFeedAnswers.get(id); return a ? { feedAnswer: a } : {}; };
installSampleLetsIn((id, answer) => {
  sampleIn.add(id);
  if (answer) sampleFeedAnswers.set(id, answer);
  void queryClient.invalidateQueries();
});
// A save in a Bot's settings: its model, level, name, role and instructions stay for this visit, as the real one keeps them.
const sampleSaved = new Map<string, SampleSave>();
interface SampleSave { model?: string; effort?: BotView['effort']; name?: string; role?: string; instructions?: string; yolo?: boolean; backend?: 'llm' | 'acp'; delegated_model?: string; delegated_agent?: string }
installSampleSaves((key, patch) => {
  sampleSaved.set(key, { ...sampleSaved.get(key), ...(patch as SampleSave) });
  void queryClient.invalidateQueries();
});
const rowAfterSave = <R extends { readonly key: string }>(r: R): R => {
  const s = sampleSaved.get(r.key);
  if (!s) return r;
  const planned = s.backend === 'acp' ? plan.specOfLead({ backend: 'acp', model: s.delegated_model ?? '', ...(s.delegated_agent === 'antigravity' ? { agent: 'antigravity' as const } : {}) }, '') : '';
  return {
    ...r, ...(s.name !== undefined ? { name: s.name } : {}), ...(s.role !== undefined ? { role: s.role } : {}), ...(s.model !== undefined ? { model: s.model } : {}),
    ...(planned ? { modelLabel: plan.planModelName(planned), modelSpec: planned } : s.model !== undefined ? { modelLabel: specLabel(s.model), modelSpec: s.model } : {}),
  };
};
const viewAfterSave = (v: BotView): BotView => {
  const s = sampleSaved.get(v.key);
  if (!s) return v;
  const lead = v.lead && (s.backend !== undefined || s.delegated_model !== undefined) ? {
    backend: s.backend ?? v.lead.backend, delegatedModel: s.delegated_model ?? v.lead.delegatedModel, sessionBackend: v.lead.sessionBackend,
    ...(s.delegated_agent === 'antigravity' ? { delegatedAgent: 'antigravity' as const } : {}),
  } : v.lead;
  return {
    ...rowAfterSave(v), ...(s.effort !== undefined ? { effort: s.effort } : {}), ...(s.instructions !== undefined ? { instructions: s.instructions } : {}), ...(s.yolo !== undefined ? { yolo: s.yolo } : {}),
    ...(lead ? { lead } : {}),
  };
};
/** Chief's question is over: decided, answered by a message, or its turn was stopped. */
const chiefQuiet = () => sampleAnswered.has(first.id) || sampleStopped.has(first.id);
/** One that had used up its turns by itself goes on once it was written to. */
const goesOn = (id: string) => sampleWrittenTo.has(id);
const worldTasks = onWorldAtlas<Record<string, Delegate[]>>({ ...delegateMap, [first.key]: liveTasks, [justMade.key]: [] });
/** A task answered, stopped or written to in its own chat does here what it does there. */
const asInChat = (d: Delegate): Delegate => {
  const now = fixtureAgentDoing(WORLD_ATLAS_ID, d.sessionId);
  if (now === null || now === 'waiting') return d;
  const { now: _step, ...rest } = d;
  return { ...rest, state: now === 'running' ? 'working' : 'idle', waitingOn: null, asks: [] };
};
const followed = (all: Record<string, Delegate[]>): Record<string, Delegate[]> => Object.fromEntries(Object.entries(all).map(([key, list]) => [key, list.map(asInChat)]));
/** A task stopped in this visit rests, or is gone from the open ones when it was closed with it. */
const afterStops = (all: Record<string, Delegate[]>): Record<string, Delegate[]> => (sampleTaskStops.size === 0 ? all : Object.fromEntries(Object.entries(all).map(([key, list]) => [key, list
  .filter((d) => !sampleTaskStops.get(d.sessionId)?.closed)
  // Written to again after the stop: its own chat says what it does (followed).
  .map((d): Delegate => { if (!sampleTaskStops.has(d.sessionId) || fixtureAgentDoing(WORLD_ATLAS_ID, d.sessionId) !== null) return d; const { now: _now, ...rest } = d; return { ...rest, state: 'idle', waitingOn: null, asks: [] }; })])));
// Many agents under several Bots at once (../ai/parts/sampleAgents.ts, which the AI pages' sample reads too).
const crewTask = (x: SampleAgent): Delegate => ({
  sessionId: x.id, title: x.title, state: x.state, computerId: 'c-atlas', model: 'hoody-ai/hoody-free', startedAt: ago(x.started), waitingOn: x.ask ?? null,
  ...(x.state === 'waiting' ? { now: { kind: 'gate' as const, tool: '', since: stepAgo(x.last) }, asks: [{ id: `gate-${x.id}`, kind: 'approval' as const, summary: x.ask ?? '' }] }
    : x.state === 'working' ? { now: { kind: 'tool' as const, tool: 'bash', since: stepAgo(x.last) }, asks: [] } : { asks: [], ...(x.report ? { lastReport: x.report } : {}) }),
});
const crewTasks = onWorldAtlas<Record<string, Delegate[]>>(Object.fromEntries(rows.flatMap((r) => (SAMPLE_CREWS[r.id] ? [[r.key, SAMPLE_CREWS[r.id]!.map(crewTask)]] : []))));
const worldLinks = onWorldAtlas<Record<string, BotLink | null>>({ ...links, [justMade.key]: null });
const tasksNow = () => afterStops(followed(worldTasks));
const manyTasks = () => afterStops(followed({ ...worldTasks, ...crewTasks }));
/** A Bot's row on the wire as it stands now: its own question, its turns, and how many of its tasks wait and work. */
const wireNow = <R extends { id: string }>(r: R, tasks: Record<string, Delegate[]>): R => {
  const own = tasks[worldRows.find((x) => x.id === r.id)?.key ?? ''] ?? [];
  const waits = own.filter((d) => d.state === 'waiting').length;
  return {
    ...r, ...(r.id === first.id && chiefQuiet() ? { pending_gate: null } : {}), ...(sampleStopped.has(r.id) ? { turn_running: false } : {}), ...(goesOn(r.id) ? { autonomy: { used: 1, max: 20 } } : {}),
    ...('waiting_delegates' in r && r.waiting_delegates ? { waiting_delegates: waits } : {}),
    ...('working_delegates' in r ? { working_delegates: waits + own.filter((d) => d.state === 'working').length } : {}),
  };
};
const wholeHub = {
  ...onWorldAtlas(baseReads),
  // Two Feeds, as pages/feed/fixtures.ts crew plays them: two questions of the first are Chief's, and the other is Support's alone.
  feedsCap: { data: true },
  feeds: { data: [feedWith([first.id], 2), { ...feedWith([second.id], 4), id: 'my-app-deploys', name: 'my-app deploys' }] },
  log: {
    get data(): Record<string, LogPage> {
      const now = Date.now();
      const said = [...heard].map(([key, more]): [string, LogPage] => {
        const page = worldLogs[key] ?? { rows: [], live: 'up_to_date', hasOlder: false, archiveRows: 0 };
        return [key, { ...page, rows: [...page.rows, ...more.filter((r) => Date.parse(r.at) <= now)] }];
      });
      return { ...inGlobal(worldLogs), ...worldLogs, ...ofNew(noTalk), ...Object.fromEntries(said) };
    },
  },
  view: {
    get data(): Record<string, BotView> {
      const all = { ...inGlobal(wholeQuiet.view.data), ...(chiefQuiet() ? wholeQuiet.view.data : worldViews), ...ofNew(newView) };
      return Object.fromEntries(Object.entries(all).map(([k, was]) => [k, viewAfterSave(was)] as const).map(([k, v]) => [k, sampleStopped.has(v.id) ? { ...v, turnRunning: false, turnId: null, sessionModel: null, gate: null }
        : atWork.has(k) ? { ...v, turnRunning: true, turnId: atWork.get(k) ?? null, gate: askedIn.get(k)?.gate ?? null } : v])
        .map(([k, v]) => [k, goesOn((v as BotView).id) ? { ...(v as BotView), pausedAtLimit: false } : v]));
    },
  },
  bots: {
    get data(): BotRow[] {
      // The same Bots as on the wire (wholeWire), which the menu counts.
      return [...globalShown(), ...(chiefQuiet() ? wholeQuiet.bots.data : worldRows).filter((r) => !r.locked && !r.id.startsWith('helper-')), ...[...newOnes.values()].map(newRow)].map(rowAfterSave).map((r) => (goesOn(r.id) && r.status === 'paused' ? { ...r, status: 'idle' as const } : r)).map((r) => (sampleStopped.has(r.id) && r.status === 'working' ? { ...r, status: 'idle' as const } : r));
    },
  },
  computers: { data: onWorldAtlas(computers.filter((c) => c.id !== 'c-cinder')).map((c) => ({ ...c, city: c.placement?.city })) },
  realms: { data: realms.filter((r) => r.id !== R_LAB).map(onWorldAtlas) },
  // Chief's tasks are the agents the menu shows under it.
  delegates: { get data(): Record<string, Delegate[]> { return { ...tasksNow(), ...ofNew(() => []) }; } },
  link: { get data(): Record<string, BotLink | null> { return { ...worldLinks, ...ofNew(newLink) }; } },
  rules: [
    takesFilesRule,
    ...exportRules((id) => Object.entries(worldLogs).find(([k]) => k.endsWith(`~${id}`))?.[1].rows, WORLD_REALM.id),
    // Link and keys, "Other Bots": every Bot may write to others, and none is linked yet.
    // One answer for every page of the Hub: what the other pages' samples say of this computer's agent, and that its Bots can write to others.
    reply(versionRoute, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [providers.CAPS.device, providers.CAPS.sessionEffort, 'feeds', 'feed_effort', 'bot_unseen_report', 'bot_messaging', 'bot_files'].map((name) => ({ name, supported: true, available: true })) })),
    reply(PEER_ROUTES.pairs, () => answers.ok({ data: { bot_peers: [] } })),
    reply(PEER_ROUTES.messaging, (req: FixtureRequest) => {
      const id = decodeURIComponent(req.path.split('/').at(-2) ?? '');
      const of = rows.find((r) => r.id === id);
      return of
        ? answers.ok({ enabled: true, active: true, bot_uid: of.uid, computer_id: WORLD_ATLAS_ID, keys: { kem_public: 'sample', sig_public: 'sample', fingerprint: `sha256:${'4f9c1e7ab2d85036'.repeat(4)}` }, peers: 0, unavailable: null })
        : answers.refused(404, 'not_found');
    }),
    reply(PEER_ROUTES.contacts, () => answers.ok({ peers: [] })),
    reply(ROUTES.get, (req: FixtureRequest) => {
      const of = [...wholeWire, ...sampleMade.map(madeOnWire)].find((r) => r.id === decodeURIComponent(req.path.split('/').pop() ?? ''));
      return of ? answers.ok({ ...of, session_id: of.id === first.id ? CHIEF_SESSION : '' }) : answers.refused(404, 'not_found');
    }),
    reply(botsListRoute, (req: FixtureRequest) => {
      const items = req.target?.container.id !== WORLD_ATLAS_ID ? [] : [...[...wholeWire, ...sampleMade.map(madeOnWire)].map((r) => wireNow(r, tasksNow())), ...globalWire];
      return answers.ok({ items,suspended_count: 0, meta: { total: items.length } });
    }),
    ...lifecycleFixtures.atlas,
    bothPlans,
    ...baseRules,
  ],
};

/** A new session starts: what was written, made, stopped, answered and saved in the last one is forgotten, on the AI pages too. */
export function resetFixtureServer(): void {
  for (const kept of [digestSaved, heard, atWork, askedIn, newOnes, firstTold, sampleSaved, sampleStopped, sampleTaskStops, sampleAnswered, sampleWrittenTo, newsSeen]) kept.clear();
  sampleMade.length = 0;
  offersRead = 0;
  nextTaken = 900;
}

/** The whole Hub where Bots have written while nobody looked: each on a row of its own log, so that opening it takes the sign away. */
const NOTES_LOG: LogPage = { rows: [
  { seq: 2, kind: 'user', text: 'File the notes of every meeting under its project.', at: ago(26 * 60), raw: null, delegateTitle: null, sessionId: null, sender: null },
  { seq: 3, kind: 'bot', text: 'The calendar did not answer, so no notes were filed.', at: ago(95), raw: null, delegateTitle: null, sessionId: null, sender: null },
], live: 'up_to_date', hasOlder: false, archiveRows: 0 };
const newsToSee = (id: string): Pick<BotRow, 'report' | 'wrote'> => {
  const at = (min: number) => Date.now() - min * 60_000;
  const said = (seq: number, min: number, firstLine: string) => ({ wrote: { seq, at: at(min), title: '', firstLine, failed: false, message: true as const } });
  if (newsSeen.has(id)) return {};
  return id === 'chief' ? said(113, 7, 'Understood. I will change the limit and ask before any restart.')
    : id === 'digest' ? said(504, 5, 'Here they are.')
    : id === 'scout' ? said(409, 11, 'The preview is up.')
    : id === 'support' ? { report: { seq: 103, at: at(40), title: 'Deploy check', firstLine: 'The deploy failed because the build step ran out of memory.', failed: false } }
    : id === 'notes' ? { report: { seq: 3, at: at(95), title: 'Notes of the day', firstLine: 'The calendar did not answer, so no notes were filed.', failed: true } } : {};
};
const newsSeen = new Set<string>();
const wiredNews = (id: string) => {
  const { report: r, wrote: w } = newsToSee(id);
  return {
    ...(r ? { unseen_report: { seq: r.seq, at: new Date(r.at).toISOString(), title: r.title, first_line: r.firstLine, failed: r.failed } } : {}),
    ...(w ? { unseen_messages: { count: 1, first_seq: w.seq, seq: w.seq, at: new Date(w.at).toISOString(), first_line: w.firstLine, kind: 'answer' } } : {}),
  };
};
const newMessages = {
  ...wholeHub,
  log: { get data(): Record<string, LogPage> { const all = wholeHub.log.data; return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, k.endsWith('~notes') ? NOTES_LOG : v])); } },
  bots: { get data(): BotRow[] { return wholeHub.bots.data.map((r) => (r.realm === 'global' ? r : { ...r, ...newsToSee(r.id) })); } },
  rules: [
    reply(ROUTES.seen, (req) => { newsSeen.add(decodeURIComponent(req.path.split('/').at(-2) ?? '')); return answers.ok({ cleared: true, unseen_left: 0 }); }),
    ...wholeHub.rules.map((rule): FixtureRule => (rule.route === versionRoute || rule.route === botsListRoute ? { ...rule, answer: async (req) => {
      const was = typeof rule.answer === 'function' ? await rule.answer(req) : rule.answer, body = was.body as { capabilities?: object[]; items?: { id: string; realm: string }[] };
      return { ...was, body: rule.route === versionRoute
        ? { ...body, capabilities: [...body.capabilities ?? [], ...['bot_unseen_messages', 'chat_unseen'].map((name) => ({ name, supported: true, available: true }))] }
        : { ...body, items: body.items?.map((b) => (b.realm === 'global' ? b : { ...b, ...wiredNews(b.id) })) } };
    } } : rule)),
  ],
};

export default defineFixtures({
  // The page's tests are written against the Bots page's own sample; the sample Hub opens with the whole world.
  default: import.meta.env.MODE === 'test' ? 'many' : 'wholeHub',
  states: {
    wholeHub,
    newMessages,
    manyAgents: {
      ...wholeHub,
      delegates: { get data(): Record<string, Delegate[]> { return { ...manyTasks(), ...ofNew(() => []) }; } },
      rules: [
        reply(botsListRoute, (req: FixtureRequest) => {
          const items = req.target?.container.id !== WORLD_ATLAS_ID ? [] : [...wholeWire.map((r) => (SAMPLE_CREWS[r.id] ? { ...r, ...crewCounts(r.id) } : r)), ...sampleMade.map(madeOnWire)].map((r) => wireNow(r, manyTasks()));
          return answers.ok({ items, suspended_count: 0, meta: { total: items.length } });
        }),
        ...wholeHub.rules,
      ],
    },
    newBotFirstLost: wholeHub,
    newBotFirstRefused: wholeHub,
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
    sharedPaused: { ...sharedFull, ...atlasStopped, computers: { data: atlasStopped.computers.data.map((c) => (c.id === 'c-atlas' ? { ...c, shown: 'paused' as const } : c)) } },
    sharedStarting: { ...sharedFull, ...atlasIs('starting') },
    sharedAttention: { ...sharedFull, ...atlasIs('attention') },
    sharedNoneStopped: { ...sharedWith([]), sessionFolder: { data: {} }, log: { data: logs }, ...atlasStopped },
    sharedLoading: { ...sharedFull, fileList: { pending: true as const } },
    sharedRefused: { ...sharedFull, fileList: { error: 'server' as const } },
    sharedOld: { ...sharedFull, filesCap: { data: false } },
    beside: besideWith(BESIDE_FEEDS),
    besideNone: besideWith([]),
    asksPhoto: besideFiles(),
    asksPhotoOff: besideFiles({ accept: false }),
    asksPhotoFails: besideFiles({ failsFirst: true }),
    asksFile: besideFiles(),
    asksLink: besideFiles(),
    asksHere: besideFiles(),
    // One Feed of three Bots: this one asks and two others do, and only the others ask.
    besideOthers: besideWith([{ ...BESIDE_FEEDS[0]!, bots: ['support-desk', 'release-notes', 'scout'], asks: { 'support-desk': 2, 'release-notes': 1, scout: 1 } }]),
    besideQuiet: besideWith([{ ...BESIDE_FEEDS[0]!, bots: ['support-desk', 'release-notes', 'scout'], asks: { 'release-notes': 1, scout: 2 } }]),
    buyer: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] }, rules: buyerFixtures('buyer') },
    eligible: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] }, rules: buyerFixtures('eligible') },
    inLine: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] }, rules: buyerFixtures('inLine') },
    availabilityUnread: { ...base, computers: { data: [] as Computer[] }, bots: { data: [] as BotRow[] }, rules: buyerFixtures('availabilityUnread') },
    many: { ...base, rules: [...lifecycleFixtures.atlas, ...base.rules] },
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
    // Scheduled runs ended while nobody looked: of an idle Bot, of one at work and of one with a task that waits for the person; Scout's failed.
    unseenReports: {
      ...withFirst({ turnRunning: false, turnId: null, sessionModel: null, gate: null, attention: [], tasksOpen: 2, tasksBusy: 2 }),
      bots: { data: rows.map((r) => (reportsOf[r.id] ? { ...r, ...(r === first ? { ownStatus: 'idle' as const, tasksBusy: 2, tasksWaiting: 1 } : {}), report: reportsOf[r.id] } : wroteOf[r.id] ? { ...r, wrote: wroteOf[r.id] } : r)) },
      rules: [
        reply(versionRoute, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [providers.CAPS.device, 'feeds', 'feed_effort', 'bot_unseen_report', 'bot_unseen_messages'].map((name) => ({ name, supported: true, available: true })) })),
        ...providerRules,
        reply(ROUTES.seen, answers.ok({ cleared: true })),
        // The menu beside the page, the bell and the alert read the computer's own list: the same Bots have written there.
        reply(botsListRoute, (req) => answers.ok({ items: req.target?.container.id !== fixtureWorld.current.id ? [] : wholeWorld().bots.map((b) => {
          const r = reportsOf[b.id], w = wroteOf[b.id];
          return {
            id: b.id, uid: b.uid, name: b.name, realm: fixtureWorld.realms[0]!.id, channels: [], ...b.says,
            ...(r ? { unseen_report: { seq: r.seq, at: new Date(r.at).toISOString(), title: r.title, first_line: r.firstLine, failed: r.failed } } : {}),
            ...(w ? { unseen_messages: { count: 1, first_seq: w.seq, seq: w.seq, at: new Date(w.at).toISOString(), first_line: w.firstLine, kind: 'answer' } } : {}),
          };
        }) })),
      ],
    },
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
    // The states a chat gets into (kit/chat StateNote, EmptyChat): nothing said yet, a run that failed, a model at its limit.
    chatEmpty: { ...base, ...quiet, ...chatEndsOn([]) },
    chatFailed: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('abnormal_stop', 'the model provider stopped the answer')]) },
    chatLimit: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('rate_limit', 'the model is at its limit')]) },
    // The Bot's model can't be used any more: the row says where to choose another one, and there is no Try again.
    chatModelGone: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('model_unavailable', "Hoody no longer offers opencode/big-pickle, because OpenCode's free models work only in OpenCode's own app")]) },
    // xAI refused the person's Grok sign-in (core's grokCode).
    chatGrokUsed: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('grok_used_up', 'the Grok usage is used up')]) },
    chatGrokOut: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('grok_signed_out', 'the Grok sign-in has ended')]) },
    chatGrokDown: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('grok_xai_down', 'xAI did not answer')]) },
    chatGrokChoice: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('grok_choice_unreadable', 'the saved choice could not be read')]) },
    // chatLimit while the Hoody AI of its server is used up (pages/ai/fixtures `hoodyOut` is that reading).
    hoodyOut: { ...base, ...quiet, ...chatEndsOn([...failedChat, failedRow('rate_limit', 'the model is at its limit')]) },
    // Its computer stopped while the chat is open; Start is taken there.
    chatOff: { ...base, ...quiet, ...atlasStopped, ...chatEndsOn(failedChat.slice(0, 2)), rules: [...providerRules, ...lifecycleFixtures.ok] },
    // The same on the owner's own Claude plan, which says when it goes on: two hours from now, and a minute ago.
    chatPlanLimit: { ...onClaude, ...chatEndsOn([...failedChat, failedRow('rate_limit', `the plan is at its limit until ${inMinutes(120)}`)]) },
    chatPlanLimitOver: { ...onClaude, ...chatEndsOn([...failedChat, failedRow('rate_limit', `the plan is at its limit until ${inMinutes(-1)}`)]) },
    working: withFirst({ turnRunning: true, turnId: 'turn-7f3a', tasksOpen: 2, queued: 1 }),
    // The Bot and its helper at work on different models: the helper's card says both (parts/TaskAbout).
    workingOtherModel: { ...withFirst({ gate: null, attention: [], turnRunning: true, turnId: 'turn-7f3a', tasksOpen: 1, tasksBusy: 1, queued: 0 }), delegates: { data: { ...delegateMap, [first.key]: [claudeHelper] } } },
    // At its limit for today: messages wait, a task still runs.
    dayLimit: withFirst({ turnRunning: false, turnId: null, sessionModel: null, queued: 3, dayLimit: 5, spendToday: { used: 7.4, plan: 1.2, estimated: false, unpriced: 0, resetsAt: new Date(new Date().setHours(24, 0, 0, 0)).toISOString(), allowed: 5, reached: true, unread: false, continueTo: 12.4 } }),
    // No limit a day, the default: Settings says only what was used.
    dayLimitNone: withFirst({ dayLimit: null, spendToday: { used: 7.4, plan: 1.2, estimated: false, unpriced: 0, resetsAt: new Date(new Date().setHours(24, 0, 0, 0)).toISOString(), reached: false, unread: false } }),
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
    // On a model without levels now, on Claude with a level next: both wait for the next conversation.
    runsLevelNext: withFirst({ lead: { backend: 'acp', delegatedModel: 'claude-sonnet-5-6', sessionBackend: null }, effort: 'high', sessionId: 'sess-chief', sessionModel: 'hoody-ai/hoody-free', turnRunning: false, turnId: null, gate: null }),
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
    /** An earlier Bot's link stands under this name: it goes first, in the tab Link and keys. */
    deleteLinkOther: { ...base, botAction: { outcome: 'failed' as const, code: 'BOT_LINK_OTHER' } },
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
      link: { data: Object.fromEntries(rows.map((r) => [r.key, r.link === 'none' ? null : { ...linkOf(r), url: `https://${r.id}-my-app-bot.pals.example.test` }])) },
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
      delegates: { data: { ...delegateMap, [first.key]: [...openTasks, liveTasks[0] as Delegate, ...Array.from({ length: 11 }, (_, i) => ({ ...(openTasks[0] as Delegate), sessionId: `sess-m${i + 1}`, title: `Check the error export, part ${i + 1}`, startedAt: ago(15 + i) }))] } },
    },
    // The reads of all three tabs still on their way, or answered with a server error.
    tabsLoading: { ...base, ...quiet, delegates: { pending: true as const }, channels: { pending: true as const }, link: { pending: true as const } },
    tabsRefused: { ...base, ...quiet, delegates: { error: 'server' as const }, channels: { error: 'server' as const }, link: { error: 'server' as const } },
    // Names longer than a phone's line in all three tabs: tasks, chat apps, keys and the address.
    longNames: {
      ...withFirst({ gate: null, attention: [], turnRunning: true, turnId: 'turn-7f3a', tasksOpen: 2, queued: 0 }),
      delegates: { data: { ...delegateMap, [first.key]: [
        { ...(openTasks[0] as Delegate), title: 'Read the deploy log of the staging build and write down every warning that was not there last week', computerId: 'c-cinder' },
        { ...(openTasks[1] as Delegate), title: 'Draft a reply to the reader who asked about the backup_retention_policy_for_production_servers_2026' },
      ] } },
      channels: { data: { [first.key]: { channels: channelList.map((c) => ({ ...c, label: c.id === 'ch-tg' ? 'Support chat for my-app users in Portugal, Spain and Italy' : c.id === 'ch-sl' ? 'team-workspace-for-the-nightly-builds-and-release-reports' : c.label })) } } },
      link: { data: { ...links, [first.key]: linkOf(first, {
        url: 'https://chief-my-app-bot-for-the-nightly-build-reports.hoody.bot',
        keys: [
          keyOf('k1a2b3c4d5e6', 'chat window on the my-app start page and the help pages in four languages', { access: 'chat', accessChosen: true, allowlist: ['203.0.113.0/24'], notes: 'Used by the chat window on my-app and the two help pages until the next release' }),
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
    // The card "Where people write to it": the computer is in another account's project; the chat apps cannot be read.
    reachNotMine: { ...base, projectOwner: { data: 'f'.repeat(24) } },
    reachUnread: { ...base, channels: { error: 'server' as const } },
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
      keyOf('k1a2b3c4d5e6', 'my-app chat', { access: 'full', accessChosen: false }),
      keyOf('k9z8y7x6w5v4', 'ci checks', { access: 'full', accessChosen: false, enabled: false }),
      keyOf('k2w3e4r5t6y7', 'team chat', { access: 'full', accessChosen: true }),
    ] }) } } },
    // A key that can send files.
    keySendsFiles: { ...base, link: { data: { ...links, [first.key]: linkOf(first, { keys: [keyOf('k1a2b3c4d5e6', 'my-app chat', { access: 'chat', accessChosen: true, files: true })] }) } } },
    // An API that offers no choice of what a key can do: neither the link nor a key says anything of it.
    keyNoChoice: { ...base, link: { data: { ...links, [first.key]: linkOf(first, { keyAccess: false, keyFiles: false, keys: [keyOf('k1a2b3c4d5e6', 'my-app chat'), keyOf('k9z8y7x6w5v4', 'ci checks', { enabled: false })] }) } } },
    // A key change the agent refuses (a key's Pause, Resume or Revoke).
    keyChangeFailed: { ...base, keyChange: { outcome: 'failed' as const, code: 'key_failed' } },
    noFinished: { ...base, ...quiet, delegates: { data: { ...delegateMap, [first.key]: openTasks } }, delegatesFinished: { data: { [first.key]: { rows: [], total: 0 } } }, delegatesClosedCount: { data: { [first.key]: 0 } } },
    // Tasks whose conversations the fixture agent holds: opening one shows it live (an approval waiting, a working turn, an answered one).
    tasksLive: { ...base, delegates: { data: { ...delegateMap, [first.key]: liveTasks } } },
    // The Bot itself idle (no turn, nothing of its own waiting) while two of its tasks work in the background, one of them on an
    // approval, and a third finished its work (a quiet thread that must not look stuck): the dock's background line, the
    // header and the list row say so.
    tasksBackground: { ...withFirst({ turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 3, tasksBusy: 2 }), delegates: { data: { ...delegateMap, [first.key]: liveTasks } } },
    // The small window of the open tasks: one task with a long title that has just begun a step, and twelve of every state.
    taskAlone: { ...withFirst({ gate: null, attention: [], turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 1, tasksBusy: 1 }), delegates: { data: { ...delegateMap, [first.key]: longTasks.slice(0, 1) } } },
    tasksTwelve: { ...withFirst({ gate: null, attention: [], turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 12, tasksBusy: 9 }), delegates: { data: { ...delegateMap, [first.key]: longTasks } } },
    tasksFive: { ...withFirst({ gate: null, attention: [], turnRunning: false, turnId: null, sessionModel: null, tasksOpen: 5, tasksBusy: 3 }), delegates: { data: { ...delegateMap, [first.key]: longTasks.slice(0, 5) } } },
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
    // The chat app windows: one app each, in every way it can stand (parts/apps/samples.ts), and a connect the agent refuses.
    ...Object.fromEntries(Object.entries(appSamples(channelList, settingsView)).map(([k, x]) => [k, { ...base, channels: { data: { [first.key]: { channels: x.channels } } } }])),
    // As the agent sends an app nobody named and a direct message without a title: the page gives both their names (withNames).
    appTelegramUnnamed: { ...base, channels: { data: { [first.key]: { channels: channelList.filter((c) => c.id === 'ch-tg').map((c) => withNames({ ...c, label: '', homeChat: 'cht-ana', view: settingsView({ mention_only: false }, 'cht-ana'), chatRows: c.chatRows.map((x) => (x.kind === 'dm' ? { ...x, title: '' } : x)) })) } } } },
    appSetupSlack: { ...base, channels: { data: { [first.key]: { channels: [] } } }, channelSetup: { data: { [first.key]: slackManifestSetup } } },
    appSetupDiscord: { ...base, channels: { data: { [first.key]: { channels: [] } } }, channelSetup: { data: { [first.key]: discordSetup } } },
    ...Object.fromEntries((['unauthorized', 'unreachable', 'webhook_set'] as const).map((reason) => [`appRefused_${reason}`, { ...base, channels: { data: { [first.key]: { channels: [] } } }, channelChange: { outcome: 'failed' as const, code: reason === 'webhook_set' ? 'channel_conflict' : 'channel_credentials_invalid', details: { kind: 'telegram', reason } } }])),
    // The Bot's own pause of its apps is what refuses the connect.
    appRefused_bot_paused: { ...base, channels: { data: { [first.key]: { channels: [] } } }, channelSettings: { data: { [first.key]: { ...channelSettings, paused: true } } }, channelChange: { outcome: 'failed' as const, code: 'channel_conflict', details: { kind: 'telegram', reason: 'bot_paused' } } },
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
    // The same, and the group follows the answer: let in, the assistant that adds a group shows how it stands there.
    appGroupFlow: { ...base, channels: { get data() {
      return { [first.key]: { channels: channelList.filter((c) => c.id === 'ch-tg').map((c) => ({ ...c, chats: 3, chatRows: [...c.chatRows, { id: 'cht-new', platformChat: '-100778', kind: 'group' as const, title: 'Release talk', state: sampleIn.has('cht-new') ? 'approved' : 'requested', canRead: true, view: chatView() }] })) } };
    } } },
    // The Bot is in a Feed, or was in one: it answers in a group only after a yes. One is approved (cht-support), one asks.
    channelGroupInFeed: { ...base, view: { data: { ...views, [first.key]: { ...views[first.key]!, closed: { why: 'in' as const, feeds: [{ id: 'cli-launch', name: 'CLI launch' }] } } } }, channels: { get data() {
      return { [first.key]: { channels: channelList.map((c) => (c.id === 'ch-tg' ? { ...c, chats: 3, chatRows: [...c.chatRows.map((x) => ({ ...x, ...answeredFor(x.id) })), { id: 'cht-test', platformChat: '-100777', kind: 'group' as const, title: 'testgroup', state: sampleIn.has('cht-test') ? 'approved' : 'requested', view: chatView(), ...answeredFor('cht-test') }] } : c)) } };
    } } },
    channelGroupAfterFeed: { ...base, view: { data: { ...views, [first.key]: { ...views[first.key]!, closed: { why: 'history' as const, feeds: [{ id: 'cli-launch', name: 'CLI launch' }] } } } } },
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
