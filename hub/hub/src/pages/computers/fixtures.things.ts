// What runs on each sample computer: its own programs, chats, Bots and VMs, so no two look alike. atlas keeps the answers the
// tests and the AI page's own samples know; everything here is about the others, and the VMs of both kinds.
import { answers, botsListRoute, capture, chatListRoutes, fixtureAgentDoing, fixtureWorld as W, programRoutes, reply, type FixtureRequest, type FixtureRule } from '@core';
import { sampleTaskStops } from '../ai/parts/sampleStops';
import { vmCapsOf, vmCapsRoute, vmListRoute } from '../vms/fixtures.links';
import type { Computer } from './types';

const ATLAS = W.current.id;
const MIN = 60_000;
const iso = (now: number, ago: number) => new Date(now - ago * MIN).toISOString();

type Prog = [name: string, port: number | null, status?: 'running' | 'fatal' | 'stopped'];
interface Chat { id: string; name: string; ago: number; works?: true; waits?: true }
interface Things { programs: readonly Prog[]; chats?: readonly Chat[]; bots?: readonly string[] }

// Only chats the AI page can open (pages/ai/parts/fixtures.chats.ts, elsewhereChats), and no Bot: every sample Bot lives on atlas
// (pages/bots/fixtures.ts, wholeHub). A row that leads nowhere is worse than none.
const BY_NAME: Readonly<Record<string, Things>> = {
  borealis: {
    programs: [['staging-api', 8080], ['redis', 6379], ['image-queue', null]],
    chats: [{ id: 'b-restart', name: 'Restart the staging web server', ago: 25, waits: true }, { id: 'b-banner', name: 'Make the start page banner load faster', ago: 4, works: true }],
  },
  granite: { programs: [['postgres', 5432], ['metrics', 9090]], chats: [{ id: 'g-backup', name: "Check last night's database backup", ago: 180 }] },
  harbor: { programs: [['docs-preview', 4000]] },
};
/** juniper was made without the Hoody Kit: nothing on it can be read. */
const NONE: Things = { programs: [] };
const JUNIPER = 'c0a71500000000000000013a';
/** The many computers of the long list, each with one of these. */
const POOL: readonly Things[] = [
  { programs: [['game-server', 7777], ['match-finder', 7780]] },
  { programs: [['relay', 9000]], chats: [{ id: 'p-offline', name: 'Offline mode for the relay CLI', ago: 9, works: true }] },
  { programs: [['sync-engine', 4433], ['sync-worker', null]] },
  { programs: [['gitea', 3000], ['build-runner', null]] },
  { programs: [['grafana', 3001], ['loki', 3100]] },
  { programs: [] },
  { programs: [['vector-search', 6333]], bots: ['paper-reader'] },
  { programs: [['demo-app', 5173], ['mail-preview', 8025]] },
];
const nameOf = new Map(W.computers.map((c) => [c.id, c.name]));
const thingsOf = (r: FixtureRequest): Things => {
  const id = r.target?.container.id ?? '';
  const own = id === JUNIPER ? NONE : BY_NAME[nameOf.get(id) ?? ''];
  return own ?? POOL[[...id].reduce((n, x) => (n * 31 + x.charCodeAt(0)) % 9973, 7) % POOL.length]!;
};
const others = { when: (r: FixtureRequest) => !!r.target && r.target.container.id !== ATLAS };
/** The realm that was asked for: a computer in two realms answers each with its own. */
const realmOf = (r: FixtureRequest) => {
  const { realm } = capture();
  return realm && realm !== 'all' ? realm : W.computers.find((c) => c.id === r.target?.container.id)?.realm_ids[0] ?? W.realms[0]!.id;
};

/** Three days at most: no program runs longer than its computer, which started a little over three days ago. */
const UP = (i: number): number => 86_400 * Math.max(1, 3 - i);
const program = ([name, port, status = 'running']: Prog, i: number) => ({
  id: 20 + i, name, hoody_kit: false, states_known: true, status, boot: true, ...(status === 'running' ? { uptime_s: UP(i) } : {}),
  instances: port !== null && status === 'running' ? [{ port, status, uptime_s: UP(i) }] : [],
});
/** The chats as they stand now: one answered, written to or stopped in this visit does here what it does on its own page. */
const chatsNow = (r: FixtureRequest) => (thingsOf(r).chats ?? []).map(({ works, waits, ...c }) => {
  const now = fixtureAgentDoing(r.target?.container.id ?? '', c.id) ?? (sampleTaskStops.has(c.id) ? 'idle' : null);
  return { ...c, works: now === null ? works === true : now === 'running', waits: now === null ? waits === true : now === 'waiting' };
});
const sessions = (now: number) => (r: FixtureRequest) => {
  const realm = realmOf(r);
  const items = chatsNow(r).map((c) => ({
    id: c.id, realm, name: c.name, first_message: c.name, cwd: '/home/ada/projects', model: 'hoody-ai/hoody-free', state: c.works ? 'running' : 'idle',
    started_at: iso(now, c.ago + 60), last_request_at: iso(now, c.ago), ...(c.waits ? { pending_gate: true } : {}),
  }));
  return answers.ok({ items, meta: { total: items.length } });
};
const gates = (r: FixtureRequest) => {
  const items = chatsNow(r).filter((c) => c.waits).map((c) => ({ id: `gate-${c.id}`, session_id: c.id, realm: realmOf(r) }));
  return answers.ok({ items, meta: { total: items.length } });
};

/** The VMs, by the computer: two on atlas, one on granite. */
const VMS: Readonly<Record<string, readonly { name: string; vm_id: string; phase: string; state: string }[]>> = {
  atlas: [{ name: 'web-1', vm_id: '0195c0de00000001', phase: 'committed', state: 'Running' }, { name: 'win11', vm_id: '0195c0de00000002', phase: 'committed', state: 'Stopped' }],
  granite: [{ name: 'replica', vm_id: '0195c0de00000041', phase: 'committed', state: 'Running' }],
};
/** The sample computers with KVM on where they hold VMs (both stand on a whole machine). */
export const withVms = (rows: readonly Computer[]): Computer[] => rows.map((c) => (VMS[c.name] ? { ...c, kvm: true } : c));

const vmsOf = (r: FixtureRequest) => VMS[nameOf.get(r.target?.container.id ?? '') ?? ''] ?? [];

/** A state whose chats and Bots the AI page's state of the same name tells (hundreds). */
export const chatsElsewhere = (rules: readonly FixtureRule[]): FixtureRule[] => {
  const lists: ReadonlySet<unknown> = new Set([chatListRoutes.sessions, chatListRoutes.sessionsHere, chatListRoutes.gates, chatListRoutes.gatesHere, botsListRoute]);
  return rules.filter((r) => !lists.has(r.route));
};

/** `now`: the moment every time here counts back from. fixtures.ts gives the one of all pages, so a chat that two of them list has one time. */
export const thingRules = (now = Date.now()): FixtureRule[] => [
  reply(programRoutes.overview, (r) => answers.ok({ programs: thingsOf(r).programs.map(program), features: ['restart', 'boot_switch'] }), others),
  reply(chatListRoutes.sessions, sessions(now), others),
  reply(chatListRoutes.sessionsHere, sessions(now), others),
  reply(chatListRoutes.gates, gates, others),
  reply(chatListRoutes.gatesHere, gates, others),
  reply(botsListRoute, (r) => {
    const items = (thingsOf(r).bots ?? []).map((id) => ({ id, name: id, realm: realmOf(r), pending_gate: null, last_activity: iso(now, 12) }));
    return answers.ok({ items, suspended_count: 0, meta: { total: items.length } });
  }, others),
  reply(vmListRoute, (r) => answers.ok(vmsOf(r))),
  reply(vmCapsRoute, async (r) => answers.ok(await vmCapsOf(vmsOf(r)))),
];
