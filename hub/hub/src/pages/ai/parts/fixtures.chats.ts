// Fake agent answers for the AI pane's chat list, shaped as the agent answers them: GET /sessions (paged:
// newest started first, or most recently active first with order=last_active; meta.total; rows carry state,
// pending_gate and origin unless the world is an older agent's), GET /gates (≤ 100 a page, meta.omitted), GET /sessions/{id} and /state, GET
// /sessions/cwds, GET /changes (scope + topic tokens) and GET /changes/stream (its snapshot frame), GET /bots and
// /bots/{id}/delegates, and GET /pause. The world is atlas's (the top-bar computer); another computer lists only
// its `elsewhere` chats, with no gates and no Bots.
import { agent, answers, botsListRoute, computerLifecycleRoute, containersRoute, fixtureAgentPicture, fixtureWorld, installFixtureChats, realmsView, reply, type FixtureAnswer, type FixtureChatSeed, type FixtureRequest, type FixtureRule } from '@core';
import { sessionImageRoute } from '@kit';
import { chatRoutes } from './data';

const NOW = Date.now();
const MIN = 60_000;
const iso = (t: number) => new Date(t).toISOString();
const PERSONAL = fixtureWorld.realms[0]!.id;

export interface ChatFixture {
  id: string;
  realm?: string;
  name?: string;
  first_message?: string;
  agent?: string;
  cwd?: string;
  started_at?: string;
  last_request_at?: string;
  backend_kind?: 'acp';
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
  /** `unlisted`: GET /bots leaves the Bot out (its rows still name it in their origin). */
  bots: Array<{ id: string; name: string; realm?: string; session_id?: string; delegates?: string[]; unlisted?: boolean }>;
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
  id: PICTURES_CHAT, first_message: 'Make the checkout banner look like this draft, not like the old one.', cwd: '/home/ada/projects/shop', last_request_at: iso(NOW - 50 * MIN),
  pictures: [{ name: 'banner-draft.png', id: FIXTURE_PICTURE_ID, media: 'image/png', bytes: 191 }, { name: 'old-banner.png', id: GONE_PICTURE_ID, media: 'image/png' }, { name: 'logo.bmp' }],
});

/** The default world: today's and older chats on atlas, one waiting for you, a Bot delegate, a Claude Code chat, the
 *  Bot's own session and a draft (both never listed). */
export function chatWorld(): ChatWorld {
  const bot = fixtureWorld.bots[0]!.name;
  return {
    sessions: [
      { id: 's-today', first_message: 'Fix the failing checkout tests\nmore', cwd: '/home/ada/projects/shop', last_request_at: iso(NOW - 2 * MIN), state: 'running' },
      { id: 's-claude', first_message: 'Review the release notes', cwd: '/home/ada', backend_kind: 'acp', last_request_at: iso(NOW - 3 * 60 * MIN) },
      { id: 's-wait', name: 'Deploy the staging site', first_message: 'deploy', cwd: '/home/ada/projects/shop', last_request_at: iso(NOW - 40 * 24 * 60 * MIN) },
      { id: 's-delegate', first_message: 'Answer the support ticket', cwd: '/home/ada', last_request_at: iso(NOW - 26 * 60 * MIN) },
      { id: 's-old', first_message: 'Plan the backup job', cwd: '/home/ada', last_request_at: iso(NOW - 30 * 24 * 60 * MIN) },
      { id: 's-bot', first_message: 'bot work', agent: 'bot', cwd: '/home/ada', last_request_at: iso(NOW - MIN) },
      { id: 's-botown', first_message: 'bot own session', cwd: '/home/ada', last_request_at: iso(NOW - MIN) },
      { id: 's-draft', cwd: '/home/ada', started_at: iso(NOW - MIN) },
    ],
    gates: [{ session_id: 's-wait' }],
    bots: [{ id: bot, name: bot, session_id: 's-botown', delegates: ['s-delegate'] }],
    cwds: ['/home/ada/projects/shop', '/home/ada'],
    tokens: { sessions: 'c1:s1', gates: 'c1:g1' },
    scope: 'scope-1',
    unlisted: [(({ pictures: _p, ...row }) => row)(picturesChat())],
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
      { id: 'b-banner', realm: ACME, first_message: 'Make the storefront banner load faster', cwd: '/home/ada/storefront', last_request_at: iso(NOW - 4 * MIN), state: 'running' },
      { id: 'b-restart', realm: ACME, name: 'Restart the staging web server', first_message: 'Restart the staging web server', cwd: '/home/ada/storefront', last_request_at: iso(NOW - 25 * MIN) },
      { id: 'b-orders', realm: ACME, first_message: 'Summarise yesterday\'s orders', cwd: '/home/ada', last_request_at: iso(NOW - 26 * 60 * MIN) },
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
/** The default world with other computers' own chats (state allComputers). */
export function allComputersWorld(): ChatWorld {
  return { ...chatWorld(), elsewhere: elsewhereChats(), elsewhereGates: elsewhereGates() };
}
/** The chats an other computer's fixture agent holds besides the default world's (elsewhereChats, scripted as chatSeeds does). */
function elsewhereSeeds(computerId: string): FixtureChatSeed[] {
  const sessions = elsewhereChats()[computerId];
  return sessions ? chatSeeds({ ...chatWorld(), sessions, gates: elsewhereGates()[computerId] ?? [], unlisted: [] }) : [];
}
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
  const out: Record<string, unknown> = { realm: PERSONAL, model: 'hoody-ai/hoody-free', started_at: s.started_at ?? s.last_request_at ?? iso(NOW - 60 * MIN), cwd: '/home/ada', ...row };
  if (w.older) return out;
  // The row's own state, whether a gate waits in it, and the Bot that opened it (its own session, or a delegate).
  out.state = s.state ?? 'idle';
  if (w.gates.some((g) => g.session_id === s.id)) out.pending_gate = true;
  const realm = String(out.realm);
  for (const b of w.bots) {
    const base = { kind: 'bot', bot_uid: `uid-${b.id}`, bot_id: b.id, realm: b.realm ?? PERSONAL };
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
  const worldOf = (r: FixtureRequest): ChatWorld => {
    const id = r.target?.container.id;
    return !id || ofAtlas(r) || !home.elsewhere ? home : { ...home, sessions: home.elsewhere?.[id] ?? [], gates: home.elsewhereGates?.[id] ?? [], omitted: 0, bots: [] };
  };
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
      return answers.ok({ data: { computers: [...fixtureWorld.computers.filter((c) => (r === 'all' || c.realm_ids.includes(r)) && o.computersOnly?.includes(c.name)), ...odd] } });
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
    reply(agent.agentRoutes.session, (r) => {
      see(r);
      const w = worldOf(r);
      const id = r.path.split('/').pop() ?? '';
      const held = stalled(o.stall?.waiting);
      if (held) return held;
      const s = [...w.sessions, ...(w.unlisted ?? [])].find((x) => x.id === decodeURIComponent(id));
      // The agent's GET /sessions/{id}: the row inside `session`, beside attached.
      return s ? answers.ok({ session: { ...sessionRow(s, w), ...(w.older ? {} : { auto_review: ownSettings(s).auto_review }) }, attached: false }) : answers.refused(404, 'not_found');
    }),
    reply(chatRoutes.state, (r) => {
      see(r);
      const w = worldOf(r);
      const id = decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '');
      const s = w.sessions.find((x) => x.id === id);
      return s ? answers.ok({ session_id: id, state: s.state ?? 'idle', live: true, ...(w.older ? {} : ownSettings(s)) }) : answers.refused(404, 'not_found');
    }),
    // The chat's own automatic-review layer, replaced as a whole: the reads above show it from then on.
    reply(agent.autoReviewRoutes.set, (r) => {
      see(r);
      const id = decodeURIComponent(r.path.split('/').slice(-2)[0] ?? '');
      const s = worldOf(r).sessions.find((x) => x.id === id);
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
    reply(chatRoutes.changes, (r) => {
      see(r);
      if (o.feedDown) return answers.refused(503, 'service_unavailable');
      if (o.off?.code && ofAtlas(r)) return offAnswer(o.off.code);
      const held = stalled(o.stall?.feed);
      if (held) return held;
      return answers.ok({ scope: home.scope, tokens: { ...home.tokens } });
    }),
    // One snapshot frame, then the stream ends (the feed reconnects after its backoff).
    reply(chatRoutes.changesStream, (r) => {
      see(r);
      if (o.feedDown) return answers.refused(503, 'service_unavailable');
      if (o.off?.code && ofAtlas(r)) return offAnswer(o.off.code);
      if (o.streamRefused?.on) return answers.refused(404, 'not_found');
      const held = stalled(o.stall?.feed);
      if (held) return held;
      const frame = `event: snapshot\ndata: ${JSON.stringify({ scope: home.scope, tokens: { ...home.tokens } })}\n\n`;
      return { status: 200, body: frame, raw: true, headers: { 'content-type': 'text/event-stream' } };
    }),
    reply(botsListRoute, (r) => {
      see(r);
      const w = worldOf(r);
      return answers.ok({ items: w.bots.filter((b) => !b.unlisted).map((b) => ({ id: b.id, uid: `uid-${b.id}`, name: b.name, realm: b.realm ?? PERSONAL, session_id: b.session_id ?? '', allowed_agents: [] })), meta: { total: w.bots.filter((b) => !b.unlisted).length } });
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
