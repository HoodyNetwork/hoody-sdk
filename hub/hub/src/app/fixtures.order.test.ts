// The whole-Hub run loads every page's default rules; the page being opened must answer first.
import { beforeAll, describe, expect, it } from 'vitest';
import { agent, computerLifecycleRoute, fixtureWorld, type FixtureRequest, type FixtureRule } from '@core';
import { coreFixtures } from '@core/fixtures';
import { chatRules, chatWorld } from '../pages/ai/parts/fixtures.chats';
import { sandboxRoutes } from '../pages/programs/sandbox/routes';
import { bootPageOrder, loadCoreRules, loadFixtures, resetFixtureServers, stateRules } from './fixtures';

// The first load of a page's fixtures transforms its whole import tree cold, which under load outlives a test's own
// timeout: load the four pages once here, with the import's own budget (loadFixtures keeps them).
beforeAll(async () => {
  await Promise.all(['home', 'guide', 'computers', 'board', 'ai', 'bots'].map((id) => loadFixtures(id)));
}, 120_000);

describe('bootPageOrder', () => {
  const ids = ['home', 'guide', 'computers', 'keys'];
  it('puts the page named by the hash first, keeping the rest in order', () => {
    expect(bootPageOrder(ids, '#/computers')).toEqual(['computers', 'home', 'guide', 'keys']);
    expect(bootPageOrder(ids, '#/keys?sel=a')).toEqual(['keys', 'home', 'guide', 'computers']);
    expect(bootPageOrder(ids, '#/computers/servers')[0]).toBe('computers');
  });
  it('leaves the order alone for an unknown, empty or missing hash', () => {
    expect(bootPageOrder(ids, '')).toEqual(ids);
    expect(bootPageOrder(ids, '#/')).toEqual(ids);
    expect(bootPageOrder(ids, '#/nowhere')).toEqual(ids);
  });
  it('does not mutate its input', () => {
    const copy = [...ids];
    bootPageOrder(copy, '#/keys');
    expect(copy).toEqual(ids);
  });
});

/** A page's own rules for one state, or for its first one, as its file gives them. */
const ownRules = async (id: string, state?: string): Promise<FixtureRule[]> => {
  const fx = (await loadFixtures(id)) as unknown as { default: string; states: Record<string, unknown> };
  return stateRules(fx.states[state ?? fx.default]);
};
/** What the first rule that fits a request answers. The Hub wraps rules (samplePower), so tests compare answers, not rules. */
const answerOf = async (rules: readonly FixtureRule[], fits: (r: FixtureRule) => boolean, req: Partial<FixtureRequest>) => {
  const asked = { query: {}, target: null, ...req } as unknown as FixtureRequest;
  const rule = rules.find((r) => fits(r) && (!r.when || r.when(asked)));
  return typeof rule?.answer === 'function' ? await rule.answer(asked) : rule?.answer;
};

describe('rule order under the whole-Hub run', () => {
  it('the opened page answers the computer list before Home and Guide do', async () => {
    const list = (rules: readonly FixtureRule[]) => answerOf(rules, (r) => r.route.method === 'GET' && r.route.path === '/computers', { path: '/computers' });
    const own = await list(await ownRules('computers'));
    expect(own).toBeDefined();
    expect(await list(await loadCoreRules(bootPageOrder(['home', 'guide', 'computers'], '#/computers'), null))).toEqual(own);
    expect(await list(await loadCoreRules(bootPageOrder(['home', 'guide', 'computers'], '#/home'), null))).not.toEqual(own);
  });
});

// loadCoreRules order: core answers from the first matching rule, so in the whole-Hub run (every
// page visible, nav order) a page that has the asked ?fx= state must put its rules before another page's
// default. Computers (nav 20) answers a computer Start with success by default; Board (nav 50) names the
// state powerUnknown, whose Start answers 502 (may have gone through).
const startAnswer = (rules: readonly FixtureRule[]) => answerOf(rules, (r) => r.route === computerLifecycleRoute, { path: `/computers/${fixtureWorld.computers[0]!.id}/start` });
const routesOf = (rules: readonly FixtureRule[]) => rules.map((r) => r.route);

describe('loadCoreRules: the asked state wins over other pages’ defaults', () => {
  it('a page that has the state answers first, whatever the page order', async () => {
    expect((await startAnswer(await loadCoreRules(['computers', 'board'], 'powerUnknown')))?.status).toBe(502);
    expect((await startAnswer(await loadCoreRules(['board', 'computers'], 'powerUnknown')))?.status).toBe(502);
  });

  it('with no page having the state, every page gives its default in page order', async () => {
    const rules = await loadCoreRules(['computers', 'board'], 'no-such-state');
    const start = await startAnswer(rules);
    expect(start).toBeDefined();
    expect(start?.status ?? 200).toBeLessThan(300);
    const own = [...await ownRules('computers'), ...await ownRules('board')];
    expect(routesOf(rules).slice(0, own.length)).toEqual(routesOf(own));
  });

  it('every page’s rules are still there (defaults after the named state)', async () => {
    const both = await loadCoreRules(['computers', 'board'], 'powerUnknown');
    const own = [...await ownRules('board', 'powerUnknown'), ...await ownRules('computers')];
    expect(routesOf(both).slice(0, own.length)).toEqual(routesOf(own));
  });
});

// The Computers page's sample list of programs answers before the Programs page's own: what Run a program added must stand
// in it too, or the new program's page says "being added" for ever.
describe('a program added in the sample', () => {
  const on = (id: string, more: object = {}) => ({ path: '', query: {}, target: { container: { id } }, ...more }) as unknown as FixtureRequest;
  const ask = async (rules: readonly FixtureRule[], end: string, req: FixtureRequest) => {
    const rule = rules.find((r) => r.route.path.endsWith(end) && r.route.scope === 'kit' && (!r.when || r.when(req)));
    return (typeof rule?.answer === 'function' ? await rule.answer(req) : rule?.answer) as { body: { programs?: { id: number; name: string }[]; program?: { id: number } } };
  };
  // atlas is in use; borealis and granite have programs of their own, listed by the Computers page's sample.
  it.each([
    ['atlas', 'granite', ['computers', 'programs']], ['borealis', 'atlas', ['computers', 'programs']], ['granite', 'borealis', ['computers', 'programs']],
    // The Programs page's own list answers: it was opened first, or alone.
    ['borealis', 'atlas', ['programs', 'computers']], ['borealis', 'atlas', ['programs']],
  ])('added on %s it stands once in that list beside what was there, and not on %s (%s)', async (where, not, pages) => {
    await resetFixtureServers(['programs']);
    const rules = await loadCoreRules(pages, null);
    const idOf = (name: string) => fixtureWorld.computers.find((c) => c.name === name)!.id;
    const [here, other] = [idOf(where), idOf(not)];
    const all = async (id: string) => (await ask(rules, '/programs/overview', on(id))).body.programs ?? [];
    const names = async (id: string) => (await all(id)).filter((p) => p.name === 'my-new-one').map((p) => p.id);
    const before = (await all(here)).map((p) => p.id);
    expect(await names(here)).toEqual([]);
    const add = rules.find((r) => r.route === sandboxRoutes.add)!;
    const said = await (add.answer as (r: FixtureRequest) => Promise<{ body: { program: { id: number } } }>)(on(here, { body: { name: 'my-new-one', boot: true } }));
    expect(before).not.toContain(said.body.program.id);
    expect(await names(here)).toEqual([said.body.program.id]);
    expect((await all(here)).map((p) => p.id)).toEqual(expect.arrayContaining(before));
    expect(await names(other)).toEqual([]);
    await resetFixtureServers(['programs']);
    expect(await names(here)).toEqual([]);
  });
});

// GET /sessions/:id is one route for the AI page's chats and a Bot's own session. A click from Home or AI keeps the
// order it booted with, so a page must answer for its own sessions only: with a 404 for all others, Chief's approval card
// lost its command when the Bots page was reached by a click, and an AI chat its row when the Hub was opened on Bots.
describe('one session reads the same whichever page the Hub was opened on', () => {
  const read = (rules: readonly FixtureRule[], id: string) => {
    const req = { path: `/sessions/${id}`, query: {}, target: null } as unknown as FixtureRequest;
    const rule = rules.find((r) => r.route === agent.agentRoutes.session && (!r.when || r.when(req)));
    return (typeof rule?.answer === 'function' ? rule.answer(req) : rule?.answer) as { status?: number; body?: { session?: { id?: string }; pending_gate?: { params?: { command?: string } } } } | undefined;
  };
  it.each(['#/home', '#/ai', '#/bots', ''])('opened on %s', async (hash) => {
    const rules = await loadCoreRules(bootPageOrder(['home', 'ai', 'bots', 'board'], hash), null);
    expect(read(rules, 'sess-chief')?.body?.pending_gate?.params?.command).toBe('npm install && npm run build');
    expect(read(rules, 's-wait')?.body?.session?.id).toBe('s-wait');
    // One nobody has is left to core, whose sample rules stand last and say 404.
    expect(read(rules, 's-nobody')).toBeUndefined();
    expect(read(coreFixtures.states.default, 's-nobody')?.status).toBe(404);
  });
  it('a chat only a waiting request names is still the AI page\'s to answer: gone', () => {
    const rules = chatRules({ world: { ...chatWorld(), gates: [{ session_id: 's-ghost' }] } });
    expect(read(rules, 's-ghost')?.status).toBe(404);
    expect(read(rules, 's-nobody')).toBeUndefined();
  });
});
