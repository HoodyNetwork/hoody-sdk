import SAMPLE_FILES from './beside/sampleFiles.json';
import PROVIDER_MODELS from './models/providers.models.sample.json';
import PROVIDER_SAMPLE from './models/providers.sample.json';
import { buyerFixtures, lifecycleFixtures } from '@core';
// Fake-API states of the ai page for hub:dev, hub:shots, tests and specs.
// The key, the fingerprint and every id here are fake. States:
//   default (Hoody Free + a connected OpenAI key), empty (Hoody AI only), loading, error, partial
//   (some sections fail), pending (changes "may have gone through"), failed (changes refused),
//   limited (a shared-access session: reads work, changes are refused), long (long names),
//   many (many providers/models/rows), needsKey (the default model's account has no key),
//   claude (Claude Code states), echo (the agent already shows what a read-back looks for), external (a key set
//   outside Hoody), endpointKey / endpointReading / endpointReadFailed / endpointChanged (a custom endpoint's key step:
//   its definition revision read, still reading, read without a revision, and a save answered definition_changed),
//   catalogue7k (the real chat catalogue's size: 206 providers, 7,042 models, only Hoody Free ready), readyLost (the
//   ready list fails: nothing can be proven ready; switched to mid-flow, it makes a pick unknown before Confirm).
import { agent, answers, approverFixtures, fileStatRoute, fixtureAgentApprovalsTaken, fixtureAgentKnows, fixtureAgentYolo, fixtureWorld, manyNames, plan, providers, reply, type FixtureRequest } from '@core';
import { defineFixtures, type FixtureState, type MutationAnswer, type QueryAnswer, type StateOpen } from '@app/fixtures';
import { loadCatalogue7k } from '@kit';
import { agentRules, agentSeed, loopRules, runRules, safetyRules, todoRules, workflowRules } from './autoFixtures';
import { skillRules, skillSeed, type SkillOpts } from './knowledge/skills/fixtures';
import { trustRules } from './knowledge/skills/fixtures.trust';
import { githubRules, mcpRules, type GitHubOpts, type SettingsSessions } from './settings/connections/fixtures';
import { featureRules, ruleHookRules } from './settings/rules/fixtures';
import { folderRules, repoRules } from './folders/fixtures';
import { prRules } from './folders/pulls.fixtures';
import { SAMPLE_DIFFS } from './folders/repo/sample';
import { instructionsRules, type InstructionsOpts } from './knowledge/instructions/fixtures';
import { memoryRules, type MemoryFixtureOpts } from './knowledge/memory/fixtures';
import { loopRoutes } from './auto/loops/data';
import { todoRoutes } from './auto/todos/data';
import { workflowRoutes } from './auto/workflows/data';
import { skillRoutes } from './knowledge/skills/routes';
import { transferRules } from './models/claude/transferFixtures';
import { chatRoutes } from './parts/data';
import { attachRules } from './parts/fixtures.attach';
import { urlRules } from './parts/fixtures.url';
import { shotRules } from './parts/fixtures.shot';
import { folderRoute, linesRoute, rootRoute } from '../files/fixtures.links';
import { allComputersWorld, chatRules, chatWorld, crowdWorld, crowdedRules, crowdedWorld, manyAgentsWorld, offRules, otherRealmWorld, resetChatDoings, unseenChats, wholeWorld, type ChatRuleOpts, type ChatWorld } from './parts/fixtures.chats';
import { routes } from './routes';
import { githubRoutes } from './settings/connections/routes';

const atlas = fixtureWorld.current;
// The chat computer's home folder for the composer's file pickers (From a computer…, an @ mention), in the files program's
// listing shape (`GET /api/v1/files/<path>`): a few folders and files a chat would attach; any other folder answers 404.
// The top folder is the other read (`GET /?json`, a DirectoryListing): the pickers walk down from it.

const HOME: Record<string, { dirs: string[]; files: [string, number][] }> = {
  '/home': { dirs: ['ada', 'user'], files: [] },
  // The account programs run as (Keep a program running opens its folder list here).
  '/home/user': { dirs: ['my-api', 'my-bot', 'my-site', 'old site'], files: [['notes.md', 1_204]] },
  '/home/user/old site': { dirs: ['pages', 'Übung'], files: [['index.html', 4_210]] },
  '/home/user/old site/pages': { dirs: [], files: [['about.html', 2_180]] },
  '/home/user/old site/Übung': { dirs: [], files: [['notes.md', 640]] },
  '/home/user/my-api': { dirs: ['tests'], files: [['main.py', 3_120], ['requirements.txt', 214]] },
  '/home/user/my-api/tests': { dirs: [], files: [['test_main.py', 1_048]] },
  '/home/user/my-bot': { dirs: [], files: [['bot.py', 5_412], ['requirements.txt', 96]] },
  '/home/user/my-site': { dirs: ['src'], files: [['package.json', 612], ['bun.lock', 48_310]] },
  '/home/user/my-site/src': { dirs: [], files: [['server.ts', 2_310]] },
  '/home/ada': { dirs: ['projects', 'backups'], files: [['plan.md', 1_204], ['notes.txt', 3_310], ['screenshot.png', 482_113]] },
  '/home/ada/projects/relay-cli': { dirs: ['docs', 'src', 'test'], files: [['package.json', 154], ['README.md', 119], ['bun.lock', 48_204], ['tsconfig.json', 412]] },
  '/home/ada/projects/relay-cli/src': { dirs: ['commands'], files: [['cache.ts', 1271], ['out.ts', 940], ['paths.ts', 318], ['time.ts', 502]] },
  '/home/ada/projects/relay-cli/src/commands': { dirs: [], files: [['get.ts', 630], ['set.ts', 734]] },
  '/home/ada/projects/relay-cli/test': { dirs: [], files: [['get.test.ts', 911], ['run.ts', 1_020]] },
  '/home/ada/projects/relay-cli/docs': { dirs: [], files: [['offline.md', 1_806], ['build.ts', 2_204]] },
  '/home/ada/projects': { dirs: ['relay-cli', 'site'], files: [['README.md', 2_048]] },
  // Outside home: what a folder field's absolute path and Browse from "/" list.
  '/srv': { dirs: ['my-app', 'media'], files: [] },
  '/srv/my-app': { dirs: ['api', 'web'], files: [['compose.yaml', 912]] },
  '/srv/my-app/api': { dirs: [], files: [['server.ts', 6_204], ['routes.ts', 3_871], ['package.json', 742]] },
  '/srv/my-app/web': { dirs: [], files: [['index.html', 1_318], ['app.css', 9_460], ['app.ts', 14_022]] },
  '/srv/media': { dirs: [], files: [['cover.png', 218_400], ['demo.mp4', 18_730_000]] },
  '/home/ada/backups': { dirs: [], files: [['site-november.tar.gz', 4_812_300], ['site-october.tar.gz', 4_655_180]] },
  '/home/ada/projects/site': { dirs: [], files: [['deploy.sh', 812], ['config.yaml', 340]] },
  // The whole Hub's sample run opens Files on these answers too.
  '/etc': { dirs: [], files: [['hostname', 6], ['hosts', 220]] },
  '/opt': { dirs: [], files: [] },
  '/tmp': { dirs: [], files: [['build.log', 22_914]] },
  '/usr': { dirs: ['local'], files: [] },
  '/usr/local': { dirs: [], files: [] },
  '/var': { dirs: ['log'], files: [] },
  '/var/log': { dirs: [], files: [['my-app.log', 48_211]] },
};
/** The top folder's folders (GET /?json). */
const TOP = ['etc', 'home', 'opt', 'srv', 'tmp', 'usr', 'var'];
// The projects of the other sample chats: their folders follow from the sample files.
for (const [path, text] of Object.entries(SAMPLE_FILES as Record<string, string>)) {
  if (path.startsWith('/home/ada/projects/relay-cli/')) continue;
  const parts = path.split('/');
  for (let i = parts.length - 1; i > 3; i--) {
    const at = (HOME[parts.slice(0, i).join('/')] ??= { dirs: [], files: [] }), name = parts[i]!;
    if (i === parts.length - 1) at.files.push([name, text.length]);
    else if (!at.dirs.includes(name)) at.dirs.push(name);
  }
}
const HOME_T0 = Math.floor(Date.parse('2026-11-10T09:00:00Z') / 1000);

/** The folder a request names, from its path after `/api/v1/files/`. */
const homePathOf = (r: FixtureRequest) => '/' + (r.path.split('?')[0] ?? '').split('/').slice(4).filter(Boolean).map(decodeURIComponent).join('/');

function homeFolderRules() {
  return [
    // What a path of a chat is, asked when its menu opens: the folders and files above, any other path is not there.
    reply(fileStatRoute, (r: FixtureRequest) => {
      const path = homePathOf(r).replace(/^\/stat(?=\/|$)/, '') || '/', cut = path.lastIndexOf('/');
      if (path === '/' || HOME[path]) return answers.ok({ path_type: 'Dir' });
      return (SAMPLE_FILES as Record<string, string>)[path] !== undefined || HOME[path.slice(0, cut) || '/']?.files.some(([name]) => name === path.slice(cut + 1)) ? answers.ok({ path_type: 'File' }) : answers.refused(404, 'NOT_FOUND');
    }),
    // Files' Preview of a file a chat changed: its text; a listed file with no sample text shows its name only.
    reply(linesRoute, (r: FixtureRequest) => {
      const path = homePathOf(r), cut = path.lastIndexOf('/');
      const text = (SAMPLE_FILES as Record<string, string>)[path];
      if (text !== undefined) return answers.text(text);
      return HOME[path.slice(0, cut) || '/']?.files.some(([name]) => name === path.slice(cut + 1)) ? answers.text(`${path.slice(cut + 1)}\n`) : answers.refused(404, 'NOT_FOUND');
    }),
    reply(rootRoute, (r: FixtureRequest) => (r.query.json === ''
      ? answers.ok({ breadcrumb: '', paths: TOP.map((name, i) => ({ path_type: 'Dir', name, mtime: (HOME_T0 - i * 93_600) * 1000, size: HOME[`/${name}`] ? HOME[`/${name}`]!.dirs.length + HOME[`/${name}`]!.files.length : 0 })), allow_upload: false, allow_delete: false })
      : answers.refused(404, 'NOT_FOUND'))),
    reply(folderRoute, (r: FixtureRequest) => {
      const path = homePathOf(r);
      const text = (SAMPLE_FILES as Record<string, string>)[path];
      if (text !== undefined) return answers.text(text);
      const n = HOME[path];
      if (!n) return answers.refused(404, 'NOT_FOUND');
      const entries = [
        ...n.dirs.map((name, i) => ({ name, is_dir: true, size: 0, modified: HOME_T0 - i * 86_400, type: 'dir', mode: '755' })),
        ...n.files.map(([name, size], i) => ({ name, is_dir: false, size, modified: HOME_T0 - i * 3_600, type: 'file', mode: '644' })),
      ];
      return answers.ok({ path, count: entries.length, skipped: [], entries });
    }),
  ];
}

export const REALM_A = atlas.realm_ids[0] as string;
export const REALM_B = (fixtureWorld.realms[1] as { id: string }).id;
/** The key fingerprint the fixtures report for the stored OpenAI key: a fixed made-up value, derived from no key. */
export const FAKE_FP = '9f2c5a1d7e3b4086';
/** OpenRouter's sign-in page as the agent publishes it (the challenge here is fake). */
export const OR_AUTH = 'https://openrouter.ai/auth?callback_url=http%3A%2F%2Flocalhost%3A53781%2Fcallback&code_challenge=fixture-challenge&code_challenge_method=S256';

const ok = (data: unknown, delayMs?: number): QueryAnswer => ({ data, ...(delayMs !== undefined ? { delayMs } : {}) });
const err = (error: 'server' | 'network' | 'forbidden' | 'not_found' | 'bad_request'): QueryAnswer => ({ error });
const done = (data: unknown = {}): MutationAnswer => ({ outcome: 'done', data });
const pend = (code = 'network'): MutationAnswer => ({ outcome: 'pending', code });
const fail = (code: string, data?: unknown): MutationAnswer => ({ outcome: 'failed', code, ...(data !== undefined ? { data } : {}) });
// A key send takes a short while, as on the network: the step's busy render (which disables the key field and so takes
// its focus, prim/focus.ts dropDisabled) always commits before the answer. Answered at once, the race between that render
// and the answer decided whether the refused field showed its empty fill, and the shot frames flipped with machine load.
const SEND_MS = 50;
const sent = (a: MutationAnswer): MutationAnswer => ({ ...a, delayMs: SEND_MS });

const prov = (id: string, name: string, state: 'ready' | 'needs_key', via?: string, extra: Record<string, unknown> = {}) => ({
  id,
  prefix: `${id}/`,
  display_name: name,
  // How it connects, as the agent lists it (the provider directory's card words read it): Hoody AI is included.
  status: { state, ...(via ? { via } : {}), methods: via === 'included' ? [] : id === 'openai' ? ['api_key', 'signin'] : ['api_key'] },
  ...extra,
});
const mod = (spec: string, name: string, extra: Record<string, unknown> = {}) => ({ spec, display_name: name, ...extra });

const providersBase = [
  prov('hoody-ai', 'Hoody AI', 'ready', 'included'),
  prov('openai', 'OpenAI', 'ready', 'stored_key'),
  prov('anthropic', 'Anthropic', 'needs_key'),
  prov('google', 'Google Gemini', 'needs_key'),
  prov('openrouter', 'OpenRouter', 'needs_key', undefined, { status: { state: 'needs_key', methods: ['api_key', 'signin'] } }),
  prov('mimo', 'Xiaomi MiMo', 'needs_key'),
];
const modelsBase = [
  mod('hoody-ai/hoody-free', 'Hoody Free'),
  mod('hoody-ai/hoody-decide', 'Hoody safety checker'),
  // The levels a model takes, as the agent lists them; none on the others.
  mod('openai/gpt-5', 'GPT-5', { efforts: ['low', 'medium', 'high'] }),
  mod('openai/gpt-5-mini', 'GPT-5 mini', { efforts: ['low', 'medium', 'high'] }),
  mod('anthropic/claude-sonnet', 'Claude Sonnet'),
  mod('google/gemini-pro', 'Gemini Pro'),
  mod('mimo/mimo-v2', 'MiMo v2'),
  // The provider directory lists a provider by its models (the model picker): OpenRouter needs one to be offered.
  mod('openrouter/auto', 'OpenRouter Auto'),
  mod('fusion/duo', 'Duo ensemble', { source: 'fusion', members: ['hoody-ai/hoody-free', 'openai/gpt-5'] }),
];
/** The model picker's benchmark: the real chat catalogue (catalogue7k 'freeOnly'). */
const { catalogue7k, okBody } = await loadCatalogue7k();
// Built on first read of the catalogue7k state only: most files that load these fixtures never show it.
let state7k: { providers: QueryAnswer; models: QueryAnswer; ready: QueryAnswer } | undefined;
const parts7k = () => {
  if (state7k) return state7k;
  const reads7k = catalogue7k('freeOnly');
  return (state7k = { providers: ok(okBody(reads7k.providers)), models: ok(okBody(reads7k.models)), ready: ok(okBody(reads7k.ready)) });
};

// The ready list holds the same whole rows as the full list: here the first four.
const readyBase = modelsBase.slice(0, 4);

const agentsFree = { agents: [{ name: 'general', model: '', is_configured_default: true }, { name: 'bot', model: '' }, { name: 'reviewer', model: 'openai/gpt-5-mini' }] };
const worldBots = fixtureWorld.bots.filter((b) => b.computer === 'atlas').map((b, i) => ({ id: `b${i + 1}`, name: b.name, model: i === 1 ? 'openai/gpt-5' : '', realm: 'global' }));
const botsBase = { items: [...worldBots, { id: 'b9', name: 'night-watch', model: '', realm: 'global', guardrails: 'Never delete data.' }] };
const authBase = {
  'hoody-ai': { auth: { ready: true, no_auth_ready: true } },
  openai: { auth: { ready: true, api_key_stored: true, oauth_stored: false, default: 'api_key', api_key_fingerprint: FAKE_FP } },
  anthropic: { auth: { ready: false, api_key_stored: false } },
  google: { auth: { ready: false, api_key_stored: false } },
  openrouter: { auth: { ready: false, api_key_stored: false, oauth_stored: false } },
  mimo: { auth: { ready: false, api_key_stored: false } },
};
const providerBase = Object.fromEntries(providersBase.map((p) => [p.id, { provider: p }]));
// A custom endpoint that needs its key; `rev` is its definition revision (none: a read that cannot be trusted).
const endpointProv = prov('my-endpoint', 'My endpoint', 'needs_key', undefined, { custom: true });
const withEndpoint = (rev: string | null, readDelayMs?: number) => ({
  providers: ok({ providers: [...providersBase, endpointProv] }),
  provider: ok(
    { ...providerBase, 'my-endpoint': { provider: { ...endpointProv, ...(rev ? { definition_rev: rev } : {}), custom_definition: { base_url: 'https://llm.example.com/v1', wire_format: 'openai' } } } },
    readDelayMs,
  ),
});

// The gateway at the computer-binding contract (session protocol 3 + the four ask capabilities): the settings chat opens only on it.
const versionBase = { session_protocol_version: 3, capabilities: [...['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding'].map((name) => ({ name, supported: true, available: true })), { name: 'provider_oauth_device', supported: true, available: true }, { name: 'jev_realm_settings', supported: true, available: true }, { name: 'acp_default', supported: true, available: true }, { name: 'session_effort', supported: true, available: true }] };

/** Every provider the agent lists (its built-in list of December 2026: names and numbers of models), `on` with a stored key. A key saved or
 *  removed in such a sample is kept while the page is open (data.ts `keeps`), so its models can then be picked. */
const { providers: listed, models: some } = PROVIDER_SAMPLE as unknown as { providers: [string, string, number][]; models: Record<string, string[]> };
const listedRows = (on: readonly string[], own: readonly { id: string }[]) =>
  [...providersBase, ...listed.map(([id, name, count]) => prov(id, name, on.includes(id) ? 'ready' : 'needs_key', on.includes(id) ? 'stored_key' : undefined, { model_count: count })), ...own];
/** A few models of each of the others, by their own names, so that a search finds a provider by them. */
const otherModels = (on: readonly string[]) => Object.entries(PROVIDER_MODELS as Record<string, string[]>).filter(([id]) => !on.includes(id))
  .flatMap(([id, names]) => names.map((name) => mod(`${id}/${name}`, name.split('/').pop()!)));
const allProviders = (on: readonly string[] = [], own: readonly { id: string }[] = []) => {
  const rows = listedRows(on, own);
  const mine = on.flatMap((id) => (some[id] ?? []).map((spec) => mod(spec, spec.split('/').pop()!)));
  const keeps = { check: 'valid', keeps: some };
  return {
    providers: ok({ providers: rows }),
    provider: ok(Object.fromEntries(rows.map((p) => [p.id, { provider: { definition_rev: 'rev-1', ...p } }]))),
    auth: ok({ ...Object.fromEntries(rows.map((p) => [p.id, { auth: { ready: on.includes(p.id), api_key_stored: on.includes(p.id) } }])), ...authBase }),
    models: ok({ models: [...modelsBase, ...mine, ...otherModels(on)] }),
    ready: ok({ models: [...readyBase, ...mine] }),
    keyPut: sent(done(keeps)),
    ...(on.length ? { keyDelete: done(keeps) } : {}),
  } satisfies FixtureState;
};

/** Google's program as a current agent lists it where nobody has used it yet: always there, not installed. */
const googleRow = { name: 'antigravity', installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false };
const claudeRow = (over: Record<string, unknown> = {}) => ({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, login_verified: true, ...over }, googleRow] } });

const spendRows = {
  rollup: [
    { Model: 'hoody-ai/hoody-free', Provider: 'hoody-ai', Calls: 412, Successes: 408, SuccessRate: 0.99, TotalCostUSD: 0, AvgLatencyMs: 820, CostPerSuccessUSD: 0 },
    { Model: 'openai/gpt-5', Provider: 'openai', Calls: 63, Successes: 61, SuccessRate: 0.97, TotalCostUSD: 4.82, AvgLatencyMs: 1900, CostPerSuccessUSD: 0.079 },
    { Model: 'openai/gpt-5-mini', Provider: 'openai', Calls: 130, Successes: 130, SuccessRate: 1, TotalCostUSD: 0.004, AvgLatencyMs: 640, CostPerSuccessUSD: 0.00003 },
    { Model: 'openai/gpt-4-turbo', Provider: 'openai', Calls: 3, Successes: 2, SuccessRate: 0.66, TotalCostUSD: 0.11, AvgLatencyMs: 2400, CostPerSuccessUSD: 0.055 },
    { Model: 'openai/gpt-3.5-turbo', Provider: 'openai', Calls: 9, Successes: 9, SuccessRate: 1, TotalCostUSD: 0, AvgLatencyMs: 700, CostPerSuccessUSD: 0 },
  ],
};
// 30 days shows fewer models than 7 days here, so a period change (and a reload that keeps it) is observable.
const spendAll = { d7: spendRows, d30: { rollup: spendRows.rollup.slice(0, 2) }, all: spendRows };
const spendNone = { d7: { rollup: [] }, d30: { rollup: [] }, all: { rollup: [] } };

const computer = { id: atlas.id, name: atlas.name, realmIds: [...atlas.realm_ids], selectedRealm: null };

const chk = { effective: { enabled: true, usable: true, key_ready: true, model: 'hoody-ai/hoody-decide' } };
const jevModels = { models: [{ spec: 'hoody-ai/hoody-decide', display_name: 'Hoody safety checker', key_set: true }, { spec: 'openai/gpt-5-mini', display_name: 'GPT-5 mini', key_set: true }] };

// What a setup terminal printed for a sign-in, as its byte output reads (colour codes included): the page shows the link.
const SIGN_IN_OUTPUT = 'ada@atlas:~$ claude auth login\r\nOpening browser to sign in…\r\nIf the browser didn\'t open, visit: \u001b[34mhttps://claude.com/cai/oauth/authorize?code=true&client_id=00000000-0000-4000-8000-000000000000&response_type=code&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback&scope=user%3Aprofile+user%3Ainference&code_challenge=FixtureChallengeGhIjKlMnOpQrStUvWxYz012345_-&code_challenge_method=S256&state=FixtureStateZyXwVuTsRqPoNmLkJiHgFeDcBa9876_-\u001b[39m\r\nPaste code here if prompted > ';

const terminal = {
  termCaps: done({ ok: true }),
  termRaw: done(SIGN_IN_OUTPUT),
  termSessions: done({ items: [] }),
  termCreate: done({ status: 'ok', terminal_id: '15001', incarnation: 'inc-1' }),
  termWait: done({}),
  termWrite: done({}),
  termDelete: done({}),
};

const writesDone = {
  keyPut: done({ check: 'valid' }),
  keyDelete: done(),
  authTest: done({ check: 'valid' }),
  authDefault: done(),
  oauthStart: done({ job_id: 'job-1', user_code: 'ABCD-1234', verification_uri: 'https://auth.openai.com/codex/device' }),
  oauthCancel: done({ state: 'cancelled' }),
  pkceStart: done({ job_id: 'job-or-1', verification_uri: OR_AUTH }),
  pkceCode: done({ submitted: true }),
  pkceCancel: done({ state: 'cancelled' }),
  signOut: done(),
  customCreate: done({ provider: { id: 'my-endpoint' } }),
  customPatch: done(),
  customDelete: done(),
  agentModel: done(),
  agentEffort: done(),
  acpEnabled: done(),
  acpAgyEnabled: done(),
  acpDefaultPut: done(),
  acpModelPut: done(),
  jevPut: done(),
  ...terminal,
} satisfies FixtureState;

// The account's Hoody AI allowance as the page reads it (data.ts `allowance`): a free server part used, a paid one with a
// lane at its limit, and one with plenty left. One that can't be read: Allowance.test.tsx.
const at = (h: number) => new Date(Date.UTC(2026, 10, 11, h, 0, 0)).toISOString();
const allowance = {
  servers: [
    { id: fixtureWorld.serverNames.helsinki.id, name: fixtureWorld.serverNames.helsinki.displayName, ok: true, lanes: [
      { lane: 'chat', off: false, pct: 30, resets: at(18) }, { lane: 'decisions', off: false, pct: 10, resets: null },
      { lane: 'search', off: false, pct: 0, resets: null }, { lane: 'speech', off: true, pct: null, resets: null },
      { lane: 'transcription', off: false, pct: null, resets: null },
    ] },
    { id: fixtureWorld.serverNames.denver.id, name: fixtureWorld.serverNames.denver.displayName, ok: true, lanes: [
      { lane: 'chat', off: false, pct: 100, resets: at(20) }, { lane: 'decisions', off: false, pct: 80, resets: at(19) },
      { lane: 'search', off: false, pct: 50, resets: null }, { lane: 'speech', off: false, pct: 0, resets: null },
      { lane: 'transcription', off: false, pct: 20, resets: null },
    ] },
    { id: fixtureWorld.serverNames.falkenstein.id, name: fixtureWorld.serverNames.falkenstein.displayName, ok: true, lanes: [
      { lane: 'chat', off: false, pct: 45, resets: at(18) }, { lane: 'decisions', off: false, pct: 5, resets: null },
      { lane: 'search', off: false, pct: 20, resets: null }, { lane: 'speech', off: false, pct: 0, resets: null },
      { lane: 'transcription', off: false, pct: 0, resets: null },
    ] },
  ],
  truncated: false,
};

const base = {
  computer: ok(computer),
  allowance: ok(allowance),
  version: ok(versionBase),
  providers: ok({ providers: providersBase }),
  provider: ok(providerBase),
  auth: ok(authBase),
  models: ok({ models: modelsBase }),
  ready: ok({ models: readyBase }),
  agents: ok(agentsFree),
  bots: ok(botsBase),
  acp: ok(claudeRow({ installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false, login_verified: false, install_hint: 'sudo npm install -g @anthropic-ai/claude-code' })),
  acpDefault: ok({ delegated_agent: '' }),
  jev: ok(chk),
  jevModels: ok(jevModels),
  oauthPoll: ok({ state: 'pending', user_code: 'ABCD-1234', verification_uri: 'https://auth.openai.com/codex/device' }),
  pkcePoll: ok({ state: 'pending', needs_code: true, verification_uri: OR_AUTH }),
  spend: ok(spendAll),
  credit: ok({ aiLive: true, aiRemaining: 4.2 }),
  ...writesDone,
  // The tab's screens on core: Skills, Instructions, Workflows, Loops, TODOs, GitHub accounts, Agents, Pause,
  // Stop, agent features, checked rules and hooks.
  rules: tabRules(),
} satisfies FixtureState;

/** Grok (xAI): offered for a sign-in (null), or signed in with one account, which still holds or has ended. */
/** `more`: as many other providers with a key, so that the accounts stand in a table. */
function withGrok(account: 'ok' | 'ended' | null, more = 0): FixtureState {
  const code = { user_code: 'ABCD-1234', verification_uri: 'https://accounts.x.ai/oauth2/device' };
  const row = prov('xai', 'SpaceXSI', account ? 'ready' : 'needs_key', account ? 'signin' : undefined, { status: { state: account ? 'ready' : 'needs_key', ...(account ? { via: 'signin' } : {}), methods: ['api_key', 'signin'] } });
  const models = [mod('xai/grok-4.6', 'Grok 4.6'), mod('xai/grok-4.6-fast', 'Grok 4.6 Fast')];
  const list = [...providersBase, row, ...listed.slice(0, more).map(([id, name, count]) => prov(id, name, 'ready', 'stored_key', { model_count: count }))];
  return {
    ...base,
    providers: ok({ providers: list }),
    provider: ok({ ...providerBase, xai: { provider: row } }),
    models: ok({ models: [...modelsBase, ...models] }),
    ready: ok({ models: [...readyBase, ...(account ? models : [])] }),
    auth: ok({ ...authBase, xai: { auth: { ready: !!account, api_key_stored: false, oauth_stored: !!account, ...(account ? { default: 'oauth' } : {}), accounts: account ? [{ key: 'a1', id: 'a1', label: 'ada@example.com', active: true, state: account }] : [] } } }),
    ...(account ? { agents: ok({ agents: [{ name: 'general', model: 'xai/grok-4.6', is_configured_default: true }, { name: 'bot', model: '' }] }) } : {}),
    oauthStart: done({ job_id: 'job-x1', ...code }),
    oauthPoll: ok({ state: 'pending', ...code }),
  };
}

/** OpenCode and OpenCode Go under one saved key, as the agent reports it. `more`: as in withGrok. */
function withGoKey(more = 0): FixtureState {
  const row = (id: string, name: string, other: string) => prov(id, name, 'ready', 'stored_key', { status: { state: 'ready', via: 'stored_key', methods: ['api_key'], shares_with: [other] } });
  const pair = [row('opencode', 'OpenCode', 'opencode-go'), row('opencode-go', 'OpenCode Go', 'opencode')];
  const rest = listed.filter(([id]) => !id.startsWith('opencode')).slice(0, more).map(([id, name, count]) => prov(id, name, 'ready', 'stored_key', { model_count: count }));
  return { ...base, providers: ok({ providers: [...providersBase, ...pair, ...rest] }) };
}

/** CoralBricks with a saved key, and its subscription entry beside it; `older`: an agent that does not list that entry yet. */
function withCoral(older = false): FixtureState {
  const row = (id: string, name: string, count: number) => prov(id, name, 'ready', 'stored_key', { model_count: count });
  return { ...base, providers: ok({ providers: [...providersBase, row('coralbricks', 'CoralBricks', 14), ...(older ? [] : [row('coralbricks-subscription', 'CoralBricks Subscription', 4)])] }) };
}

/** getSessionUsage's body for any chat: three calls over two models, totals that add up, no further page. */
function usageAnswer() {
  // Unix seconds; attempt -1 = the call's outcome row (0 and up would be failed attempts: "Not finished · 1 retry").
  const at = Date.UTC(2026, 10, 11, 8, 40, 0) / 1000;
  const call = (id: number, turn: string, model: string, provider: string, inp: number, out: number, cache: number, cost: number, ms: number) => ({
    id, ts: at + id * 60, turn_id: turn, attempt: -1, model, provider, input_tokens: inp, output_tokens: out, cache_read_tokens: cache,
    cache_write_tokens: 0, cost_usd: cost, latency_ms: ms, success: true, kind: 'chat',
  });
  const items = [
    call(1, 't1', 'hoody-ai/hoody-free', 'hoody', 2400, 380, 0, 0, 2100),
    call(2, 't2', 'openai/gpt-5', 'openai', 5200, 910, 3100, 0.0412, 4800),
    call(3, 't3', 'openai/gpt-5', 'openai', 6100, 1250, 4800, 0.0533, 5300),
  ];
  const sum = (k: 'input_tokens' | 'output_tokens' | 'cache_read_tokens' | 'cost_usd') => items.reduce((n, x) => n + x[k], 0);
  const input = sum('input_tokens');
  return {
    items,
    totals: { calls: items.length, input_tokens: input, output_tokens: sum('output_tokens'), cache_read_tokens: sum('cache_read_tokens'), cache_write_tokens: 0, cost_usd: Math.round(sum('cost_usd') * 10000) / 10000, cache_read_pct: Math.round((sum('cache_read_tokens') / input) * 1000) / 10 },
    next_after_id: 3,
    has_more: false,
  };
}

function approvalRules() {
  const modes = new Map<string, { mode: 'default' | 'always'; revision: number }>();
  const sidOf = (r: FixtureRequest) => decodeURIComponent(((r.path.split('?')[0] ?? '').split('/sessions/')[1] ?? '').split('/')[0] ?? '');
  const row = (sid: string) => modes.get(sid) ?? { mode: 'default' as const, revision: 1 };
  const view = (sid: string) => { const m = row(sid); return { mode: m.mode, locked: false, revision: m.revision, yolo: m.mode === 'always' ? false : (fixtureAgentYolo(sid) ?? false) }; };
  return [
    reply(agent.agentRoutes.approval, (r) => (fixtureAgentYolo(sidOf(r)) === null ? answers.refused(404, 'not_found') : answers.ok(view(sidOf(r))))),
    reply(agent.approvalRoutes.setMode, (r) => {
      const sid = sidOf(r), m = row(sid), mode = (r.body as { mode?: unknown } | null)?.mode;
      if (fixtureAgentYolo(sid) === null) return answers.refused(404, 'not_found');
      if (r.ifMatch !== `"${m.revision}"`) return answers.refused(412, 'precondition_failed');
      if (mode !== 'default' && mode !== 'always') return answers.refused(400, 'invalid_request');
      if (mode === 'always' && fixtureAgentYolo(sid)) return answers.refused(409, 'approval_policy_unsatisfiable');
      modes.set(sid, { mode, revision: m.revision + 1 });
      return answers.ok(view(sid));
    }),
  ];
}

/** The core-format rules of the tab's screens and the pane's chat list; `many` gives each Automations list a second page. */
function tabRules(o: { todoSteps?: boolean; skills?: SkillOpts; github?: GitHubOpts; many?: boolean; refuse?: 'pause' | 'resume' | 'read' | 'stop'; instructions?: InstructionsOpts; loopsFail?: boolean | 'refused'; chats?: ChatRuleOpts; memory?: MemoryFixtureOpts; untrustedHooks?: boolean } = {}) {
  const many = { many: o.many };
  // the settings sessions open now, each with its folder: mcpRules opens and closes them, the hooks list reads on them
  const settings: SettingsSessions = new Map();
  return [
    ...skillRules(o.skills), ...instructionsRules(o.instructions), ...memoryRules(o.memory), ...workflowRules(many), ...runRules(), ...loopRules({ ...many, fail: o.loopsFail }), ...todoRules({ ...many, steps: o.todoSteps }), ...githubRules(o.github), ...agentRules(),
    ...safetyRules({ refuse: o.refuse }), ...featureRules(),
    // The checked rules and the hooks of Rules & safety (the hooks list reads on a settings session mcpRules opened).
    ...ruleHookRules(settings, { untrusted: o.untrustedHooks }),
    // The settings session and the MCP servers list read on it (Connections, MCP servers).
    ...mcpRules(settings),
    // The AI pane's chat list.
    ...chatRules(o.chats),
    // An open chat's usage (Details → Usage): a few readable calls on two models, so the Usage tab and its By model
    // table draw with figures in page renders.
    reply(agent.usageRoutes.session, () => answers.ok(usageAnswer())),
    // An open chat's attachment lease, for the sessions the chat list has.
    // Sessions a fixture fake agent made (a chat started on /ai/new with ?askfx / HUB_ASKFX) hold a keep-alive too, so they can send.
    ...attachRules(() => { const world = new Set(chatWorld().sessions.map((x) => x.id)); return { has: (sid: string) => world.has(sid) || fixtureAgentKnows(sid) }; }),
    // The right to answer such a chat's approvals (one that asks every time): this page's, or another window's in ?askfx=approvalElsewhere.
    ...approverFixtures(fixtureAgentKnows, fixtureAgentApprovalsTaken),
    // An open chat's approvals (the composer's chip, Details > Session), as the agent answers them: the mode with its revision,
    // and auto-approve as the fixture fake agent holds it (the chat's own switch writes there). A session no fake agent holds: 404.
    ...approvalRules(),
    ...homeFolderRules(),
    // From a URL… (the composer's add menu): the chat computer's page reader and fetch.
    ...urlRules(),
    // Screenshot of a display (the composer's add menu): the chat computer's displays and its display program's capture.
    ...shotRules(),
    // A folder link's page: its computer in the account's list, and the folder's repository.
    ...folderRules(), ...repoRules({ diffs: () => SAMPLE_DIFFS }), ...prRules(),
  ];
}

/** The page of a computer that was stopped from somewhere else while it was open (chatsStopped): the top bar's list still said
 *  "running" when the chats were refused, and says "stopped" once it is read again. A test gives its own `off` and stops the
 *  computer while the page shows its chats. */
export type StoppedComputer = NonNullable<ChatRuleOpts['off']>;
export function stoppedRules(off: StoppedComputer = { code: 'COMPUTER_STOPPED', listed: 'stopped', late: true }) {
  return [...offRules(off), ...tabRules({ chats: { off } })];
}

/** A realm no fixture login serves (core's fixture world lists other realms). */
export const UNSERVED_REALM = 'abcdefabcdefabcdefabcdef';

/** The chat-attention states' chat list (see the states). */
function attentionChats(o: { gates?: ChatWorld['gates'] } = {}): ChatRuleOpts {
  const world = chatWorld();
  const flags = globalThis as { aiGatesSent?: number; aiAttnIdle?: boolean };
  world.sessions.push({
    id: 'sess-1',
    first_message: 'Build the status page',
    cwd: '/home/ada',
    last_request_at: new Date().toISOString(),
    get state() { return flags.aiAttnIdle ? 'idle' : 'running'; },
  });
  if (o.gates) world.gates = o.gates;
  return {
    world,
    onSend: (r) => {
      if (r.route === chatRoutes.gates || r.route === chatRoutes.gatesHere) flags.aiGatesSent = (flags.aiGatesSent ?? 0) + 1;
    },
  };
}

/** A gate that opens `ms` after each wait on it starts (a thenable: every `await` starts its own timer). */
const afterEachAsk = (ms: number) => ({ then: (open: () => void) => void setTimeout(open, ms) }) as unknown as Promise<void>;

/** How long the loading state's core reads wait. */
const LOADING_MS = 600_000;

/** The loading state: every list read of the tab's screens stays unanswered (ten minutes: a timer's longest safe wait
 *  is far beyond it). */
function loadingRules() {
  const wait = <R,>(body: R) => answers.slow(body, LOADING_MS);
  return [
    reply(skillRoutes.list, wait({ items: [], meta: { total: 0 } })),
    reply(workflowRoutes.list, wait({ items: [] })),
    reply(loopRoutes.loops, wait({ items: [] })),
    reply(todoRoutes.list, wait({ items: [], revision: 0 })),
    reply(githubRoutes.status, wait({ accounts: [] })),
    reply(routes.agents, wait({ items: [] })),
    reply(agent.pauseRoutes.get, wait({ paused: false, since_ms: 0, gen: 1 })),
    reply(chatRoutes.sessions, wait({ items: [], meta: { total: 0 } })),
  ];
}

/** The default skills and 54 more, so the list has a second page (50 a page). */
const manySkills = [
  ...skillSeed(),
  ...Array.from({ length: 54 }, (_, i) => {
    const name = `notes-${String(i + 1).padStart(2, '0')}`;
    return { name, description: 'Write notes for a team.', root_id: 'user', root_dir: '/home/ada/.hoody/skills', rel_dir: name, dir: `/home/ada/.hoody/skills/${name}`, realm: 'global' };
  }),
];

const longName = 'A provider display name that goes on and on to prove that the table row truncates it and keeps every action reachable';
const MANY = ['Mistral', 'Cohere', 'Groq', 'Perplexity', 'DeepSeek', 'Together AI', 'Fireworks', 'Cerebras', 'Replicate', 'Hugging Face', 'Nvidia NIM', 'Ollama Cloud', 'AI21 Labs', 'Moonshot', 'Zhipu', 'Alibaba Qwen', 'Baidu Ernie', 'xAI', 'Reka', 'Lepton', 'Novita', 'SambaNova', 'Hyperbolic', 'Venice'];
const manyProviders = [
  ...providersBase.map((p) => ({ ...p, status: { state: 'ready', via: p.id === 'hoody-ai' ? 'included' : 'stored_key' } })),
  ...MANY.map((n) => prov(n.toLowerCase().replace(/\W+/g, '-'), n, 'ready', 'stored_key')),
];
const slugs = MANY.map((n) => n.toLowerCase().replace(/\W+/g, '-'));
const modelNames = manyNames(60, 7);
const manyModels = [...modelsBase, ...modelNames.map((n, i) => mod(`${slugs[i % slugs.length]}/${n}`, n))];

/** The usual agents and Hoody's ready agent for writing skills. */
const writerRule = reply(routes.agents, () => answers.ok({ items: [...agentSeed(), { name: 'skills-editor', labels: ['core'], provenance: 'shipped default (embedded)', description: 'Write and edit skills.' }] }));

/** The computer's own list of models, for every page that reads it from the agent: Hoody's, and OpenAI's with their thinking levels. */
const LEVELS = ['low', 'medium', 'high'];
const agentModels = modelsBase.map((m) => (m.spec.startsWith('openai/') ? { ...m, efforts: LEVELS } : m));
const agentCatalogue = [
  reply(providers.providerRoutes.providers, () => answers.ok({ providers: listedRows([], []) })),
  reply(providers.providerRoutes.models, (r) => answers.ok({ models: r.query.ready === 'true' ? agentModels.slice(0, 4).filter((m) => m.spec !== providers.DECIDE) : [...agentModels, ...otherModels([])] })),
];

/** Claude and Google signed in, with what is left on the Google plan, as the agent reports it. */
const plansAnswer = {
  status: 'ok',
  claude_code: { models: [{ id: 'claude-opus-5-6', label: 'Opus 5.6' }, { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6' }, { id: 'claude-haiku-5-5', label: 'Haiku 5.5' }], efforts: LEVELS },
  report: { agents: [claudeRow().report.agents[0], { ...googleRow, installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, login_verified: true }] },
  antigravity: {
    models: [{ id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }, { id: 'gemini-3-flash', display_name: 'Gemini 3 Flash' }], efforts: ['low', 'medium', 'high'], tier: 'Google AI Pro', importable: false,
    quota: [{ pool: 'Gemini', window: 'five_hour', remaining_pct: 64, resets_at: '2026-12-29T18:00:00Z' }, { pool: 'Gemini', window: 'weekly', remaining_pct: 82, resets_at: '2027-01-03T09:00:00Z' }],
  },
};
/** The same answer for the page's own read (`acp`) and for every other place that asks the agent: signed in here is signed in everywhere. */
const plansWithLimits = reply(routes.acp, () => answers.ok(plansAnswer));
const signedInPlans = { acp: ok(plansAnswer) };

/** The sample whose chats run on a model with thinking levels (?fx=levels): a level picked there is kept, and read back. */
const levelAgents: Record<string, unknown>[] = agentSeed().map((a) => (a.name === 'general' ? { ...a, model: 'openai/gpt-5', effort: 'medium' } : a));
const levelRules = [
  reply(routes.modelOfTwo, (r) => answers.ok({ model: agentModels.find((m) => m.spec === decodeURIComponent((r.path.split('?')[0] ?? '').split('/models/')[1] ?? '')) ?? agentModels[0] })),
  reply(routes.agents, () => answers.ok({ items: levelAgents })),
  reply(routes.agentEffort, (r) => {
    const name = decodeURIComponent((r.path.split('/agents/')[1] ?? '').split('/')[0] ?? '');
    const row = levelAgents.find((a) => a.name === name);
    if (!row) return answers.refused(404, 'not_found');
    row.effort = (r.body as { effort?: string }).effort ?? '';
    return answers.ok({ status: 'ok' });
  }),
];

/** A sample whose chats start on a plan (?fx=claudeLevels, ?fx=googleDefault): which plan it is, its model and its level are kept as they
 *  are sent, and read back. `sent`: every model and level that was sent, for the tests. */
const keptPlan = (on: 'claude' | 'antigravity', model: string) => {
  const of: Record<string, { model: string; effort: string }> = { claude: { model: '', effort: '' }, antigravity: { model: '', effort: '' }, [on]: { model, effort: '' } };
  let now: string = on;
  const sent: unknown[][] = [];
  const said = () => ({ delegated_agent: now, ...(of[now] ?? { model: '', effort: '' }) });
  return {
    sent, said,
    put: done({ keepPlan: (agent: string, to: string, effort: string) => { sent.push([agent, to, effort]); of[agent] = { model: to, effort }; } }),
    pick: done({ keepDefault: (agent: string) => { now = agent; } }),
    // The other places that ask the agent which plan is the default (New chat, the menu).
    rules: [reply(routes.acpDefault, () => answers.ok(said()))],
  };
};
/** Nobody is signed in to Claude yet, and the sign-in can be walked to its end (?fx=claudeSignedOut): the made-up terminal prints the link,
 *  waits for a code and takes any. From then on the computer reads signed in, for the page and for everything else that asks. */
const claudeSignIn = () => {
  let signedIn = false;
  let on = false;
  let shown = '';
  let made: string | null = null;
  const reset = () => { signedIn = false; on = false; shown = ''; made = null; };
  const said = () => claudeRow(signedIn ? { enabled: on, startable: on } : { logged_in: 'logged_out', login_verified: false, enabled: on, startable: false, login_hint: 'claude auth login' });
  return {
    said, reset,
    rules: [
      reply(routes.acp, () => answers.ok(said())),
      reply(plan.planRoutes.acpEnabled, () => { on = true; return answers.ok({ status: 'ok' }); }),
      reply(plan.planRoutes.termCaps, () => answers.ok({ ok: true })),
      // Its screen counts as open at once, so the command goes in without the wait for one.
      reply(plan.planRoutes.termSessions, () => answers.ok(made === null ? [] : [{ terminal_id: made, client_count: 1, cols: 100, rows: 30 }])),
      reply(plan.planRoutes.termCreate, (r) => { shown = 'ada@atlas:~$ '; made = String((r.body as { terminal_id: number }).terminal_id); return answers.ok({ status: 'ok', terminal_id: made, incarnation: 'inc-1' }); }),
      reply(plan.planRoutes.termWait, () => answers.ok({ status: 'ok' })),
      reply(plan.planRoutes.termWrite, (r) => {
        const { input } = r.body as { input: string };
        if (input.includes('auth login')) shown = SIGN_IN_OUTPUT;
        else if (input.trim() !== '' && shown === SIGN_IN_OUTPUT) { signedIn = true; shown += '\r\nLogin successful.\r\nada@atlas:~$ '; }
        return answers.ok({ status: 'ok' });
      }),
      reply(plan.planRoutes.termRaw, () => answers.text(shown)),
      reply(plan.planRoutes.termDelete, () => { made = null; return answers.ok({ status: 'ok' }); }),
    ],
  };
};
const signInWalk = claudeSignIn();
/** A new session starts: nobody is signed in again, and no chat has moved yet. */
export function resetFixtureServer(): void { signInWalk.reset(); resetChatDoings(); }
export const samplePlans = { claude: keptPlan('claude', 'claude-opus-5-6'), google: keptPlan('antigravity', 'gemini-3-pro') };

export default defineFixtures({
  default: 'default',
  states: {
    buyer: { ...base, computer: ok(null), allowance: ok({ servers: [], truncated: false }), credit: ok({ aiLive: true, aiRemaining: 0 }), rules: [...buyerFixtures('buyer'), ...tabRules()] },
    eligible: { ...base, computer: ok(null), allowance: ok({ servers: [], truncated: false }), credit: ok({ aiLive: true, aiRemaining: 0 }), rules: [...buyerFixtures('eligible'), ...tabRules()] },
    inLine: { ...base, computer: ok(null), allowance: ok({ servers: [], truncated: false }), credit: ok({ aiLive: true, aiRemaining: 0 }), rules: [...buyerFixtures('inLine'), ...tabRules()] },
    availabilityUnread: { ...base, computer: ok(null), allowance: ok({ servers: [], truncated: false }), credit: ok({ aiLive: true, aiRemaining: 0 }), rules: [...buyerFixtures('availabilityUnread'), ...tabRules()] },
    emptyAgents: { ...base, rules: [...agentRules({ empty: true }), ...tabRules()] },
    agentCreateUnavailable: { ...base, rules: [...agentRules({ empty: true, createUnavailable: true }), ...tabRules()] },
    default: { ...base, ...signedInPlans, ...allProviders(), rules: [...lifecycleFixtures.atlas, plansWithLimits, ...agentCatalogue, ...tabRules({ chats: { world: wholeWorld() } })] },
    // What nobody has looked at yet: a chat here, the Bots in the Bots page's state of this name.
    newMessages: { ...base, ...signedInPlans, ...allProviders(), rules: unseenChats((world) => [...lifecycleFixtures.atlas, plansWithLimits, ...agentCatalogue, ...tabRules({ chats: { world } })]) },
    // Three ChatGPT accounts are signed in on the computer.
    severalAccounts: {
      ...base, ...signedInPlans, ...allProviders(),
      providers: ok({ providers: [providersBase[0], prov('openai', 'OpenAI', 'ready', 'signin'), ...providersBase.slice(2)] }),
      auth: ok({ ...authBase, openai: { auth: { ready: true, api_key_stored: false, oauth_stored: true, default: 'oauth', accounts: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] } } }),
      rules: [...lifecycleFixtures.atlas, plansWithLimits, ...agentCatalogue, ...tabRules({ chats: { world: wholeWorld() } })],
    },
    // Several Bots with many agents at once: 30, 12 and 200 (the Bots page has the same sample).
    manyAgents: { ...base, ...signedInPlans, ...allProviders(), rules: [...lifecycleFixtures.atlas, plansWithLimits, ...agentCatalogue, ...tabRules({ chats: { world: manyAgentsWorld() } })] },
    // Models & keys with other providers connected, and an endpoint of the person's own that has no key yet.
    providers: { ...base, ...signedInPlans, ...allProviders(['deepseek', 'groq'], [endpointProv]), rules: [...lifecycleFixtures.atlas, plansWithLimits, ...agentCatalogue, ...tabRules({ chats: { world: wholeWorld() } })] },
    levels: {
      ...base,
      acp: ok(claudeRow()),
      get agents() { return ok({ items: levelAgents.map((a) => ({ ...a })) }); },
      agentModel: done({ keepModel: (name: string, model: string) => { for (const a of levelAgents) if (a.name === name) a.model = model; } }),
      rules: [...levelRules, ...lifecycleFixtures.atlas, ...agentCatalogue, ...tabRules({ chats: { world: wholeWorld() } })],
    },
    // Rules & hooks: the hooks were changed outside the Hub and wait for the person's trust.
    hooksTrust: { ...base, rules: tabRules({ untrustedHooks: true }) },
    empty: {
      ...base,
      providers: ok({ providers: [providersBase[0]] }),
      provider: ok({ 'hoody-ai': providerBase['hoody-ai'] }),
      models: ok({ models: modelsBase.slice(0, 2) }),
      ready: ok({ models: readyBase.slice(0, 2) }),
      auth: ok({ 'hoody-ai': authBase['hoody-ai'] }),
      bots: ok({ items: [] }),
      spend: ok(spendNone),
      credit: err('not_found'),
      allowance: ok({ servers: [], truncated: false }),
    },
    loading: {
      ...(Object.fromEntries(Object.keys(base).filter((k) => k !== 'rules').map((k) => [k, { pending: true } as QueryAnswer])) as FixtureState),
      rules: loadingRules(),
    },
    error: {
      ...base,
      computer: ok(computer),
      version: err('server'),
      providers: err('server'),
      models: err('server'),
      ready: err('server'),
      auth: err('server'),
      agents: err('server'),
      bots: err('server'),
      acp: err('server'),
      acpDefault: err('server'),
      jev: err('server'),
      jevModels: err('server'),
      spend: err('server'),
      credit: err('server'),
      allowance: err('server'),
    },
    // Hoody AI of atlas's own server is used up for three more hours (with ?askfx=chatHoodyOut a chat that met it).
    hoodyOut: { ...base, allowance: ok({ servers: [{ id: atlas.server_id, name: atlas.server_display_name, ok: true, lanes: [{ lane: 'chat', off: false, pct: 100, resets: new Date(Date.now() + 3 * 3_600_000).toISOString() }] }], truncated: false }) },
    // The agent's platform login is gone (restriction_unknown on its session lists): the chat list offers the sign-in.
    chatsSignedOut: { ...base, rules: tabRules({ chats: { signedOut: { on: true } } }) },
    // The same refusal from an older agent, which does not say why: nobody knows whether it is signed out.
    chatsSignInUnsure: { ...base, rules: tabRules({ chats: { signedOut: { on: true, cause: null } } }) },
    // The agent could not ask Hoody: a failed read with Try again, no sign-in.
    chatsHoodyAway: { ...base, rules: tabRules({ chats: { signedOut: { on: true, cause: 'platform_unavailable' } } }) },
    // The top bar's computer is stopped: the proxy answers for its agent (503 COMPUTER_STOPPED), until its Start.
    chatsStopped: { ...base, rules: stoppedRules() },
    // Rules & safety: the agent refuses every Pause (from running) or Resume (from paused).
    pauseRefused: { ...base, rules: tabRules({ refuse: 'pause' }) },
    resumeRefused: { ...base, rules: tabRules({ refuse: 'resume' }) },
    // The pause read fails: the pane foot and Rules & safety show "Pause state unknown" with Try again.
    pauseUnread: { ...base, rules: tabRules({ refuse: 'read' }) },
    // Instructions: every save meets another writer's change, or its answer is lost.
    instructionsConflict: { ...base, rules: tabRules({ instructions: { save: 'conflict' } }) },
    instructionsLost: { ...base, rules: tabRules({ instructions: { save: 'lost' } }) },
    // Connections: each device-flow poll answers 2.5 s after it is asked, so the code and the GitHub link stay on screen
    // long enough to be read (and seen by a spec on a busy machine) before "Linked as".
    githubSlowLink: { ...base, rules: tabRules({ github: { pollGate: afterEachAsk(2_500) } }) },
    partial: { ...base, acp: err('not_found'), acpDefault: err('server'), jev: err('server'), spend: err('server'), bots: err('network') },
    needsKey: {
      ...base,
      agents: ok({ agents: [{ name: 'general', model: 'anthropic/claude-sonnet', is_configured_default: true }, { name: 'bot', model: '' }] }),
    },
    pending: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, 'outcome' in v ? pend() : v])) as FixtureState,
    failed: {
      ...base,
      keyPut: sent(fail('api_key_refused')),
      keyDelete: fail('store_failed'),
      authTest: fail('credential_not_stored'),
      oauthStart: fail('oauth_unsupported'),
      pkceStart: fail('oauth_unsupported'),
      customCreate: fail('provider_exists'),
      agentModel: fail('model_unavailable', { details: { reason: 'no_credentials' } }),
      agentEffort: fail('bad_request'),
      acpEnabled: fail('forbidden'),
      jevPut: fail('forbidden'),
    },
    limited: {
      ...base,
      ...Object.fromEntries(Object.entries(writesDone).map(([k]) => [k, fail('forbidden')])),
    },
    long: {
      ...base,
      providers: ok({ providers: [providersBase[0], prov('openai', longName, 'ready', 'stored_key'), prov('custom-long', longName, 'ready', 'stored_key', { custom: true })] }),
      models: ok({ models: [...modelsBase, mod('openai/long', longName)] }),
      agents: ok({ agents: [{ name: 'general', model: 'openai/long', is_configured_default: true }, { name: 'bot', model: '' }] }),
    },
    many: {
      ...base,
      providers: ok({ providers: manyProviders }),
      models: ok({ models: manyModels }),
      ready: ok({ models: manyModels }),
      bots: ok({ items: manyNames(40, 3).map((n, i) => ({ id: `b${i}`, name: n, model: i % 3 ? `${slugs[i % slugs.length]}/${modelNames[i % modelNames.length]}` : '', realm: 'global' })) }),
    },
    claude: {
      ...base,
      acp: ok(claudeRow()),
      acpDefault: ok({ delegated_agent: 'claude' }),
    },
    // Claude is the default with one of its models, on an agent that says which (GET /acp/default's model).
    claudeDefault: {
      ...base,
      acp: ok({ ...claudeRow(), claude_code: { models: [{ id: 'claude-opus-5-6', label: 'Opus 5.6' }, { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6' }], efforts: ['low', 'high'] } }),
      acpDefault: ok({ delegated_agent: 'claude', model: 'claude-opus-5-6', effort: '' }),
    },
    // Google's plan is the default, beside a signed-in Claude: the sentence about Hoody Free has to be right with it too.
    googleDefault: { ...base, ...signedInPlans, get acpDefault() { return ok(samplePlans.google.said()); }, acpModelPut: samplePlans.google.put, acpDefaultPut: samplePlans.google.pick, rules: [...samplePlans.google.rules, ...lifecycleFixtures.atlas, plansWithLimits, ...agentCatalogue, ...tabRules({ chats: { world: wholeWorld() } })] },
    claudeLevels: { ...base, ...signedInPlans, get acpDefault() { return ok(samplePlans.claude.said()); }, acpModelPut: samplePlans.claude.put, acpDefaultPut: samplePlans.claude.pick, rules: [...samplePlans.claude.rules, ...lifecycleFixtures.atlas, plansWithLimits, ...agentCatalogue, ...tabRules({ chats: { world: wholeWorld() } })] },
    // As above, with nobody signed in to Claude yet: the sign-in stands in the model list's place.
    claudeDefaultOut: {
      ...base,
      acp: ok(claudeRow({ logged_in: 'logged_out', login_verified: false, startable: false, login_hint: 'claude auth login' })),
      acpDefault: ok({ delegated_agent: '', model: '', effort: '' }),
    },
    // Claude Code's read answers late, and says the agent has no Claude Code: a connect drawer opened at Anthropic before
    // it lands opens on the plan, then falls back to the key step.
    claudeLate: { ...base, acp: { data: { status: 'ok', report: { agents: [] } }, delayMs: 2500 } },
    claudeSignedOut: { ...base, get acp() { return ok(signInWalk.said()); }, rules: [...signInWalk.rules, ...tabRules()] },
    // The same, on a terminal whose output shows no sign-in link (the page says so and keeps the terminal as the way).
    claudeNoLink: { ...base, acp: ok(claudeRow({ logged_in: 'logged_out', login_verified: false, startable: false, login_hint: 'claude auth login' })), termRaw: done('ada@atlas:~$ claude auth login\r\n') },
    // The agent already shows what the read-back looks for: a model pick, a stored key, a signed-out account.
    echo: {
      ...base,
      agentModel: pend(),
      agentEffort: pend(),
      agents: ok({ agents: [{ name: 'general', model: 'openai/gpt-5', is_configured_default: true }, { name: 'bot', model: '' }] }),
      keyPut: pend(),
      keyDelete: pend(),
    },
    // An account whose key was set outside Hoody: the longest "How it connects" label.
    external: {
      ...base,
      providers: ok({ providers: providersBase.map((p) => (p.id === 'anthropic' ? prov('anthropic', 'Anthropic', 'ready', 'external_key') : p)) }),
    },
    // Grok: its sign-in offered, signed in (the default model is one of its), and signed in with an account that has ended.
    grok: withGrok(null),
    grokIn: withGrok('ok'),
    grokEnded: withGrok('ended'),
    grokEndedMany: withGrok('ended', 9),
    // OpenCode and OpenCode Go under one saved key, as tiles and in the table.
    goKey: withGoKey(),
    goKeyMany: withGoKey(9),
    // CoralBricks and its subscription, each with a key of its own; and an agent that does not list the subscription yet.
    coral: withCoral(),
    coralOlder: withCoral(true),
    endpointKey: { ...base, ...withEndpoint('rev-fixture-1') },
    // The revision read never answers while the shot is taken (an hour).
    endpointReading: { ...base, ...withEndpoint('rev-fixture-1', 3_600_000) },
    endpointReadFailed: { ...base, ...withEndpoint(null) },
    endpointChanged: { ...base, ...withEndpoint('rev-fixture-1'), keyPut: sent(fail('definition_changed')) },
    realms: { ...base, computer: ok({ ...computer, realmIds: [REALM_A, REALM_B], selectedRealm: REALM_A }) },
    // Two realms and none chosen: the per-realm reads cannot run, and the page asks for a realm instead of waiting.
    noRealm: { ...base, computer: ok({ ...computer, realmIds: [REALM_A, REALM_B], selectedRealm: null }) },
    // Knowledge → Skills: a switch whose answer is lost (it may have gone through), and a list with a second page.
    skillsLost: { ...base, rules: tabRules({ skills: { lost: true } }) },
    skillsMany: { ...base, rules: tabRules({ skills: { seed: manySkills } }) },
    // Skills with trust: the list and the trust change share one store per computer, so a grant shows in the next list.
    skillsTrust: { ...base, rules: [...trustRules(), ...tabRules()] },
    // The computer lists the ready agent that writes skills (the third way of "Add a skill"); the second has no skill yet.
    skillsWriter: { ...base, rules: [writerRule, ...tabRules()] },
    skillsEmpty: { ...base, rules: [writerRule, ...tabRules({ skills: { seed: [] } })] },
    // Automations lists past one page; a GitHub login whose answer is lost.
    autoMany: { ...base, rules: tabRules({ many: true }) },
    // The loops listing cannot be read (its error view keeps the FAQ link).
    loopsFailed: { ...base, rules: tabRules({ loopsFail: true }) },
    // The agent answered the loops listing and refused it: never "did not answer".
    loopsRefused: { ...base, rules: tabRules({ loopsFail: 'refused' }) },
    // A TODO whose single steps wait for a yes, with why.
    todoSteps: { ...base, rules: tabRules({ todoSteps: true }) },
    githubLost: { ...base, rules: tabRules({ github: { login: 'lost' } }) },
    catalogue7k: {
      ...base,
      get providers() { return parts7k().providers; },
      get models() { return parts7k().models; },
      get ready() { return parts7k().ready; },
    },
    readyLost: { ...base, ready: err('server') },
    // Chat attention (shell observer, core/chat-attention.ts): every GET /gates sent is counted in the page
    // (globalThis.aiGatesSent), and the first chat a page starts on the scripted agent (`sess-1`) is listed running until
    // globalThis.aiAttnIdle is set, then idle.
    attention: { ...base, rules: tabRules({ chats: attentionChats() }) },
    // As `attention`, with GET /changes down: the list falls back to its 30 s re-read (the observer's tick must stay the
    // only GET /gates page-1 timer).
    attentionFeedDown: { ...base, rules: tabRules({ chats: { ...attentionChats(), feedDown: true } }) },
    // The only gate waits in a realm this login does not serve.
    attentionUnserved: { ...base, rules: tabRules({ chats: attentionChats({ gates: [{ session_id: 's-wait', realm: UNSERVED_REALM }] }) }) },
    // Knowledge → Memory while the realm's memory host is being chosen and its store cannot be read.
    memoryDown: { ...base, rules: tabRules({ memory: { down: true } }) },
    // The agent on atlas reports its home folder and no chat has run in a folder yet: a new TODO's folder starts on the
    // home folder by its path, and a chat's "Another folder…" lists under it and Browse opens there. Copying Claude's settings
    // answers here too: every computer holds the same two files.
    folderHome: { ...base, rules: [
      ...transferRules({ world: Object.fromEntries(fixtureWorld.computers.map((c) => [c.id, { files: { 'notes.txt': 'Buy a domain', '.claude/settings.json': '{}' } }])) }),
      ...tabRules({ chats: { world: { ...chatWorld(), cwds: [], home: '/home/ada' } } }),
    ] },
    // All computers (All realms): borealis and granite hold their own chats in the Acme client realm, one of borealis's
    // waiting on an approval; opening one reads it on its own computer while the top bar keeps atlas.
    allComputers: { ...base, ...allProviders(), rules: tabRules({ chats: { world: allComputersWorld(), computersOnly: fixtureWorld.computers.map((c) => c.name) } }) },
    // Personal chosen, and an approval waits on borealis in the Acme client realm: counted, named and opened there.
    otherRealm: { ...base, ...allProviders(), rules: tabRules({ chats: { world: otherRealmWorld(), computersOnly: fixtureWorld.computers.map((c) => c.name), wholeAccount: true } }) },
    // The same, and borealis gives no answer to Stop everything until it is asked again.
    stopSilent: { ...base, rules: tabRules({ refuse: 'stop', chats: { world: allComputersWorld(), computersOnly: fixtureWorld.computers.map((c) => c.name) } }) },
    // 200 chats; the 60 computers they run on are the Computers page's state of the same name.
    crowd: { ...base, rules: tabRules({ chats: { world: crowdWorld() } }) },
    // About 500 computers, 13 of which can't be read, and three Bots of one name; the computers are the Computers page's state of that name.
    hundreds: { ...base, ...allProviders(), rules: [...crowdedRules(), ...tabRules({ chats: { world: crowdedWorld() } })] },
  },
});

/** Where the terminal page gate draws a state that the chat list does not show (goldens.ts StateOpen): the agents states
 *  on Agents, the home folder in a new TODO's folder field, a loops list that cannot be read on Loops. These screens are
 *  lazy views of the tab: each waits for its text. */
export const stateOpens: Readonly<Record<string, StateOpen>> = {
  emptyAgents: { path: '/agents', waitForText: 'No roles yet' },
  agentCreateUnavailable: { path: '/agents', waitForText: 'No roles yet' },
  folderHome: { path: '/auto/todos?new=1', waitForText: 'Home folder (/home/ada)' },
  loopsFailed: { path: '/auto/loops', waitForText: 'The service is unavailable right now.' },
  todoSteps: { path: '/auto/todos?tab=waiting&sel=global%2Ftodo_1', waitForText: 'This step can let somebody else reach' },
  loopsRefused: { path: '/auto/loops', waitForText: 'access settings keep the Hub out' },
  allComputers: { realm: 'all' },
  // The computer list is read again after the refusal: the top bar's dot is the stopped one from then on.
  chatsStopped: { waitForText: '○ atlas' },
};
