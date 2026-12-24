// Every state case draws its own state (goldens.ts casesOf / worldBoot, same-as-default.ts):
//   - a case carries the world it is seen in (a shot's `realm` / `computer: false`, a state's `stateOpens`) and the
//     render boots that world, so a setup state of Home is its setup panel and not the realm the fixtures boot;
//   - a state whose frames equal the page's default at every size fails (`state-same-as-default`) unless the page
//     allowance lists it, and a listed row that no longer happens fails as stale.
import { afterAll, describe, expect, test } from 'bun:test';
// The page-gate tests below pin the fixture clock: the real clock goes back to the next file of the process.
afterAll(async () => { (await import('./clock')).thawClock(); });
import fs from 'node:fs';
import path from 'node:path';
import computerStrings from '../../src/pages/computers/strings.en.json';
import { casesOf, shotCase, shotSkip, shotWorlds, worldBoot } from './goldens';
import { sameAsDefault, sameAsDefaultProblems } from './same-as-default';

const TMP = path.join(import.meta.dir, '..', '..', '.term-cache', 'tmp', `state-cases-${process.pid}`);
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

const frames = (a: string, b: string): Map<string, string> => new Map([['80x24', a], ['120x40', b]]);

describe('sameAsDefault', () => {
  test('a state is the default only when every size of the default is drawn byte for byte', () => {
    const def = frames('D80\n', 'D120\n');
    const states = new Map([
      ['same', frames('D80\n', 'D120\n')],
      ['narrowOnly', frames('D80\n', 'own\n')],
      ['own', frames('a\n', 'b\n')],
      ['oneSize', new Map([['80x24', 'D80\n']])],
    ]);
    expect(sameAsDefault(def, states)).toEqual(['same']);
    expect(sameAsDefault(undefined, states)).toEqual([]);
    expect(sameAsDefault(new Map(), states)).toEqual([]);
  });

  test('an unlisted state fails, a listed one passes, a row that no longer happens is stale and --update drops it', () => {
    const known = new Set(['a', 'b', 'c']);
    const run = (same: string[], listed: unknown[], o = { complete: true, update: false }) => sameAsDefaultProblems('p', 'allowance.json', same, known, listed, o);
    expect(run(['a'], []).problems.map((p) => p.rule)).toEqual(['state-same-as-default']);
    expect(run(['a'], []).problems[0]!.message).toContain('"a"');
    expect(run(['a'], ['a'])).toEqual({ problems: [], kept: ['a'] });
    const stale = run(['a'], ['a', 'b', 'gone']);
    expect(stale.problems.map((p) => p.rule)).toEqual(['same-as-default-stale', 'same-as-default-stale']);
    expect(stale.problems[0]!.message).toContain('draws its own screen now');
    expect(stale.problems[1]!.message).toContain('no state of the page');
    expect(stale.kept).toEqual(['a']);
    // --update: the stale rows are dropped without a problem; an unlisted state still fails (never added).
    expect(run(['a'], ['a', 'b'], { complete: true, update: true })).toEqual({ problems: [], kept: ['a'] });
    expect(run(['a', 'c'], ['a'], { complete: true, update: true }).problems.map((p) => p.rule)).toEqual(['state-same-as-default']);
    // A run with a crash drew not every case: nothing is known to be stale.
    expect(run([], ['a'], { complete: false, update: false })).toEqual({ problems: [], kept: ['a'] });
    expect(run([], [7, '']).problems.map((p) => p.rule)).toEqual(['same-as-default-malformed']);
  });
});

describe('a case carries its world', () => {
  test('a shot with a realm or no computer is a case, not a skip', () => {
    expect(shotCase({ name: 'kvm', state: 'shared', realm: 'all', path: '/shared' }, '/keys')).toEqual({ name: 'shot-kvm', fx: 'shared', path: '/keys/shared', realm: 'all' });
    expect(shotCase({ name: 'acts', realm: 'all', click: 'Save' }, '/p')).toMatchObject({ name: 'shot-acts', path: '/p', realm: 'all', steps: [{ click: 'Save' }] });
    expect(shotSkip({ name: 'acts', realm: 'all', click: 'Save' })).toBeNull();
    expect(shotSkip({ name: 'none', computer: false, click: 'Save' })).toBeNull();
    // A shot that names only a world opens the page's own path in it.
    expect(shotCase({ name: 'no-computer', computer: false }, '/tunnels')).toEqual({ name: 'shot-no-computer', fx: null, path: '/tunnels', computer: false });
    // No world, no path, no action: still a state case and no shot case.
    expect(shotCase({ name: 'state-only', state: 'failed' }, '/p')).toBeNull();
  });

  test('a shot in another language is no case and says why: the terminal Hub is in English only', async () => {
    expect(shotCase({ name: 'yearly-de', state: 'plans-terms', path: '?term=12', lang: 'de' }, '/billing')).toBeNull();
    expect(shotCase({ name: 'switch-de', path: '?x', lang: 'de', act: [{ waitFor: 'text=Term' }] }, '/billing')).toBeNull();
    expect(shotSkip({ name: 'yearly-ar', path: '?term=12', lang: 'ar' })).toMatch(/English only/);
    expect(shotCase({ name: 'yearly-en', path: '?term=12', lang: 'en' }, '/billing')).toEqual({ name: 'shot-yearly-en', fx: null, path: '/billing?term=12' });
    expect(shotSkip({ name: 'yearly-en', path: '?term=12', lang: 'en' })).toBeNull();
    // A world-only shot in another language gives its state no world.
    expect(shotWorlds([{ name: 'invite-de', state: 'invite', realm: 'all', lang: 'de' }], 'default')).toEqual({});
    // Billing: its de, ar and fr shots are skipped with the reason, the English twins stay cases.
    const skipped: Record<string, string> = {};
    const names = (await casesOf('billing', skipped)).map((c) => c.name);
    for (const n of ['shot-plans-terms-yearly-de', 'shot-plans-terms-yearly-ar', 'shot-checkout-buy-yearly-fr', 'shot-term-switch-de']) {
      expect(names).not.toContain(n);
      expect(skipped[n]).toMatch(/English only/);
    }
    for (const n of ['shot-plans-terms-yearly', 'shot-checkout-buy-yearly', 'shot-term-switch']) expect(names).toContain(n);
  });

  test('Bots: the gate-recovery case is the prompt after the press, never the untouched card under its name', async () => {
    const c = (await casesOf('bots')).find((x) => x.name === 'shot-bot-gate-recovery');
    expect(c?.steps?.[0]).toEqual({ click: 'role=button[name=/^Allow once/]' });
    expect(c?.steps?.at(-1)).toEqual({ waitFor: 'text=may have gone through' });
  });

  test('a state takes the world of its state-only shot: the first, never the default state, never an acting shot', () => {
    const w = shotWorlds([
      { name: 'acting', state: 'invite', realm: 'f1', click: 'Go' },
      { name: 'deep', state: 'invite', realm: 'f2', path: '?x' },
      { name: 'setup-invite', state: 'invite', realm: 'all' },
      { name: 'again', state: 'invite', realm: 'f3' },
      { name: 'pick', state: 'pickOne', computer: false },
      { name: 'default-world', realm: 'all' },
      { name: 'default-named', state: 'default', realm: 'all' },
    ], 'default');
    expect(w).toEqual({ invite: { realm: 'all', shot: 'setup-invite' }, pickOne: { computer: false, shot: 'pick' } });
  });

  test('worldBoot: nothing for the world the fixtures boot, an afterBoot for another', () => {
    expect(worldBoot({})).toEqual({});
    expect(typeof worldBoot({ realm: 'all' }).afterBoot).toBe('function');
    expect(typeof worldBoot({ computer: false }).afterBoot).toBe('function');
  });

  test('Home: the setup states open in All realms; Computers: the Projects states open the Projects view', async () => {
    const home = new Map((await casesOf('home')).map((c) => [c.name, c]));
    for (const s of ['invite', 'held', 'checkRequired', 'review', 'waiting', 'capacity', 'provisioning']) expect(home.get(s)).toMatchObject({ state: true, fx: s, realm: 'all' });
    expect(home.get('pickOne')?.computer).toBe(false);
    // The state case is the state-only shot: it is not drawn a second time under the shot's name.
    expect(home.has('shot-setup-invite')).toBe(false);
    // An acting shot of the same state keeps its own case, in the same world.
    expect(home.get('shot-setup-check-running')).toMatchObject({ fx: 'checkRequired', realm: 'all' });
    const computers = new Map((await casesOf('computers')).map((c) => [c.name, c]));
    expect(computers.get('projectExpired')).toMatchObject({ state: true, path: '/computers/projects' });
    expect(computers.get('detailExpired')?.path).toBe('/computers?sel=atlas.00a1');
    expect(computers.get('many')?.path).toBeUndefined();
  }, 120_000);
});

test('Computers: the paid server and subscription states open on Servers (fra-7 by name, or by id when no list holds it) and draw their own screen', async () => {
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  const cases = new Map((await casesOf('computers')).map((c) => [c.name, c]));
  const byName = ['paidSlice', 'paidSliceSubsLate', 'paidHeld', 'paidSettingUp', 'paidWiped', 'paidOne403', 'paidOne404', 'paidOne500', 'subsPagedFail', 'subsGrow'];
  const byId = ['paidUnlisted', 'paidUnlisted403', 'paidUnlisted404', 'paidUnlisted500', 'paidUnlistedOther'];
  for (const s of byName) expect(cases.get(s), s).toMatchObject({ state: true, path: '/computers/servers?server=fra-7' });
  for (const s of byId) expect(cases.get(s)?.path, s).toMatch(/^\/computers\/servers\?server=[0-9a-f]{24}$/);
  for (const s of ['subsPaged', 'subsShortPage', 'subsLateTotal']) expect(cases.get(s)?.path, s).toBe('/computers/servers');
  const draw = async (name: string): Promise<string> => {
    const c = cases.get(name)!;
    const s = await renderPage({ page: 'computers', fx: c.fx, cols: 120, rows: 40, ...(c.path ? { path: c.path } : {}) });
    try { return s.frame; } finally { s.close(); }
  };
  const def = await draw('many');
  // fra-7's panel by name (its own read not found) and by id (read alone: no list holds it); the paged subscriptions:
  // since 12-15 they are rows of the one Servers list (no Subscriptions section), and a list that holds only their first
  // page says so above it (srv.subsMore).
  for (const [name, says] of [['paidOne404', 'fra-7'], ['paidUnlisted', 'fra-7'], ['subsShortPage', computerStrings['srv.subsMore']]] as const) {
    const f = await draw(name);
    expect(f, name).not.toBe(def);
    expect(f, name).toContain(says);
  }
}, 300_000);

test('the render boots the case\'s world: Home\'s invite state draws the invite panel in All realms', async () => {
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  const c = (await casesOf('home')).find((x) => x.name === 'invite')!;
  const here = await renderPage({ page: 'home', fx: c.fx, cols: 120, rows: 40 });
  const plain = here.frame;
  here.close();
  const s = await renderPage({ page: 'home', fx: c.fx, cols: 120, rows: 40, ...worldBoot(c) });
  try {
    expect(s.frame).toContain('All realms');
    expect(s.frame).toContain('Enter your invite code');
    // Without the world the same state is the realm the fixtures boot: no setup panel.
    expect(plain).not.toContain('Enter your invite code');
  } finally { s.close(); }
  // The next render is the fixtures' own world again (a boot never inherits the last case's).
  const next = await renderPage({ page: 'home', fx: null, cols: 120, rows: 40 });
  try { expect(next.frame).toContain('Personal'); expect(next.frame).not.toContain('All realms ▾'); } finally { next.close(); }
}, 300_000);

test('the page gate fails a state that draws the default screen until the allowance lists it', async () => {
  const { runPageGoldens } = await import('./goldens');
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  const dir = path.join(TMP, 'demo');
  fs.mkdirSync(dir, { recursive: true });
  const allow = path.join(dir, 'allowance.json');
  // Two states of the demo page are made to draw the default: the gate must tell them from a state that draws its own.
  let twins: string[] = [];
  const defFx = (await casesOf('demo'))[0]!.fx;
  const def: Record<string, string> = {};
  const render: Parameters<typeof runPageGoldens>[1]['render'] = async (o) => {
    const s = await renderPage(o);
    const k = `${o.cols}x${o.rows}`;
    if (o.fx === defFx) def[k] = s.frame;
    else if (o.fx !== null && twins.includes(o.fx) && def[k]) Object.defineProperty(s, 'frame', { value: def[k], configurable: true });
    return s;
  };
  const rules = (r: { problems: { rule: string; message: string }[] }, rule: string) => r.problems.filter((p) => p.rule === rule).map((p) => /state "([^"]+)"/.exec(p.message)?.[1]).sort();
  // The first allowance (--update) is written with what the page shows today.
  const first = await runPageGoldens('demo', { update: true, strict: false, render, dir, loading: [] });
  const states = first.states.slice(1);
  expect(states.length).toBeGreaterThan(2);
  const base: string[] = (JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] }).sameAsDefault ?? [];
  const own = states.filter((s) => !base.includes(s));
  expect(own.length).toBeGreaterThan(0);
  const green = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(rules(green, 'state-same-as-default')).toEqual([]);
  // A state that used to draw its own screen now draws the default: red, named, and --update does not add it.
  twins = [own[0]!];
  const red = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(rules(red, 'state-same-as-default')).toEqual([own[0]!]);
  const up = await runPageGoldens('demo', { update: true, strict: false, render, dir, loading: [] });
  expect(rules(up, 'state-same-as-default')).toEqual([own[0]!]);
  expect((JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] }).sameAsDefault ?? []).toEqual(base);
  // Listed by hand (reviewed): green. Then the state draws its own again: the row is stale, and --update drops it.
  const a = JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] };
  fs.writeFileSync(allow, JSON.stringify({ ...a, sameAsDefault: [...base, own[0]!] }, null, 2));
  const listed = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(rules(listed, 'state-same-as-default')).toEqual([]);
  twins = [];
  const stale = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(stale.problems.filter((p) => p.rule === 'same-as-default-stale').length).toBe(1);
  await runPageGoldens('demo', { update: true, strict: false, render, dir, loading: [] });
  expect((JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] }).sameAsDefault ?? []).toEqual(base);
}, 900_000);

test('Files: the folder-read states draw the folder, not another page\'s computer-list failure or skeleton', async () => {
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  const cases = new Map((await casesOf('files')).map((c) => [c.name, c]));
  const draw = async (name: string): Promise<string> => {
    const c = cases.get(name)!;
    const s = await renderPage({ page: 'files', fx: c.fx, cols: 80, rows: 24, ...(c.loading ? { settleMs: 3000 } : {}) });
    try { return s.frame; } finally { s.close(); }
  };
  // Every page is loaded in a render: before these states named the computer list themselves, another page's `error`
  // and `loading` answered it and Files showed "Files needs the list of your computers".
  const error = await draw('error');
  expect(error).toContain('[Up one folder]');
  expect(error).toContain('Couldn\'t read this folder');
  expect(error).not.toContain('needs the list of your computers');
  const loading = await draw('loading');
  expect(loading).toContain('[Up one folder]');
  expect(loading).toContain('atlas');
  const unreachable = await draw('unreachable');
  expect(unreachable).toContain('[Up one folder]');
  expect(unreachable).toContain('isn\'t reachable right now');
}, 300_000);

test('a no-computer case draws with no computer (All computers), and the next case opens on its computer again', async () => {
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  for (const [page, says] of [['tunnels', 'Pick a computer'], ['vms', 'No computer selected']] as const) {
    const c = (await casesOf(page)).find((x) => x.name === 'shot-no-computer')!;
    expect(c.computer).toBe(false);
    const s = await renderPage({ page, fx: c.fx, cols: 120, rows: 40, ...worldBoot(c) });
    try {
      const top = s.frame.split('\n')[0]!;
      expect(top, s.frame).toContain('All computers');
      expect(top, s.frame).not.toContain('● atlas');
      expect(s.frame).toContain(says);
    } finally { s.close(); }
    // The choice of none belongs to that case: the default renders next on the fixtures' own computer.
    const next = await renderPage({ page, fx: null, cols: 120, rows: 40 });
    try { expect(next.frame.split('\n')[0]!, next.frame).toContain('● atlas'); } finally { next.close(); }
  }
}, 300_000);
