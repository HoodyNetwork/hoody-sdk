// Fake agent answers for the AI pane's chat list, shaped as the agent answers them: GET /sessions (paged:
// newest started first, or most recently active first with order=last_active; meta.total; rows carry state,
// pending_gate and origin unless the world is an older agent's), GET /gates (≤ 100 a page, meta.omitted), GET /sessions/{id} and /state, GET
// /sessions/cwds, GET /changes (scope + topic tokens) and GET /changes/stream (its snapshot frame), GET /bots and
// /bots/{id}/delegates, and GET /pause. The world is atlas's (the top-bar computer); another computer lists only
// its `elsewhere` chats, with no gates and no Bots.
import { agent, answers, botsListRoute, chatSeenRoute, computerLifecycleRoute, containersRoute, crowdedChiefs, crowdedSignedOut, crowdedSilent, fixtureAgentDoing, fixtureAgentKnows, fixtureAgentPicture, fixtureAgentStop, onFixtureAgentDoing, fixtureStarts, fixtureWorld, installFixtureChats, manyComputers, queryClient, realmsView, reply, type FixtureAnswer, type FixtureChatSeed, type FixtureRequest, type FixtureRule } from '@core';
import { sessionImageRoute } from '@kit';
import { chatRoutes } from './data';
import { crewCounts, SAMPLE_CREWS } from './sampleAgents';
import { madeOnWire, sampleMade } from './sampleMade';
import { sampleAnswered, sampleStopped, sampleTaskStops, sampleWrittenTo } from './sampleStops';

/** The moment the samples count back from: one for all pages, so a chat that two of them list has one time. It is taken in a fixture
 *  file, where the terminal tests hold their own clock (scripts/term/sample-clock.ts goes by the file's name). */
export const SAMPLE_NOW = Date.now();
const NOW = SAMPLE_NOW;
const MIN = 60_000;
const iso = (t: number) => new Date(t).toISOString();
const PERSONAL = fixtureWorld.realms[0]!.id;

export interface ChatFixture {
  card_status?: 'waiting' | 'not_decided';
  /** Its last turn that ended, and whether nobody has seen it (agent capability chat_unseen). */
  last_turn?: { turn_id: string; ended_at: string; outcome: string };
  unseen?: true;
  id: string;
  realm?: string;
  name?: string;
  first_message?: string;
  agent?: string;
  cwd?: string;
  started_at?: string;
  last_request_at?: string;
  backend_kind?: 'acp';
  /** The chat's model, and for a chat on a person's plan (`backend_kind`) which plan and its own model id. */
  model?: string;
  delegated_agent?: 'claude' | 'antigravity';
  delegated_model?: string;
  /** The thinking level set for this chat (none: the model's own setting). */
  effort?: string;
  /** The state a state read answers, and a current agent's row carries (default idle). */
  state?: string;
  /** The chat's own automatic-review layer (none: the agent's default, off). */
  review?: agent.AutoReviewLayer;
}

export interface GateFixture {
  session_id: string;
  realm?: string;
  agent?: string;
}

export interface ChatWorld {
  sessions: ChatFixture[];
  gates: GateFixture[];
  /** Gates a page leaves out (meta.omitted on page 1). */
  omitted?: number;
  /** `unlisted`: GET /bots leaves the Bot out (its rows still name it in their origin). `says`: more of its row there. */
  bots: Array<{ id: string; uid?: string; name: string; realm?: string; session_id?: string; delegates?: string[]; unlisted?: boolean; says?: Record<string, unknown> }>;
  cwds: string[];
  /** The agent's home folder, answered with GET /sessions/cwds (`home`); absent: the answer names none. */
  home?: string;
  /** An older agent: rows carry no state, pending_gate or origin, and paged reads ignore `order`. */
  older?: boolean;
  /** The change tokens; a test moves one to see the list re-read. */
  tokens: Record<string, string>;
  scope: string;
  /** Other computers' chats, by container id; a computer missing here lists none. Without it every computer
   *  reads this world. */
  elsewhere?: Record<string, ChatFixture[]>;
  /** With `elsewhere`: the gates other computers list, by container id (none: no gates). */
  elsewhereGates?: Record<string, GateFixture[]>;
  /** With `elsewhere`: the Bots other computers list, by container id (none: no Bots). */
  elsewhereBots?: Record<string, ChatWorld['bots']>;
  /** Chats no session page lists that their own GET /sessions/{id} still answers (a waiting chat read by
   *  itself is the only way to them). */
  unlisted?: ChatFixture[];
}

/** A chat whose one message was sent with pictures (reached by its own address; no list shows it): one the agent still serves
 *  (FIXTURE_PICTURE answers it), one it no longer has (404) and one it cannot serve (no id). */
export const PICTURES_CHAT = 's-pictures';
export const FIXTURE_PICTURE_ID = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
const GONE_PICTURE_ID = 'a'.repeat(64);
/** A PNG, 96 x 64. */
const FIXTURE_PICTURE = 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAIAAABqVuVZAAAAhklEQVR42u3asQ0AIAwDsH7EabzLCUysrDzRAUWWckDqMWqNuVqyz23Jb30KECBAgAABAgQIECBAgAABAgQoDCj1sK4+gAABAgQIECBAgAABAgQIECBAaUAGM4siIECAAAECBAgQIECAAAECBMh/kMHMoggIECBAgAABAgQIECBAgAABigV6begm/styGvQAAAAASUVORK5CYII=';
const picturesChat = (): ChatFixture & { pictures: NonNullable<FixtureChatSeed['pictures']> } => ({
  id: PICTURES_CHAT, first_message: 'Make the sign-up banner look like this draft, not like the old one.', cwd: '/home/ada/projects/my-app', last_request_at: iso(NOW - 50 * MIN),
  pictures: [{ name: 'banner-draft.png', id: FIXTURE_PICTURE_ID, media: 'image/png', bytes: 191 }, { name: 'old-banner.png', id: GONE_PICTURE_ID, media: 'image/png' }, { name: 'logo.bmp' }],
});

/** Where the sample projects are, and what their chats run on (none named: Hoody Free). */
const WORK = '/home/ada/projects';
const CLAUDE = { backend_kind: 'acp', delegated_agent: 'claude', delegated_model: 'claude-opus-5-6' } as const;
const GOOGLE = { backend_kind: 'acp', delegated_agent: 'antigravity', delegated_model: 'gemini-3-pro' } as const;
const CODEX = 'openai/gpt-5';
/** What was written later in some of the chats, after the first message. */
const SAMPLE_SAID: Readonly<Record<string, readonly string[]>> = {
  'c-done': ['Run the tests again and commit when they pass'],
  'w-release': ['Shorter, and put the breaking changes first'],
};

/** The default world: today's and older chats on atlas, one waiting for you, a Bot delegate, a Claude Code chat, the
 *  Bot's own session and a draft (both never listed). */
export function chatWorld(): ChatWorld {
  const bot = fixtureWorld.bots[0]!.name;
  return {
    sessions: [
      { id: 's-today', first_message: 'Fix the failing sign-up tests\nmore', cwd: '/home/ada/projects/my-app', last_request_at: iso(NOW - 2 * MIN), state: 'running' },
      { id: 's-claude', first_message: 'Review the release notes', cwd: '/home/ada', backend_kind: 'acp', last_request_at: iso(NOW - 3 * 60 * MIN) },
      { id: 's-wait', name: 'Deploy the staging site', first_message: 'deploy', cwd: '/home/ada/projects/my-app', last_request_at: iso(NOW - 40 * 24 * 60 * MIN) },
      { id: 's-delegate', first_message: 'Answer the support ticket', cwd: '/home/ada', last_request_at: iso(NOW - 26 * 60 * MIN) },
      { id: 's-old', first_message: 'Plan the backup job', cwd: '/home/ada', last_request_at: iso(NOW - 30 * 24 * 60 * MIN) },
      { id: 's-bot', first_message: 'bot work', agent: 'bot', cwd: '/home/ada', last_request_at: iso(NOW - MIN) },
      { id: 's-botown', first_message: 'bot own session', cwd: '/home/ada', last_request_at: iso(NOW - MIN) },
      { id: 's-draft', cwd: '/home/ada', started_at: iso(NOW - MIN) },
      // The rich conversations: what each holds is in ask/fake.chats.json, under the same id (c-names: ask/fake.names.json).
      { id: 'c-names', name: 'Sample text for the Welcome note', first_message: 'Add some text and samples.', cwd: '/home/ada', last_request_at: iso(NOW - MIN), model: CODEX, effort: 'medium' },
      { id: 'c-running', name: 'Make sync survive a lost connection', first_message: 'The sync engine loses edits when the laptop goes to sleep. Find out why.', cwd: `${WORK}/tidewire`, last_request_at: iso(NOW - 3 * MIN), state: 'running', ...CLAUDE, effort: 'high' },
      { id: 'c-agents', name: 'Get the 2.0 docs site ready', first_message: 'Get the 2.0 docs site ready today.', cwd: `${WORK}/tidewire-docs`, last_request_at: iso(NOW - 11 * MIN), state: 'running', ...CLAUDE, effort: 'high' },
      { id: 'c-approve', name: 'Find out why the game server stutters', first_message: 'The game server stutters with 60 players.', cwd: `${WORK}/skyhold`, last_request_at: iso(NOW - 6 * MIN), ...GOOGLE, effort: 'medium' },
      { id: 'c-done', name: 'Offline mode for the relay CLI', first_message: 'Add an offline mode to the relay CLI', cwd: `${WORK}/relay-cli`, last_request_at: iso(NOW - 48 * MIN), model: CODEX, effort: 'medium' },
      { id: 'c-limit', name: 'Move auth into its own package', first_message: 'Move the auth code out of the web app into its own package.', cwd: `${WORK}/tidewire`, last_request_at: iso(NOW - 95 * MIN), ...CLAUDE, effort: 'high' },
      { id: 'c-failed', name: 'Publish a preview of the docs site', first_message: 'Publish a preview of the docs site.', cwd: `${WORK}/tidewire-docs`, last_request_at: iso(NOW - 4 * 60 * MIN),
        // Its reviewer is a model whose provider was disconnected since.
        review: { enabled: true, reviewer_model: 'openai/gpt-5' } },
      { id: 'c-long', name: 'Skyhold, from first line to 1.0', first_message: 'Start a small multiplayer game server.', cwd: `${WORK}/skyhold`, last_request_at: iso(NOW - 22 * 60 * MIN), model: CODEX },
      { id: 'c-rooms', name: 'Database change for shared rooms', first_message: 'Write the database change for shared rooms.', cwd: `${WORK}/tidewire`, last_request_at: iso(NOW - 28 * 60 * MIN), ...GOOGLE },
      { id: 'c-leak', first_message: 'Why does the worker need more memory every hour?', cwd: `${WORK}/relay-cli`, last_request_at: iso(NOW - 3 * 24 * 60 * MIN) },
      { id: 'c-theme', name: 'Dark theme for the docs site', first_message: 'Give the docs site a dark theme that follows the system.', cwd: `${WORK}/tidewire-docs`, last_request_at: iso(NOW - 6 * 24 * 60 * MIN), ...CLAUDE, effort: 'high' },
      // The one that works in the browser of the page Browsers (ask/fake.browsers.json, pages/browsers/agent/workers.ts).
      { id: 'w-release', name: 'Release notes for 2.4.0', first_message: 'Write the release notes for 2.4.0 on GitHub.', cwd: '/home/ada', last_request_at: iso(NOW - 4 * MIN), state: 'running', ...CLAUDE, effort: 'medium' },
    ],
    gates: [{ session_id: 's-wait' }, { session_id: 'c-approve' }],
    bots: [{ id: bot, name: bot, session_id: 's-botown', delegates: ['s-delegate'] }],
    cwds: ['/home/ada/projects/my-app', '/home/ada'],
    tokens: { sessions: 'c1:s1', gates: 'c1:g1' },
    scope: 'scope-1',
    unlisted: [(({ pictures: _p, ...row }) => row)(picturesChat()), { id: 'c-empty', cwd: `${WORK}/tidewire`, started_at: iso(NOW - MIN) },
      // The chats beside the browsers of other computers (ask/fake.browsers.json, pages/browsers/agent/workers.ts SAMPLE): each answers for
      // itself, with its model and level.
      { id: 'w-prices', name: 'Compare the server prices', first_message: 'Compare the server prices.', cwd: '/home/ada', last_request_at: iso(NOW - 2 * MIN), ...CLAUDE, effort: 'medium' },
      { id: 'w-docs', name: 'Check the docs for dead links', first_message: 'Go through docs.hoody.com and list every link that leads nowhere.', cwd: '/home/ada', last_request_at: iso(NOW - 5 * MIN), state: 'running', ...GOOGLE, effort: 'medium' },
      { id: 'w-issues', name: 'Sort the new issues', first_message: 'Sort the new issues and merge what is ready. Ask me before each merge.', cwd: '/home/ada', last_request_at: iso(NOW - 7 * MIN), state: 'running', model: CODEX, effort: 'high' },
    ],
  };
}

/** The whole Hub's world: the default chats with the Bots of the Bots page's own sample (pages/bots/fixtures.ts wholeHub: the same
 *  ids, uids and realm), and Chief's three tasks there are its agents here. So a Bot is one Bot in the menu, in its chat and here. */
export function wholeWorld(): ChatWorld {
  const bot = (id: string, name: string, idle: number, says: Record<string, unknown> = {}): ChatWorld['bots'][number] => ({
    id, name,
    uid: `0192f3a0-7c11-7${id.length}${id.charCodeAt(0) % 10}2-8b1d-5c0a9e3f4d${String(id.length).padStart(2, '0')}`,
    says: { turn_running: false, last_activity: iso(NOW - idle * MIN), queued: 0, pending_gate: null, autonomy: { used: 2, max: 20 }, ...says },
  });
  // Chief's tasks are of today, as its page says.
  const AGO: Readonly<Record<string, number>> = { 's-wait': 3, 's-old': 90 };
  const world = chatWorld();
  return {
    ...world,
    sessions: world.sessions.map((x) => (AGO[x.id] === undefined ? x : { ...x, last_request_at: iso(NOW - AGO[x.id]! * MIN) })),
    bots: [
      {
        ...bot('chief', 'Chief', 4, { waiting_delegates: 1, pending_gate: { session_id: 'sess-chief', gate_id: 'gate-1', generation: 2, type: 'confirm', summary: 'npm install && npm run build' } }),
        session_id: 's-botown', delegates: ['s-wait', 's-today', 's-old'],
      },
      { ...bot('support', 'Support', 1, { turn_running: true }), delegates: ['s-delegate'] },
      bot('digest', 'Digest', 12, { queued: 1 }),
      bot('scout', 'Scout', 55),
      bot('ledger', 'Ledger', 180, { autonomy: { used: 20, max: 20 } }),
      bot('notes', 'Notes', 26 * 60),
      bot('iris', 'Iris', 3 * 24 * 60),
      // Just made: nobody wrote to it yet.
      bot('patch', 'Patch', 0, { last_activity: null }),
    ],
  };
}

/** The whole Hub's world with one agent's chat that ended while nobody looked; opened, its agent is told and it is no longer new. What
 *  the computer can and its Bots are the Bots page's state of the same name (`newMessages`);
 *  the other computers' chats are told by their own samples. */
export function unseenChats(rulesOf: (world: ChatWorld) => FixtureRule[]): FixtureRule[] {
  const world = wholeWorld(), LISTS: ReadonlySet<unknown> = new Set([chatRoutes.sessions, chatRoutes.sessionsHere, chatRoutes.gates, chatRoutes.gatesHere]);
  let seen = false;
  const sessions = world.sessions.map((s): ChatFixture => (s.id !== 'c-done' ? s : Object.defineProperty(
    { ...s, last_turn: { turn_id: 'turn-9', ended_at: iso(NOW - 47 * MIN), outcome: 'ok' } }, 'unseen', { enumerable: true, get: () => (seen ? undefined : true) })));
  return [
    reply(chatSeenRoute, () => { seen = true; return answers.ok({ unseen: false }); }),
    ...rulesOf({ ...world, sessions }).filter((r) => r.route.path !== '/version' && r.route !== botsListRoute)
      .map((r) => (LISTS.has(r.route) ? { ...r, when: (q: FixtureRequest) => (!q.target || q.target.container.id === ATLAS) && (!r.when || r.when(q)) } : r)),
  ];
}

/** The whole Hub's world with many agents under several Bots at once (sampleAgents.ts). */
export function manyAgentsWorld(): ChatWorld {
  const world = wholeWorld();
  const known = new Map(world.sessions.map((x) => [x.id, x]));
  const all = Object.values(SAMPLE_CREWS).flat();
  const ids = new Set(all.map((x) => x.id));
  return {
    ...world,
    sessions: [...world.sessions.filter((x) => !ids.has(x.id)), ...all.map((x, i): ChatFixture => ({
      ...(known.get(x.id) ?? { id: x.id, name: x.title, first_message: x.title, cwd: `${WORK}/my-app`, ...(i % 3 === 0 ? CLAUDE : i % 3 === 1 ? { model: CODEX } : {}) }),
      started_at: iso(NOW - x.started * MIN), last_request_at: iso(NOW - x.last * MIN), state: x.state === 'working' ? 'running' : 'idle',
    }))],
    gates: [...world.gates.filter((g) => !ids.has(g.session_id)), ...all.filter((x) => x.state === 'waiting').map((x) => ({ session_id: x.id }))],
    bots: world.bots.map((b) => (SAMPLE_CREWS[b.id] ? { ...b, delegates: SAMPLE_CREWS[b.id]!.map((x) => x.id), says: { ...b.says, ...crewCounts(b.id) } } : b)),
  };
}

/** The default world's listed chats, held by the fixture fake agent (ask/registry.ts) so opening one shows its
 *  transcript: a chat with a gate waits on an approval, a running one is still working, the rest answered. A chat with
 *  no first message (a draft) holds nothing. Every computer reads this world (as `chatWorld` without `elsewhere`). */
export function chatSeeds(w: ChatWorld = chatWorld()): FixtureChatSeed[] {
  return w.sessions.flatMap((c): FixtureChatSeed[] => {
    const ask = (c.first_message ?? '').split('\n')[0]!;
    if (!ask) return [];
    const script: FixtureChatSeed['script'] = w.gates.some((g) => g.session_id === c.id) ? 'approval' : c.state === 'running' ? 'working' : 'done';
    return [{ id: c.id, ask, script }];
  }).concat((w.unlisted ?? []).some((c) => c.id === PICTURES_CHAT) ? [{ id: PICTURES_CHAT, ask: picturesChat().first_message!, script: 'done', pictures: picturesChat().pictures }] : []);
}

const ACME = fixtureWorld.realms[1]!.id;
/** borealis and granite: running computers of the Acme client realm (All realms shows them beside atlas). */
export const BOREALIS = fixtureWorld.computer('borealis').id;
export const GRANITE = fixtureWorld.computer('granite').id;
/** Chats that run on other computers than atlas, by container id, each in its computer's own realm (Acme client): the
 *  All computers list shows them in their computer's group, and opening one reads it on that computer. On borealis one
 *  runs, one waits on an approval and one is done; granite has one done. */
export function elsewhereChats(): Record<string, ChatFixture[]> {
  return {
    [BOREALIS]: [
      { id: 'b-banner', realm: ACME, first_message: 'Make the start page banner load faster', cwd: '/home/ada/my-app', last_request_at: iso(NOW - 4 * MIN), state: 'running' },
      { id: 'b-restart', realm: ACME, name: 'Restart the staging web server', first_message: 'Restart the staging web server', cwd: '/home/ada/my-app', last_request_at: iso(NOW - 25 * MIN) },
      { id: 'b-orders', realm: ACME, first_message: 'Summarise yesterday\'s errors', cwd: '/home/ada', last_request_at: iso(NOW - 26 * 60 * MIN) },
    ],
    [GRANITE]: [
      { id: 'g-backup', realm: ACME, first_message: 'Check last night\'s database backup', cwd: '/home/ada', last_request_at: iso(NOW - 3 * 60 * MIN) },
    ],
  };
}
/** The approvals that wait on other computers (elsewhereChats), by container id. */
export function elsewhereGates(): Record<string, GateFixture[]> {
  return { [BOREALIS]: [{ session_id: 'b-restart', realm: ACME }] };
}
/** The default world with other computers' own chats (state allComputers). The joined Hub shows all its computers in Personal, so these
 *  chats are there too: the menu's number and its list count the same ones. */
export function allComputersWorld(): ChatWorld {
  const here = <T,>(by: Record<string, T[]>): Record<string, T[]> => Object.fromEntries(Object.entries(by).map(([id, rows]) => [id, rows.map((x) => ({ ...x, realm: PERSONAL }))]));
  return { ...wholeWorld(), elsewhere: here(elsewhereChats()), elsewhereGates: here(elsewhereGates()) };
}
/** The same computers, each chat in its computer's own realm (state otherRealm): with Personal chosen, borealis' approval and a Bot of it wait in Acme. */
export function otherRealmWorld(): ChatWorld {
  // What the agent wants to run, as its computer says it.
  const command = 'npm publish --tag next';
  return {
    ...wholeWorld(), elsewhere: elsewhereChats(), elsewhereGates: elsewhereGates(),
    elsewhereBots: { [BOREALIS]: [{ id: 'release', name: 'Release', realm: ACME, says: { role: 'Ships the new versions', last_activity: iso(NOW - 6 * MIN), pending_gate: { session_id: 'sess-release', gate_id: 'gate-7', generation: 1, type: 'confirm', summary: command } } }] },
  };
}
/** 200 chats on the first eight running computers of a long list, the ones whose chats the shell reads (state crowd: 60 computers,
 *  on the Computers page's own state of that name). */
export function crowdWorld(): ChatWorld {
  const on = [...fixtureWorld.computers, ...manyComputers(52)].filter((c) => c.status === 'running').slice(0, 8);
  const about = ['Fix the sign-up tests of', 'Read the deploy log of', 'Plan the backup of', 'Write release notes for', 'Find the slow query on', 'Move the database to', 'Check the certificates of', 'Clean up old files on'];
  const elsewhere: Record<string, ChatFixture[]> = {};
  for (let i = 0; i < 200; i++) {
    const c = on[i % on.length]!;
    (elsewhere[c.id] ??= []).push({ id: `crowd-${i}`, realm: c.realm_ids[0]!, first_message: `${about[Math.floor(i / on.length) % about.length]} ${c.name}`, cwd: '/home/ada', last_request_at: iso(NOW - (i + 1) * 47 * MIN) });
  }
  const { [fixtureWorld.current.id]: here = [], ...others } = elsewhere;
  return { ...chatWorld(), sessions: here, gates: [], bots: [], elsewhere: others };
}
/** The whole Hub's chats in an account with about 500 computers (core crowdedComputers, on the Computers page's own state of that name):
 *  13 of them can't be read, and three have a Bot called Chief (state hundreds). */
export function crowdedWorld(): ChatWorld {
  const world = allComputersWorld();
  // Few enough Bots that all three Chiefs stand on top of the menu; few chats and nothing at work, so what is not read shows without scrolling.
  const stays = ['s-today', 's-wait', 's-old', 's-bot', 's-botown', 'c-done'];
  const sessions = world.sessions.filter((x) => stays.includes(x.id)).map(({ state: _state, ...x }) => x);
  return { ...world, sessions, gates: [], bots: world.bots.filter((b) => ['chief', 'support', 'ledger'].includes(b.id)), elsewhere: {
    [GRANITE]: elsewhereChats()[GRANITE]!.map((x) => ({ ...x, realm: PERSONAL })),
    [crowdedChiefs[0].id]: [{ id: 'cr-build', realm: PERSONAL, first_message: 'Find out why the nightly build is slow', cwd: `${WORK}/tidewire`, last_request_at: iso(NOW - 5 * 60 * MIN) }],
  }, elsewhereGates: {} };
}
/** Ahead of chatRules(crowdedWorld()): the agents that are signed out, the one that gives no answer, and the Chief of the two others. */
export function crowdedRules(): FixtureRule[] {
  const on = (list: ReadonlyArray<{ id: string }>) => (r: FixtureRequest) => list.some((c) => c.id === r.target?.container.id);
  const out = () => answers.refused(503, 'restriction_unknown', { cause: 'login_refused' });
  const silent = () => answers.refused(504, 'upstream_timeout');
  return [
    ...[chatRoutes.sessions, chatRoutes.gates, botsListRoute].flatMap((route) => [reply(route, out, { when: on(crowdedSignedOut) }), reply(route, silent, { when: on(crowdedSilent) })]),
    reply(botsListRoute, () => answers.ok({ items: [{ id: 'chief', uid: '0192f3a0-7c11-7552-8b1d-5c0a9e3f4d77', name: 'Chief', realm: PERSONAL, session_id: '', allowed_agents: [], turn_running: false, last_activity: iso(NOW - 9 * 60 * MIN), queued: 0, pending_gate: null }], meta: { total: 1 } }), { when: on(crowdedChiefs) }),
  ];
}
/** The chats an other computer's fixture agent holds besides the default world's (elsewhereChats, scripted as chatSeeds does). */
function elsewhereSeeds(computerId: string): FixtureChatSeed[] {
  const sessions = elsewhereChats()[computerId];
  return sessions ? chatSeeds({ ...chatWorld(), sessions, gates: elsewhereGates()[computerId] ?? [], unlisted: [] }) : [];
}
// The lists of the sample are read again as soon as one of its chats waits, works or rests, on whichever computer: the real ones hear it
// from their agents. Nothing is read while a chat only goes on.
let said = '', later: ReturnType<typeof setTimeout> | undefined;
onFixtureAgentDoing(() => {
  later ??= setTimeout(() => {
    later = undefined;
    const now = fixtureWorld.computers.flatMap((c) => [...chatSeeds(), ...elsewhereSeeds(c.id)].map((x) => `${c.id}/${x.id}:${fixtureAgentDoing(c.id, x.id) ?? ''}`)).filter((x) => !x.endsWith(':')).join();
    if (now === said) return;
    said = now;
    void queryClient.invalidateQueries();
  }, 200);
});
/** A new session starts: what the last one's chats were doing is forgotten, and no re-read of it is due any more. */
export function resetChatDoings(): void { clearTimeout(later); later = undefined; said = ''; }
installFixtureChats((computerId) => [...chatSeeds(), ...elsewhereSeeds(computerId)]);

const num = (v: unknown, d: number): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

/** A live chat's own settings as the agent reports them with its state (helpers and automatic review) and with the chat (the review). */
function ownSettings(s: ChatFixture): { helper_concurrency: Record<string, unknown>; auto_review: Record<string, unknown> } {
  const own = s.review;
  return {
    helper_concurrency: { parallel_helpers: 'auto', max_parallel_helpers: 0, limit: 0, source: 'default' },
    auto_review: {
      enabled: false, reviewer_model: '', verifier_model: '', max_rounds: 2, min_severity: 'medium', verify: true, max_cost_usd: 0, max_wall_ms: 600_000, allowed: true,
      ...own, source: own?.enabled === undefined ? 'default' : 'session', ...(own ? { session: own } : {}),
    },
  };
}

function sessionRow(s: ChatFixture, w: ChatWorld): Record<string, unknown> {
  const { state: _s, review: _r, ...row } = s;
  // One names no agent, as an older agent's rows do: nothing may assume one for it.
  const out: Record<string, unknown> = { realm: PERSONAL, ...(s.id === 's-today' ? {} : { agent: 'general' }), model: 'hoody-ai/hoody-free', started_at: s.started_at ?? s.last_request_at ?? iso(NOW - 60 * MIN), cwd: '/home/ada', ...row };
  // A chat on a plan names that plan's model, by the plan's own id.
  if (s.delegated_model) out.model = s.delegated_model;
  if (w.older) return out;
  // The row's own state, whether a gate waits in it, and the Bot that opened it (its own session, or a delegate).
  out.state = s.state ?? 'idle';
  if (w.gates.some((g) => g.session_id === s.id)) out.pending_gate = true;
  const realm = String(out.realm);
  for (const b of w.bots) {
    const base = { kind: 'bot', bot_uid: b.uid ?? `uid-${b.id}`, bot_id: b.id, realm: b.realm ?? PERSONAL };
    if (b.session_id === s.id) out.origin = base;
    else if (b.delegates?.includes(s.id) && (b.realm ?? PERSONAL) === realm) out.origin = { ...base, ref: `work-${s.id}` };
  }
  return out;
}

export interface ChatRuleOpts {
  world?: ChatWorld;
  onSend?: (r: FixtureRequest) => void;
  /** GET /changes fails (the lists fall back to the slow re-read). */
  feedDown?: boolean;
  /** A realm-pinned agent (the test selects All realms): every GET /sessions and /gates sent with `realm=all` (the
   *  list routes) answers 400 realm_scope_unsupported; only the plain listing (chatRoutes.*Here, no realm) answers. */
  pinned?: boolean;
  /** GET /gates fails (500) while this is true; a test may switch it off to see the read recover. */
  gatesDown?: { on: boolean };
  /** The agent's platform login is gone while this is true: every session list read answers 503 restriction_unknown
   *  (kit agentLogin), as an agent whose stored login the platform refused does. `cause`: what it names (left out:
   *  login_refused; 'platform_unavailable': it could not ask Hoody; null: an older agent, which names none). */
  signedOut?: { on: boolean; cause?: 'platform_unavailable' | null };
  /** atlas does not run while `code` is set: the proxy in front of it answers every read of its chats and of its pause
   *  in its place, 503 with this code (core edgeCodes.ts), and the computer list says `listed` (left out: still running), with
   *  `late` from its second answer on (atlas was stopped from somewhere else after the page had read the list). Its
   *  Start (POST /computers/{id}/start) answers `start` when given; else it runs again. `starts` and `lists` count them. */
  off?: { code: string | null; listed?: string; late?: true; start?: () => FixtureAnswer; starts?: number; lists?: number };
  /** GET /changes/stream is refused for good (404) while this is true (the computer's feed is closed). */
  streamRefused?: { on: boolean };
  /** The containers list (core's computer list) fails (500) while this is true (a failed refresh). */
  computersDown?: { on: boolean };
  /** The containers list holds only these computers (by name), of those core's own answer gives for the shown realm
   *  (a list every computer of which runs, so All computers can be whole). */
  computersOnly?: string[];
  /** With computersOnly: the list holds the whole account's computers whichever realm is chosen, as the API answers without a realm's own
   *  host (core containersQuery); the Hub filters them. */
  wholeAccount?: true;
  /** With computersOnly: this many more containers rows that name no project (no computer can be built from them). */
  unbuildable?: number;
  /** Reads held still being read (no answer comes) or failing (500), for the completeness table: session
   *  pages from page 2 (`sessions`: every session page), the gates, the waiting chats read by themselves
   *  (GET /sessions/{id}), the computer list, or the change feed (`feed`: GET /changes and its stream). */
  stall?: { pages?: Stall; gates?: Stall; waiting?: Stall; computers?: Stall; sessions?: Stall; feed?: Stall };
}

/** What the proxy in front of a computer that does not run answers in its place: its code in a header and in the body, beside a
 *  sentence. */
export const offAnswer = (code: string): FixtureAnswer =>
  ({ status: 503, headers: { 'x-hoody-error-code': code }, body: { error: 'Computer is not available.', errorCode: code } });

export type Stall = 'pending' | 'failed';
const stalled = (st: Stall | undefined) => (st === 'pending' ? answers.ok({}, 600_000) : st === 'failed' ? answers.refused(500, 'internal') : null);

const ATLAS = fixtureWorld.computers[0]!.id;

/** atlas while it does not run (ChatRuleOpts `off`): its state in the computer list, its Start, and its pause read. A page's
 *  sample state puts these first (the first rule that matches answers). */
export function offRules(off: NonNullable<ChatRuleOpts['off']>): FixtureRule[] {
  return [
    reply(containersRoute, () => {
      const r = realmsView().selected;
      off.lists = (off.lists ?? 0) + 1;
      const says = off.code === null || (off.late && off.lists === 1) ? undefined : off.listed;
      return answers.ok({ data: { computers: fixtureWorld.computers.filter((c) => r === 'all' || c.realm_ids.includes(r)).map((c) => (c.id === ATLAS ? { ...c, status: says ?? c.status } : c)) } });
    }, { when: () => off.listed !== undefined }),
    reply(computerLifecycleRoute, () => {
      off.starts = (off.starts ?? 0) + 1;
      if (off.start) return off.start();
      off.code = null;
      return answers.ok({ data: {} });
    }),
    reply(agent.pauseRoutes.get, () => offAnswer(off.code ?? ''), { when: () => off.code !== null }),
  ];
}

export function chatRules(o: ChatRuleOpts = {}): FixtureRule[] {
  const home = o.world ?? chatWorld();
  const see = (r: FixtureRequest) => o.onSend?.(r);
  const ofAtlas = (r: FixtureRequest): boolean => !r.target?.container.id || r.target.container.id === ATLAS;
  // The world a request reads: atlas's, or, in a world that names other computers' chats (`elsewhere`), that computer's
  // own chats alone (a world without `elsewhere` answers every computer alike).
  const seededOf = (r: FixtureRequest): ChatWorld => {
    const id = r.target?.container.id;
    return !id || ofAtlas(r) || !home.elsewhere ? home : { ...home, sessions: home.elsewhere?.[id] ?? [], gates: home.elsewhereGates?.[id] ?? [], omitted: 0, bots: home.elsewhereBots?.[id] ?? [] };
  };
  // In the sample Hub a chat begun here joins its computer's list, with the model and the thinking level it was begun with.
  const begun = new Map<string, ChatFixture>();
  const begunOn = (computer: string): ChatFixture[] => fixtureStarts(computer).map((x) => {
    const b = x.body;
    const was = begun.get(x.id) ?? {
      id: x.id, started_at: iso(x.at), last_request_at: iso(x.at), ...(b.cwd ? { cwd: b.cwd } : {}), ...(b.agent ? { agent: b.agent } : {}),
      ...(b.backend ? { backend_kind: b.backend, delegated_agent: b.delegated_agent, delegated_model: b.model } : b.model ? { model: b.model } : {}),
      ...(b.effort ?? b.model_settings ? { effort: b.effort ?? b.model_settings?.thinking.effort } : {}),
    } as ChatFixture;
    was.first_message = x.ask;
    was.state = x.working ? 'running' : 'idle';
    begun.set(x.id, was);
    return was;
  });
  /** Which chats waited and worked when this world began, and whether its own rows were changed since (a stop, a delete). */
  const atFirst = { waits: new Set(home.gates.map((g) => g.session_id)), works: new Set(home.sessions.filter((x) => x.state === 'running').map((x) => x.id)) };
  let altered = false;
  /** What "Stop everything" stopped in this visit. */
  const ended = new Set<string>();
  /** Stops what this computer's lists show as working or waiting, in the realm asked for, and says each of them. */
  const stopAll = (r: FixtureRequest): { kind: string; id: string; outcome: 'stopped' }[] => {
    const w = seededOf(r);
    const inRealm = (realm: string | undefined) => !r.query.realm || r.query.realm === 'all' || (realm ?? PERSONAL) === r.query.realm;
    const out: { kind: string; id: string; outcome: 'stopped' }[] = [];
    const say = (id: string) => { ended.add(id); out.push({ kind: 'turn', id, outcome: 'stopped' }); };
    const now = worldOf(r);
    const waits = new Set(now.gates.filter((g) => inRealm(g.realm)).map((g) => g.session_id));
    for (const x of now.sessions) {
      if (!inRealm(x.realm) || (x.state !== 'running' && !waits.has(x.id))) continue;
      (kept(r, x.id) ?? x).state = 'idle';
      fixtureAgentStop(r.target?.container.id ?? ATLAS, x.id);
      sampleTaskStops.set(x.id, { closed: false });
      say(x.id);
    }
    // The list itself is the sample's own, so what waited is taken out of it where it stands.
    w.gates.splice(0, w.gates.length, ...w.gates.filter((g) => !waits.has(g.session_id)));
    for (const b of w.bots) {
      if (!inRealm(b.realm) || sampleStopped.has(b.id) || (b.says?.turn_running !== true && !b.says?.pending_gate)) continue;
      sampleStopped.add(b.id);
      say(b.id);
    }
    altered ||= out.length > 0;
    if (out.length > 0) setTimeout(() => void queryClient.invalidateQueries(), 50);
    return out;
  };
  /** A chat the person answered, stopped or wrote to since: the lists say what it does now. Any other stays as its world has it.
   *  The rows of those are copies: a change is written on the world's own row (`kept`). */
  const sinceSeeded = (w: ChatWorld, computer: string): ChatWorld => {
    const moved = new Map<string, 'waiting' | 'running' | 'idle'>();
    for (const x of [...w.sessions, ...(w.unlisted ?? [])]) {
      const now = begun.has(x.id) ? null : fixtureAgentDoing(computer, x.id);
      if (now !== null) moved.set(x.id, now);
    }
    if (moved.size === 0 && !altered) return w;
    const waited = new Set(w.gates.map((g) => g.session_id)), rows = new Map(w.sessions.map((x) => [x.id, x]));
    const doing = (id: string): 'waiting' | 'running' | 'idle' => moved.get(id) ?? (waited.has(id) ? 'waiting' : rows.get(id)?.state === 'running' ? 'running' : 'idle');
    const row = (x: ChatFixture): ChatFixture => { const now = moved.get(x.id); return now === undefined ? x : { ...x, state: now === 'running' ? 'running' : 'idle' }; };
    return {
      ...w,
      sessions: w.sessions.map(row),
      ...(w.unlisted ? { unlisted: w.unlisted.map(row) } : {}),
      gates: [
        ...w.gates.filter((g) => (moved.get(g.session_id) ?? 'waiting') === 'waiting'),
        ...w.sessions.filter((x) => moved.get(x.id) === 'waiting' && !waited.has(x.id)).map((x): GateFixture => ({ session_id: x.id, ...(x.realm ? { realm: x.realm } : {}) })),
      ],
      bots: w.bots.map((b) => {
        if (!b.says || !b.delegates) return b;
        const own = b.delegates, says = { ...b.says };
        // The number of waiting ones, and the number that waits or works, where the Bot says them: counted from how its world began.
        const by = (key: string, before: (id: string) => boolean, now: (id: string) => boolean) => {
          const n = says[key];
          if (typeof n === 'number') says[key] = Math.max(0, n + own.filter(now).length - own.filter(before).length);
        };
        by('waiting_delegates', (id) => atFirst.waits.has(id), (id) => doing(id) === 'waiting');
        by('working_delegates', (id) => atFirst.waits.has(id) || atFirst.works.has(id), (id) => doing(id) !== 'idle');
        return { ...b, says };
      }),
    };
  };
  /** The world's own row of a chat, for a change to it. */
  const kept = (r: FixtureRequest, id: string): ChatFixture | undefined => { const w = seededOf(r); return begun.get(id) ?? [...w.sessions, ...(w.unlisted ?? [])].find((x) => x.id === id); };
  const worldOf = (r: FixtureRequest): ChatWorld => {
    const w = sinceSeeded(seededOf(r), r.target?.container.id ?? ATLAS);
    const more = home.elsewhere || !o.onSend ? begunOn(r.target?.container.id ?? ATLAS) : [];
    return more.length > 0 ? { ...w, sessions: [...more, ...w.sessions] } : w;
  };
  /** The change tokens: a chat begun here, and one that stopped working, moves the list's. */
  const tokensOf = (r: FixtureRequest): Record<string, string> => {
    const w = worldOf(r), seeded = seededOf(r);
    const more = w.sessions.filter((x) => begun.has(x.id) || ended.has(x.id) || !seeded.sessions.includes(x)).map((x) => `${x.id}:${x.state}`).join();
    const waits = w.gates === seeded.gates ? '' : w.gates.map((g) => g.session_id).join();
    return {
      ...home.tokens,
      ...(more === '' ? {} : { sessions: `${home.tokens.sessions ?? ''}:${more}` }),
      ...(w.gates === seeded.gates ? {} : { gates: `${home.tokens.gates ?? ''}:${waits}` }),
    };
  };
  const chatOf = (r: FixtureRequest) => { const w = worldOf(r); return [...w.sessions, ...(w.unlisted ?? [])].find((x) => x.id === decodeURIComponent(r.path.split('/').pop() ?? '')); };
  /** The chat a change names (`/sessions/{id}/model`). */
  const changed = (r: FixtureRequest) => { const w = worldOf(r); return [...w.sessions, ...(w.unlisted ?? [])].find((x) => x.id === decodeURIComponent(r.path.split('/').at(-2) ?? '')); };
  // The page's own: its chats, and a chat only a waiting request names (it may be gone: this page's 404).
  const ownChat = (r: FixtureRequest) => chatOf(r) !== undefined || worldOf(r).gates.some((g) => g.session_id === decodeURIComponent(r.path.split('/').pop() ?? ''));
  const listSessions = (r: FixtureRequest) => {
    see(r);
    const w = worldOf(r);
    // Paged reads: newest started first (the agent re-sorts by started_at when a limit is sent), or most recently active
    // first when order=last_active is asked (an older agent drops the key).
    const by = r.query.order === 'last_active' && !w.older ? 'last_request_at' : 'started_at';
    const all = [...w.sessions].map((x) => sessionRow(x, w)).sort((a, b) => String(b[by] ?? b.started_at).localeCompare(String(a[by] ?? a.started_at)));
    const limit = num(r.query.limit, 0);
    const page = num(r.query.page, 1);
    if (o.signedOut?.on) return answers.refused(503, 'restriction_unknown', o.signedOut.cause === null ? undefined : { cause: o.signedOut.cause ?? 'login_refused' });
    if (o.off?.code && ofAtlas(r)) return offAnswer(o.off.code);
    const held = (page >= 2 ? stalled(o.stall?.pages) : null) ?? stalled(o.stall?.sessions);
    if (held) return held;
    const items = limit ? all.slice((page - 1) * limit, page * limit) : all;
    return answers.ok({ items, meta: { total: all.length, ...(limit ? { page, limit } : {}) } });
  };
  const listGates = (r: FixtureRequest) => {
    see(r);
    const w = worldOf(r);
    if (o.gatesDown?.on) return answers.refused(500, 'internal');
    if (o.off?.code && ofAtlas(r)) return offAnswer(o.off.code);
    const held = stalled(o.stall?.gates);
    if (held) return held;
    const limit = Math.min(num(r.query.limit, 100), 100);
    const page = num(r.query.page, 1);
    const window = w.gates.slice((page - 1) * limit, page * limit);
    const omitted = page === 1 ? Math.min(w.omitted ?? 0, window.length) : 0;
    const items = window.slice(0, window.length - omitted).map((g, i) => ({ gate_id: `g${page}-${i}`, generation: 1, kind: 'confirm', parked_at: iso(NOW), gate: {}, realm: PERSONAL, ...g }));
    return answers.ok({ items, meta: { total: w.gates.length, page, limit, omitted } });
  };
  const pinnedRefuses = (r: FixtureRequest) => {
    see(r);
    return answers.refused(400, 'realm_scope_unsupported');
  };
  return [
    // Ahead of core's own containers answer: only while switched on.
    reply(containersRoute, () => answers.refused(500, 'internal'), { when: () => o.computersDown?.on === true }),
    // The computer list's read held pending (or failing) while `stall.computers` says so (a refresh in flight).
    reply(containersRoute, () => stalled(o.stall?.computers)!, { when: () => o.stall?.computers !== undefined }),
    ...(o.off ? offRules(o.off) : []),
    // Core's realm filter (core/fixtures.ts `computers`: the selected realm's computers, 'all' every one), then the names.
    reply(containersRoute, () => {
      const r = realmsView().selected;
      const odd = Array.from({ length: o.unbuildable ?? 0 }, (_, i) => ({ id: `odd-${i}`, name: `odd-${i}`, status: 'running' }));
      return answers.ok({ data: { computers: [...fixtureWorld.computers.filter((c) => (o.wholeAccount || r === 'all' || c.realm_ids.includes(r)) && o.computersOnly?.includes(c.name)), ...odd] } });
    }, { when: () => o.computersOnly !== undefined }),
    reply(chatRoutes.sessions, o.pinned ? pinnedRefuses : listSessions),
    reply(chatRoutes.gates, o.pinned ? pinnedRefuses : listGates),
    reply(chatRoutes.sessionsHere, listSessions),
    reply(chatRoutes.gatesHere, listGates),
    // A picture sent with a chat's message, as the agent serves it: the bytes for the one it has (the seeded chat's, or one a
    // message sent here carried: the fixture agent keeps those), the session routes' 404 for any other.
    reply(sessionImageRoute, (r) => {
      see(r);
      if (r.path.endsWith(`/sessions/${PICTURES_CHAT}/images/${FIXTURE_PICTURE_ID}`)) return answers.bytes(Uint8Array.from(atob(FIXTURE_PICTURE), (c) => c.charCodeAt(0)), 'image/png');
      const m = /\/sessions\/([^/]+)\/images\/([0-9a-f]{64})$/.exec(r.path);
      const kept = m ? fixtureAgentPicture(decodeURIComponent(m[1]!), m[2]!) : null;
      return kept ? answers.bytes(kept.bytes, kept.media) : answers.refused(404, 'not_found');
    }),
    // A stored chat's text, as an export reads it.
    reply(agent.sessionRoutes.transcript, r => {
      const id = decodeURIComponent(r.path.split('/').at(-2) ?? '');
      const w = worldOf(r);
      const chat = [...w.sessions, ...(w.unlisted ?? [])].find(c => c.id === id);
      if (!chat) return answers.refused(404, 'not_found');
      const text = chat.first_message ?? '';
      const done = 'I added the regression test.';
      return answers.ok({ session_id: id, realm: chat.realm ?? PERSONAL, cwd: chat.cwd, started_at: chat.started_at,
        after_turn: 0, turns_total: text ? 1 : 0, turns_returned: text ? 1 : 0, turn_boundaries: text ? [1] : [],
        messages: text ? [{ role: 'user', blocks: [{ kind: 'text', text }] },
          { role: 'assistant', blocks: [{ kind: 'text', text: done }] }] : [] });
    }),
    reply(agent.autoReviewRoutes.tasks, () => answers.ok({ items: [] })),
    reply(agent.agentRoutes.session, (r) => {
      see(r);
      const w = worldOf(r);
      const held = stalled(o.stall?.waiting);
      if (held) return held;
      const s = chatOf(r);
      // The agent's GET /sessions/{id}: the row inside `session`, beside attached.
      return s ? answers.ok({ session: { ...sessionRow(s, w), ...(w.older ? {} : { auto_review: ownSettings(s).auto_review }) }, attached: false }) : answers.refused(404, 'not_found');
      // A Bot's session is the Bots page's to answer, whichever page loaded first; one nobody has is core's 404.
    }, { when: ownChat }),
    // Deleted for good: the lists and the read above no longer know it.
    reply(agent.sessionRoutes.delete, (r) => {
      see(r);
      const s = chatOf(r), list = seededOf(r).sessions;
      const at = s ? list.findIndex((x) => x.id === s.id) : -1;
      if (at < 0) return answers.refused(404, 'not_found');
      list.splice(at, 1);
      // What it asked goes with it.
      const asks = seededOf(r).gates;
      asks.splice(0, asks.length, ...asks.filter((g) => g.session_id !== s?.id));
      altered = true;
      setTimeout(() => void queryClient.invalidateQueries(), 50);
      return answers.ok({ status: 'ok', hard: true });
    }, { when: (r) => chatOf(r) !== undefined }),
    // What the person wrote in a chat (the clock in the message boxes), and how a chat nobody has opened yet asks before it acts.
    reply(agent.sessionRoutes.transcript, (r) => {
      const said = [changed(r)?.first_message ?? '', ...(SAMPLE_SAID[changed(r)?.id ?? ''] ?? [])].filter(Boolean);
      return answers.ok({
        turn_boundaries: said.map((_, i) => i * 2 + 1),
        messages: said.flatMap((text) => [{ role: 'user', blocks: [{ kind: 'text', text }] }, { role: 'assistant', blocks: [{ kind: 'text', text: 'Done.' }] }]),
      });
    }, { when: (r) => changed(r) !== undefined }),
    reply(agent.agentRoutes.approval, () => answers.ok({ mode: 'default', locked: false, revision: 1, yolo: true }), {
      when: (r) => { const s = changed(r); return s !== undefined && !fixtureAgentKnows(s.id); },
    }),
    reply(chatRoutes.state, (r) => {
      see(r);
      const w = worldOf(r);
      const id = decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '');
      const s = w.sessions.find((x) => x.id === id);
      return s ? answers.ok({ session_id: id, state: s.state ?? 'idle', live: true, ...(w.older ? {} : ownSettings(s)) }) : answers.refused(404, 'not_found');
    }),
    // Another model or thinking level for this chat: the reads above show it from then on. A plan's chat keeps its plan's own model id.
    reply(agent.liveRoutes.model, (r) => {
      see(r);
      const s = changed(r);
      const model = (r.body as { model?: unknown } | null)?.model;
      if (!s || typeof model !== 'string') return answers.refused(404, 'not_found');
      if (s.state === 'running') return answers.refused(409, 'turn_in_flight');
      const own = kept(r, s.id) ?? s;
      if (own.backend_kind === 'acp') own.delegated_model = model.replace(/^(claude-code|antigravity)\//u, ''); else own.model = model;
      return answers.ok({ status: 'ok', scope: 'session', persisted: true, model });
    }, { when: (r) => changed(r) !== undefined }),
    reply(agent.agentRoutes.effort, (r) => {
      see(r);
      const s = changed(r);
      const effort = (r.body as { effort?: unknown } | null)?.effort;
      if (!s || typeof effort !== 'string') return answers.refused(404, 'not_found');
      const own = kept(r, s.id) ?? s;
      if (effort) own.effort = effort; else delete own.effort;
      return answers.ok({ status: 'ok' });
    }, { when: (r) => changed(r) !== undefined }),
    // The chat's own automatic-review layer, replaced as a whole: the reads above show it from then on.
    reply(agent.autoReviewRoutes.set, (r) => {
      see(r);
      const id = decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '');
      const s = worldOf(r).sessions.some((x) => x.id === id) ? kept(r, id) : undefined;
      if (!s) return answers.refused(404, 'not_found');
      // (an empty layer is no layer: the agent leaves it out of what it reports)
      if (Object.keys(r.body as object).length > 0) s.review = r.body as agent.AutoReviewLayer; else delete s.review;
      return answers.ok({ status: 'ok' });
    }),
    reply(chatRoutes.cwds, (r) => {
      see(r);
      const w = worldOf(r);
      return answers.ok({ cwds: w.cwds, ...(w.home ? { home: w.home } : {}) });
    }),
    reply(agent.stopRoutes.stop, (r) => answers.ok({ items: stopAll(r), started_during_call: [], behind_cursor: [], complete: true, not_covered: [] })),
    reply(chatRoutes.changes, (r) => {
      see(r);
      if (o.feedDown) return answers.refused(503, 'service_unavailable');
      if (o.off?.code && ofAtlas(r)) return offAnswer(o.off.code);
      const held = stalled(o.stall?.feed);
      if (held) return held;
      return answers.ok({ scope: home.scope, tokens: tokensOf(r) });
    }),
    // One snapshot frame, then the stream ends (the feed reconnects after its backoff).
    reply(chatRoutes.changesStream, (r) => {
      see(r);
      if (o.feedDown) return answers.refused(503, 'service_unavailable');
      if (o.off?.code && ofAtlas(r)) return offAnswer(o.off.code);
      if (o.streamRefused?.on) return answers.refused(404, 'not_found');
      const held = stalled(o.stall?.feed);
      if (held) return held;
      const frame = `event: snapshot\ndata: ${JSON.stringify({ scope: home.scope, tokens: tokensOf(r) })}\n\n`;
      return { status: 200, body: frame, raw: true, headers: { 'content-type': 'text/event-stream' } };
    }),
    reply(botsListRoute, (r) => {
      see(r);
      const w = worldOf(r);
      const items = [
        // As the agent does: a Bot of a named realm is listed for that realm and for all of them.
        ...w.bots.filter((b) => !b.unlisted && (!b.realm || r.realm === 'all' || r.realm === b.realm)).map((b) => ({ id: b.id, uid: b.uid ?? `uid-${b.id}`, name: b.name, realm: b.realm ?? PERSONAL, session_id: b.session_id ?? '', allowed_agents: [], ...b.says, ...(sampleStopped.has(b.id) ? { turn_running: false, pending_gate: null } : {}), ...(sampleAnswered.has(b.id) ? { pending_gate: null } : {}), ...(sampleWrittenTo.has(b.id) ? { autonomy: { used: 1, max: 20 } } : {}) })),
        // On the computer that has the whole Hub's Bots, also those made in this visit.
        ...(w.bots.some((b) => b.id === 'patch') ? sampleMade.map(madeOnWire) : []),
      ];
      return answers.ok({ items, meta: { total: items.length } });
    }),
    reply(chatRoutes.delegates, (r) => {
      see(r);
      const w = worldOf(r);
      const id = decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '');
      const b = w.bots.find((x) => x.id === id);
      return answers.ok({ items: (b?.delegates ?? []).map((sid) => ({ session_id: sid, state: 'open' })), meta: { total: b?.delegates?.length ?? 0 } });
    }),
    reply(agent.pauseRoutes.get, (r) => {
      see(r);
      return answers.ok({ paused: false, since_ms: 0, gen: 1 });
    }),
  ];
}
