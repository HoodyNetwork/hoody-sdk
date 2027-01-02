// shut-out.ts: which computers the access rules keep this Hub out of and why, what is read for it, and what never counts as one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { setIdentity, bump } from './ctx';
import { bootFixtureCore, fixtureSession } from './fixture-boot';
import { edgeWorld, type EdgeScene, type EdgeWorld } from './fixtures.edge';
import { computersPage } from './power';
import { defineRoute } from './routes';
import { askShutOut, onShutOut, probeShutOut, readShutOutAgain, resetShutOut, rulesChanged, shutOut, shutWhole, type ShutOut } from './shut-out';
import { buildPortUrl } from './hosts';
import { dropRefusal, noteShutAnswer, noteShutRows, noteShutSilence, refusalOf } from './shut-note';
import { answers, reply, type FixtureAnswer, type FixtureRule } from './transport';
import { fixtureWorld } from './world';

const agent = defineRoute({ method: 'GET', path: '/shut-out-test', scope: 'agent', realm: 'none' });
const files = defineRoute({ method: 'GET', path: '/api/v1/files/shut-out-test', scope: 'kit', kit: 'files', index: 1 });
const PROJECT = fixtureWorld.projects[0]!;

let world: EdgeWorld;
let own: FixtureAnswer;
function boot(scene: EdgeScene, rules: readonly FixtureRule[] = []): void {
  resetShutOut();
  world = edgeWorld(scene);
  own = answers.ok({});
  bootFixtureCore({ edge: world, rules: [...rules, reply(agent, () => own), reply(files, () => own)] });
}
const targetOf = (id: string) => ({ project: { id: world.project }, container: { id, server_name: fixtureWorld.computers.find((c) => c.id === id)!.server_name } });
const call = (id: string, route = agent): Promise<unknown> => api(route, { target: targetOf(id) }).then(() => 'in', (e: { code?: string }) => e.code);
const settled = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
/** The list of computers was read, every computer of the scene refuses one call, and its notice is on screen. */
async function refuseAll(): Promise<readonly ShutOut[]> {
  await computersPage.fetch();
  for (const id of world.computers) await call(id);
  askShutOut(world.computers);
  await settled();
  return world.computers.map((id) => shutOut(id)!);
}
const asked = (): string[] => world.sent.map((x) => `${x.method} ${x.path.replace(/[0-9a-f]{24}/g, (id) => (id === world.project ? '<project>' : fixtureWorld.computers.find((c) => c.id === id)!.name))}`).sort();

beforeEach(() => boot('six'));
afterEach(() => resetShutOut());

describe('six computers of one project that lets only the group admin in', () => {
  it('names the project and the group, and which computers also have rules of their own', async () => {
    const all = await refuseAll();
    expect(all.map((x) => x.at)).toEqual(Array(6).fill('known'));
    expect(all.map((x) => x.kind)).toEqual(Array(6).fill('rules'));
    expect(all.map((x) => x.where)).toEqual(['project', 'both', 'project', 'project', 'both', 'project']);
    expect(all.map((x) => x.may)).toEqual(Array(6).fill('owner'));
    expect(all[0]).toMatchObject({ project: PROJECT.id, projectName: PROJECT.name, lets: [{ name: 'admin', kind: 'token' }] });
  });

  it('reads the project rules once and a computer’s rules only where it has some', async () => {
    await refuseAll();
    askShutOut(world.computers);
    for (const id of world.computers) await call(id);
    await settled();
    expect(asked()).toEqual(['GET /computers/borealis/proxy/permissions', 'GET /computers/granite/proxy/permissions', 'GET /projects/<project>/proxy/permissions']);
  });

  it('reads nothing before a computer refused, and nothing while no notice asks', async () => {
    askShutOut(world.computers);
    await settled();
    expect(world.sent).toEqual([]);
    expect(shutOut(world.computers[0]!)).toBeNull();
    await call(world.computers[0]!);
    await settled();
    expect(shutOut(world.computers[1]!)).toBeNull();
  });

  it('says that it is still reading until the answer is there', async () => {
    await call(world.computers[0]!);
    expect(shutOut(world.computers[0]!)).toMatchObject({ at: 'reading', where: null, lets: [] });
  });

  it('a website open to everyone is no way in: whoever else gets in is named, and it is said that only websites are open', async () => {
    const site = { 'hub-open': { type: 'ip', range: '0.0.0.0/0' } }, opens = { 'hub-open': { http: [8080] } };
    world.saveProject((d) => ({ ...d, groups: { ...d.groups, ...site }, permissions: { ...d.permissions, ...opens } }));
    expect((await refuseAll())[0]).toMatchObject({ kind: 'rules', closed: true, sites: true, lets: [{ name: 'admin' }] });
    world.saveProject((d) => ({ ...d, groups: site, permissions: opens }));
    rulesChanged({ project: world.project });
    expect((await refuseAll())[0]).toMatchObject({ kind: 'rules', closed: true, sites: true, lets: [] });
  });

  it('keeps no credential of a rule', async () => {
    const all = await refuseAll();
    expect(JSON.stringify(all)).not.toContain('not-shown');
  });

  it('is over once the program answers', async () => {
    await refuseAll();
    const id = world.computers[0]!;
    world.saveProject((d) => ({ ...d, default: 'allow' }));
    expect(await call(id)).toBe('in');
    expect(shutOut(id)).toBeNull();
    expect(shutOut(world.computers[2]!)).not.toBeNull();
  });

  it('tells whoever listens, once per change', async () => {
    let n = 0;
    const off = onShutOut(() => { n++; });
    await call(world.computers[0]!);
    const first = n;
    expect(first).toBeGreaterThan(0);
    await call(world.computers[0]!);
    expect(n).toBe(first);
    off();
  });
});

describe('where the rule stands', () => {
  it('a rule of the computer alone: no project rule is read', async () => {
    boot('own');
    const all = await refuseAll();
    expect(all[0]).toMatchObject({ kind: 'rules', where: 'computer', lets: [{ name: 'admin', kind: 'token' }] });
    expect(asked()).toEqual(['GET /computers/atlas/proxy/permissions', 'GET /computers/borealis/proxy/permissions']);
  });

  it('both: the groups of both, the project’s first', async () => {
    boot('both');
    const all = await refuseAll();
    expect(all[0]).toMatchObject({ where: 'both', lets: [{ name: 'admin' }, { name: 'team' }] });
  });

  it('links switched off is its own reason: no group opens them', async () => {
    boot('off');
    expect((await refuseAll())[0]).toMatchObject({ kind: 'linksOff', where: 'project' });
  });

  it('a script on the address that refuses is its own reason', async () => {
    boot('script');
    expect((await refuseAll())[0]).toMatchObject({ kind: 'script' });
  });

  it('a script that refuses one address of a program: the others answering does not end it, only that address does', async () => {
    boot('script');
    const id = world.computers[0]!, t = targetOf(id), at = (path: string) => `${buildPortUrl(t.project, t.container, 'agent', 1)}${path}`;
    const refuse = (): void => noteShutAnswer(t, at('/a?x=1'), 403, 'ACCESS_DENIED_BY_RULE');
    let told = 0;
    refuse();
    expect(shutWhole(id)).toBe(true);
    const off = onShutOut(() => { told++; });
    for (let i = 0; i < 5; i++) { noteShutAnswer(t, at('/b'), 200, null); refuse(); }
    expect(shutOut(id)).toMatchObject({ kind: 'script' });
    expect(shutWhole(id)).toBe(false);
    expect(told).toBe(1);
    noteShutAnswer(t, at('/a?x=2'), 200, null);
    expect(shutOut(id)).toBeNull();
    off();
  });

  it('beside a program that the rules refuse whole, one partly refused changes nothing: no page is told again and again', () => {
    const id = world.computers[0]!, t = targetOf(id), at = (program: string, path: string) => `${buildPortUrl(t.project, t.container, program, 1)}${path}`;
    noteShutAnswer(t, at('agent', '/a'), 403, 'ACCESS_DENIED_BY_RULE');
    noteShutAnswer(t, at('cron', '/x'), 403, 'ACCESS_DENIED');
    const seen: boolean[] = [], off = onShutOut(() => { seen.push(shutWhole(id)); });
    for (let i = 0; i < 5; i++) {
      noteShutAnswer(t, at('agent', '/b'), 200, null);
      noteShutAnswer(t, at('cron', '/x'), 403, 'ACCESS_DENIED');
      noteShutAnswer(t, at('agent', '/a'), 403, 'ACCESS_DENIED_BY_RULE');
    }
    expect(seen).toEqual([true]);
    off();
  });

  it('the person’s Try again forgets a script’s refusal, not one of the rules', async () => {
    boot('script');
    await refuseAll();
    readShutOutAgain(world.computers);
    expect(shutOut(world.computers[0]!)).toBeNull();
    boot('six');
    await refuseAll();
    readShutOutAgain(world.computers);
    expect(shutOut(world.computers[0]!)).toMatchObject({ kind: 'rules' });
  });

  it('no rule lets the Hub in: any good answer of the program ends that', () => {
    const id = world.computers[0]!, t = targetOf(id), at = (path: string) => `${buildPortUrl(t.project, t.container, 'agent', 1)}${path}`;
    noteShutAnswer(t, at('/a'), 403, 'ACCESS_DENIED');
    expect(shutWhole(id)).toBe(true);
    noteShutAnswer(t, at('/b'), 200, null);
    expect(shutOut(id)).toBeNull();
  });
});

describe('who can change it', () => {
  it('somebody else’s project: no rule is read, the words name its owner', async () => {
    boot('member');
    const all = await refuseAll();
    expect(all[0]).toMatchObject({ at: 'known', may: 'member', projectName: PROJECT.name, lets: [] });
    expect(world.sent).toEqual([]);
  });

  it('an access key: nothing is read at all', async () => {
    boot('six', [fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read', 'resources.proxy_aliases'] })]);
    const all = await refuseAll();
    expect(all[0]).toMatchObject({ at: 'known', may: 'key', lets: [] });
    expect(world.sent).toEqual([]);
  });

  it('a read that failed is said as unread, and only asked again when told to', async () => {
    const { hoody } = world;
    world.hoody = (r) => (r.path.startsWith('/projects/') ? { status: 500, body: { error: 'SERVER_ERROR' } } : hoody(r));
    let all = await refuseAll();
    expect(all[0]).toMatchObject({ at: 'unread' });
    world.hoody = hoody;
    askShutOut(world.computers);
    await settled();
    expect(shutOut(world.computers[0]!)).toMatchObject({ at: 'unread' });
    readShutOutAgain(world.computers);
    await settled();
    all = world.computers.map((id) => shutOut(id)!);
    expect(all[0]).toMatchObject({ at: 'known', may: 'owner' });
  });
});

describe('the rules change', () => {
  afterEach(() => { vi.useRealTimers(); });
  const saveRoute = defineRoute({ method: 'PATCH', path: '/computers/:id/proxy/permissions/default', scope: 'realm', secret: true, ifMatch: true, body: ['default'] });
  /** The rules of one computer are saved by whichever part of the Hub does it. */
  const save = (id: string, value: 'allow' | 'deny'): Promise<unknown> =>
    api(saveRoute, { params: { id }, body: { default: value }, ifMatch: `file:v${world.ownDoc(id)?.file_version ?? 0}` });

  it('a computer that lets the Hub in by then is over by itself; the others stay', async () => {
    await refuseAll();
    const id = world.computers[0]!;
    vi.useFakeTimers();
    void save(id, 'allow');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(world.ownDoc(id)?.default).toBe('allow');
    expect(shutOut(id)).not.toBeNull();
    await vi.advanceTimersByTimeAsync(3_500);
    expect(shutOut(id)).toBeNull();
    expect(shutOut(world.computers[2]!)).toMatchObject({ kind: 'rules' });
  });

  it('says that the saved rules let the Hub in while they are not in force, and reads the computer a few times only', async () => {
    resetShutOut();
    world = edgeWorld('one', { lagMs: 3_600_000 });
    bootFixtureCore({ edge: world, rules: [reply(agent, () => own)] });
    const id = world.computers[0]!;
    await refuseAll();
    vi.useFakeTimers();
    void save(id, 'allow');
    await vi.advanceTimersByTimeAsync(1_000);
    askShutOut([id]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(shutOut(id)).toMatchObject({ at: 'known', closed: false });
    const before = world.calls.length;
    await vi.advanceTimersByTimeAsync(600_000);
    askShutOut([id]);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(world.calls.length - before).toBe(5);
    expect(shutOut(id)).not.toBeNull();
  });

  it('a write that keeps the Hub out shows the new reason', async () => {
    boot('own');
    await refuseAll();
    const id = world.computers[0]!;
    world.saveOwn(id, (d) => ({ ...d, groups: { night: { type: 'ip', range: '203.0.113.7/32' } }, permissions: { night: { '*': true } } }));
    await save(id, 'deny');
    askShutOut([id]);
    await settled();
    expect(shutOut(id)).toMatchObject({ lets: [{ name: 'night', kind: 'ip', range: '203.0.113.7/32' }] });
  });
});

describe('what is no access rule', () => {
  it.each([
    ['its own error', { status: 404, body: { error: 'NOT_FOUND' } }, false],
    ['its own 403', { status: 403, body: { error: 'forbidden' } }, false],
    ['a program behind the address that gives no answer', { status: 502, headers: { 'x-hoody-error-code': 'BACKEND_UNREACHABLE' }, body: { errorCode: 'BACKEND_UNREACHABLE' } }, false],
    ['rules still on their way', { status: 503, headers: { 'x-hoody-error-code': 'ACCESS_RULES_PENDING' }, body: { errorCode: 'ACCESS_RULES_PENDING' } }, true],
    ['too many requests', { status: 429, body: { error: 'RATE_LIMIT_EXCEEDED' } }, true],
  ] as const)('a program that refused and then answers with %s', async (_n, answer, still) => {
    await refuseAll();
    const id = world.computers[0]!;
    world.saveProject((d) => ({ ...d, default: 'allow' }));
    own = answer;
    await call(id);
    expect(shutOut(id) !== null).toBe(still);
  });

  it.each([
    ['a program’s own 403', { status: 403, body: { error: 'forbidden' } }],
    ['a program that answers with a code of its own', { status: 403, body: { code: 'FORBIDDEN' } }],
    ['rules that are still on their way', { status: 503, headers: { 'x-hoody-error-code': 'ACCESS_RULES_PENDING' }, body: { error: 'Access rules are being applied.', errorCode: 'ACCESS_RULES_PENDING' } }],
    ['a program that fails', { status: 502, body: { error: 'BAD_GATEWAY' } }],
  ] as const)('%s', async (_n, answer) => {
    boot('open');
    own = answer;
    const id = world.computers[0]!;
    await call(id);
    await call(id, files);
    expect(shutOut(id)).toBeNull();
  });
});

describe('a place that calls none of a computer’s programs by itself (its own page)', () => {
  const scoped = () => computersPage.fetch();
  it('asked before the list of computers was read: it is told when the list says that there are rules, and the question then goes out', async () => {
    const id = world.computers[0]!, ask = (): void => { probeShutOut(targetOf(id)); };
    ask();
    await settled();
    expect(shutOut(id)).toBeNull();
    const off = onShutOut(ask);
    await scoped();
    await settled();
    off();
    askShutOut([id]);
    await settled();
    expect(shutOut(id)).toMatchObject({ at: 'known', closed: true });
  });

  it('no answer to go by: it asks again by itself, a few times and no more', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const id = world.computers[0]!, { toProgram } = world;
      let calls = 0;
      world.toProgram = () => { calls++; return { status: 503, headers: { 'x-hoody-error-code': 'ACCESS_RULES_PENDING' }, body: { errorCode: 'ACCESS_RULES_PENDING' } }; };
      void scoped();
      await vi.advanceTimersByTimeAsync(100);
      probeShutOut(targetOf(id));
      await vi.advanceTimersByTimeAsync(55_000);
      expect(calls).toBe(3);
      expect(shutOut(id)).toBeNull();
      world.toProgram = toProgram;
      await vi.advanceTimersByTimeAsync(20_000);
      probeShutOut(targetOf(id));
      await vi.advanceTimersByTimeAsync(1_000);
      expect(shutOut(id)).not.toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('rules saved since: it asks again without waiting for the minute that keeps it from asking twice', async () => {
    boot('one');
    const [id] = world.computers;
    world.saveProject((d) => ({ ...d, default: 'allow' }));
    await scoped();
    probeShutOut(targetOf(id!));
    await settled();
    expect(shutOut(id!)).toBeNull();
    world.saveProject((d) => ({ ...d, default: 'deny' }));
    rulesChanged({ project: world.project });
    await scoped();
    probeShutOut(targetOf(id!));
    await settled();
    expect(shutOut(id!)).not.toBeNull();
  });
});

describe('a Hub opened from disk: a computer was silent before the list said whether it has rules', () => {
  const rows = (id: string, scope: string): void => noteShutRows([{ id, proxy_permissions_scope: scope }]);
  const place = () => {
    const id = world.computers[0]!, t = targetOf(id), at = (program: string) => `${buildPortUrl(t.project, t.container, program, 1)}/a`;
    return { id, t, at, says: () => refusalOf(id) && Object.fromEntries(refusalOf(id)!.programs) };
  };
  it('the silence waits for the list: with rules it is a question for them, and it is noted once', () => {
    const { id, t, at, says } = place();
    noteShutSilence(t, at('agent'));
    noteShutSilence(t, at('notes'));
    expect(says()).toBeUndefined();
    rows(id, 'project');
    expect(says()).toEqual({ 'agent-1': 'silent', 'notes-1': 'silent' });
    noteShutAnswer(t, at('agent'), 200, null);
    noteShutAnswer(t, at('notes'), 200, null);
    rows(id, 'both');
    expect(says()).toBeUndefined();
  });
  it('without rules it is none, also when some are set later', () => {
    const { id, t, at, says } = place();
    noteShutSilence(t, at('agent'));
    rows(id, 'none');
    rows(id, 'project');
    expect(says()).toBeUndefined();
  });
  it('a program that answered since is not silent, and one that refused keeps its own reason', () => {
    const { id, t, at, says } = place();
    for (const p of ['agent', 'notes', 'files']) noteShutSilence(t, at(p));
    noteShutAnswer(t, at('agent'), 200, null);
    noteShutAnswer(t, at('notes'), 403, 'ACCESS_DENIED');
    rows(id, 'project');
    expect(says()).toEqual({ 'notes-1': 'rules', 'files-1': 'silent' });
  });
  it('an answer that decides nothing leaves it waiting', () => {
    const { id, t, at, says } = place();
    noteShutSilence(t, at('agent'));
    noteShutSilence(t, at('notes'));
    noteShutAnswer(t, at('agent'), 429, null);
    noteShutAnswer(t, at('notes'), 503, 'COMPUTER_STARTING');
    rows(id, 'project');
    expect(says()).toEqual({ 'agent-1': 'silent', 'notes-1': 'silent' });
  });
  it.each(['computer', 'project'] as const)('rules saved for the %s: a silence from before counts no more, one from after waits for the next list', (of) => {
    const { id, t, at, says } = place();
    const saved = (): void => rulesChanged(of === 'computer' ? { computer: id } : { project: world.project });
    noteShutSilence(t, at('agent'));
    saved();
    rows(id, 'project');
    expect(says()).toBeUndefined();
    saved();
    if (of === 'project') resetShutOut();
    noteShutSilence(t, at('notes'));
    rows(id, 'project');
    expect(says()).toEqual({ 'notes-1': 'silent' });
  });
  it('rules saved for another project leave it waiting', () => {
    const { id, t, at, says } = place();
    noteShutSilence(t, at('agent'));
    rulesChanged({ project: 'e'.repeat(24) });
    rows(id, 'project');
    expect(says()).toEqual({ 'agent-1': 'silent' });
  });
  it('a computer that let the Hub in since, and another account: nothing is left of it', () => {
    const { id, t, at, says } = place();
    noteShutSilence(t, at('agent'));
    dropRefusal(id);
    rows(id, 'project');
    expect(says()).toBeUndefined();
    resetShutOut();
    noteShutSilence(t, at('agent'));
    bump('test');
    setIdentity({ id: '64f0be000000000000000009', username: 'bob', email: 'bob@example.com', banned: false });
    rows(id, 'project');
    expect(says()).toBeUndefined();
  });
});

describe('another account', () => {
  it('knows nothing of the one before, and an answer that comes late changes nothing', async () => {
    for (const id of world.computers) await call(id);
    askShutOut(world.computers);
    bump('test');
    setIdentity({ id: '64f0be000000000000000009', username: 'bob', email: 'bob@example.com', banned: false });
    await settled();
    expect(shutOut(world.computers[0]!)).toBeNull();
  });
});
