// What Access says of a document: the answer (sayWho) and the rows under it (whoRows). Rules this page makes itself are
// worked out to what somebody gets in the end. Any others are shown as they stand, and nobody is said to be kept out by them:
// the first half holds the forms that count as this page's own, the second one those that must not.
import { describe, expect, it } from 'vitest';
import { effectiveSample } from './fixtures.effective';
import { effectiveFrom, withOwn } from './parts/access.effective';
import { type AccessRules, bodyFor, isPlain, modeOf, type ProjectRules, rulesFrom, sitesIn, summaryOf, type Want } from './parts/access.logic';
import { sayWho } from './parts/AccessDrawer';
import { type Beside, whoRows } from './parts/AccessSites';

const t = ((k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(' ')}` : k)) as never;
const from = { listeners: [], aliases: [], addresses: [] };
const PROJECT = 'a'.repeat(24);
const COMPUTER = 'b'.repeat(24);
const doc = (groups: object, permissions: object, more: object = {}) => rulesFrom({ data: { project: PROJECT, computer: COMPUTER, file_version: 1, default: 'deny', groups, permissions, ...more } })!;
const says = (r: AccessRules, project: ProjectRules = 'no') => {
  const s = sayWho(r, modeOf(r, project), project, { t, name: 'x', ip: null, sites: (m) => (sitesIn(m).length ? 'sites' : '') });
  return [s.say.split(' ')[0], s.unsure];
};
const rows = (r: AccessRules, beside: Beside = 'no') => whoRows(r, { me: null, from, beside, t })
  .map((w) => [w.who.split(' ')[0], w.can.is === 'some' ? w.can.things.map((x) => x.text) : w.can.text]);
const pass = { type: 'password', password: 'x' };
const key = { type: 'token', source: 'query', param: 'hub_key', value: 'x' };
const all = { type: 'ip', range: '0.0.0.0/0' };
const office = { type: 'ip', range: '198.51.100.0/24' };
const every = { '*': true, logs: true };
const halves = { a: { type: 'ip', range: '0.0.0.0/1' }, b: { type: 'ip', range: '128.0.0.0/1' } };

/** No sentence and no row that says of anybody that they are kept out, or can't open something. */
const SHUT = ['acc.short.private', 'acc.short.ips', 'acc.short.myIp', 'acc.adv.nothing', 'acc.who.nobody', 'acc.who.not'];
function asTheyStand(r: AccessRules, project: ProjectRules = 'no', beside: Beside = 'no') {
  const said = JSON.stringify([says(r, project), whoRows(r, { me: null, from, beside, t }), project === 'no' ? summaryOf(r, project) : []]);
  for (const x of [...SHUT, 'sum.only', 'sum.nobody', 'sum.rest']) expect(said, x).not.toContain(x);
  expect(said).not.toContain('"is":"none"');
}

describe('rules this page makes itself', () => {
  const made = (want: Want) => { const open = doc({}, {}, { default: 'allow' }); return rulesFrom({ data: { ...bodyFor(open, modeOf(open, 'no'), want, COMPUTER), file_version: 2 } })!; };
  it.each<[string, Want, string]>([
    ['anyone', { kind: 'anyone' }, 'acc.short.anyone'],
    ['private', { kind: 'private' }, 'acc.short.private'],
    ['one address', { kind: 'myIp', ip: '203.0.113.7' }, 'acc.now.myIp'],
    ['a list of addresses', { kind: 'ips', ranges: ['198.51.100.0/24', '203.0.113.7/32'] }, 'acc.now.ips'],
  ])('%s: the whole answer', (_what, want) => {
    const r = made(want);
    expect(isPlain(r)).toBe(true);
    expect(says(r)[0]).not.toBe('acc.say.rules');
    expect(JSON.stringify(rows(r))).not.toContain('acc.who.raw');
  });
  it('people and keys, each with every program or some', () => {
    const r = doc({ 'hub-person-anna': pass, 'hub-key-site': key }, { 'hub-person-anna': { '*': true }, 'hub-key-site': { files: true } });
    expect(isPlain(r)).toBe(true);
    expect(rows(r).at(-1)).toEqual(['acc.who.else', 'acc.adv.nothing']);
  });
  it('private: everybody is kept out', () => {
    expect(rows(doc({}, {}))).toEqual([['acc.who.nobody', 'acc.adv.nothing']]);
  });
});

describe('any other rules are shown as they stand', () => {
  it.each<[string, AccessRules]>([
    ['a group that opens nothing', doc({ team: pass }, {})],
    ['a password group of another name', doc({ team: pass }, { team: { files: true } })],
    ['a refusal', doc({ laptop: { type: 'ip', range: '198.51.100.7/32' }, office }, { laptop: { terminal: false }, office: { '*': true } })],
    ['several sign-ins in one group', doc({ two: [office, pass] }, { two: every })],
    ['an account in two groups', doc({ a: { type: 'hoody-identity', users: ['a'] }, b: { type: 'hoody-identity' } }, { a: { terminal: false }, b: { '*': true } })],
    ['a rule without a value', doc({ 'hub-only-my-ip': { type: 'ip', range: '203.0.113.7/32' } }, { 'hub-only-my-ip': { '*': true, logs: true, files: null } })],
    ['a range that matches nobody', doc({ six: { type: 'ip', range: '2001:db8::/32' } }, { six: every })],
    ['a rule for a group that is not there', doc({}, { team: { terminal: true } })],
    ['halves that hold every address, each for a part', doc(halves, { a: { files: true }, b: { terminal: true } })],
    ['no word on everybody else', doc({ team: pass }, { team: { files: true } }, { default: 'maybe' })],
  ])('%s', (_what, r) => {
    expect(isPlain(r)).toBe(false);
    asTheyStand(r);
  });
  it('beside rules of the project, or where it is not known whether it has any', () => {
    for (const p of ['yes', 'unknown'] as const) for (const r of [doc({}, {}), doc({ 'hub-person-anna': pass }, { 'hub-person-anna': { files: true } }), doc({}, {}, { default: 'inherit' })]) {
      asTheyStand(r, p, 'may');
      expect(rows(r, 'may').at(-1)).toEqual(['acc.who.else', 'acc.who.cantTell']);
    }
    expect(says(doc({}, {}), 'yes')).toEqual(['acc.say.project', 'acc.say.projectToo']);
    expect(says(doc({}, {}), 'unknown')).toEqual(['acc.say.rules', 'acc.say.projectUnknown']);
  });
  it('what the project does not tell of its groups', () => {
    for (const theirs of [{ type: 'ip', range: '198.51.100.7/32' }, pass]) {
      const own = { groups: {}, permissions: {}, default: 'deny', file_version: 1 };
      const e = effectiveFrom({ data: effectiveSample(own as never, { groups: { theirs }, permissions: { theirs: every }, default: 'deny' }) })!;
      const both = withOwn(e, rulesFrom({ data: own })!);
      expect(isPlain(both)).toBe(false);
      asTheyStand(both);
      expect(says(both)).toEqual(['acc.say.rules', theirs === pass ? undefined : 'acc.say.hidden']);
    }
  });
  it('each group: what its own rule opens, and what it refuses under a head of its own', () => {
    const r = whoRows(doc({ team: pass }, { team: { '*': true, terminal: false } }), { me: null, from, beside: 'no', t });
    expect(r[0]).toMatchObject({ can: { is: 'some', things: [{ text: 'acc.adv.everyProgram' }] }, not: [{ text: 'acc.p.prog.terminal' }] });
    expect(r.at(-1)).toMatchObject({ who: 'acc.who.else', can: { is: 'unknown', text: 'acc.who.raw.shut' } });
    expect(rows(doc({ team: pass }, { team: { files: true } }, { default: 'allow' })).at(-1)).toEqual(['acc.anyone', ['acc.who.raw.open']]);
  });
  it("the project's table: nothing of its default where the computer keeps its own", () => {
    const project = doc({ office }, { office: { terminal: true } }, { default: 'allow' });
    expect(rows(project, 'own')).toEqual([['acc.who.ip', ['acc.p.prog.terminal']]]);
    expect(whoRows(doc({}, {}), { me: null, from, beside: 'inherits', t }).map((w) => [w.who, w.tip, w.can.is])).toEqual([['acc.who.else', 'acc.who.inheritsLine', 'unknown']]);
  });
  it('a range the rules can\'t match counts for nobody, and says so', () => {
    expect(whoRows(doc({ six: { type: 'ip', range: '2001:db8::/32' } }, { six: { '*': false } }, { default: 'allow' }), { me: null, from, beside: 'no', t })[0]?.line).toBe('acc.who.rangeBad');
  });
  it('a group that an address is enough for names every range, in sight', () => {
    const any = { type: 'hoody-identity' }, home = { type: 'ip', range: '203.0.113.7/32' }, bad = { type: 'ip', range: '2001:db8::/32' };
    const row = (team: unknown, beside: Beside = 'no') => { const [w] = whoRows(doc({ team }, { team: { files: true } }), { me: null, from, beside, t }); return [w!.who, w!.line]; };
    for (const beside of ['no', 'may', 'own'] as const) {
      expect(row([any, office], beside)).toEqual(['acc.who.anyAccountOr team', 'acc.who.ipToo 198.51.100.0/24']);
      expect(row([office, pass, home], beside)).toEqual(['acc.who.mixed team', 'acc.who.ipToo 198.51.100.0/24, 203.0.113.7']);
      // Ranges and nothing else: no sign-in is spoken of.
      expect(row([office, home], beside)).toEqual(['acc.who.ip 198.51.100.0/24, 203.0.113.7', undefined]);
      // One that matches no address is not said to let anybody in.
      expect(row([bad, pass], beside)).toEqual(['acc.who.mixed team', undefined]);
      expect(row([bad, pass, office], beside)).toEqual(['acc.who.mixed team', 'acc.who.ipToo 198.51.100.0/24']);
      // None of several that does: as one alone.
      expect(row([{ type: 'ip', range: '2001:db8::/48' }, { type: 'ip', range: '010.0.0.0/8' }], beside)).toEqual(['acc.who.ip 2001:db8::/48, 010.0.0.0/8', 'acc.who.rangeBad']);
      expect(row([all, office, pass], beside)).toEqual(['acc.who.everyone', undefined]);
    }
    const many = Array.from({ length: 12 }, (_, i) => ({ type: 'ip', range: `10.${i}.0.0/16` }));
    expect(row([pass, ...many])[1]).toBe(`acc.who.ipToo ${many.map((x) => x.range).join(', ')}`);
  });
  it('a group whose rule opens nothing is not said to get in without a sign-in', () => {
    for (const cells of [{ '*': false }, { files: null }, {}]) {
      const [w] = whoRows(doc({ kept: [office, pass] }, { kept: cells }, { default: 'allow' }), { me: null, from, beside: 'no', t });
      expect([w!.who, w!.line], JSON.stringify(cells)).toEqual(['acc.who.mixed kept', 'acc.who.ip 198.51.100.0/24']);
    }
  });
  it('a group of the project whose addresses are not told: that an address is enough is said, and whose accounts count is not told', () => {
    const account = { type: 'hoody-identity' }, home = { type: 'ip', range: '203.0.113.7/32' };
    /** The project's group as the API answers it. `own`: the computer has a rule for it too, and so its name. */
    const row = (team: unknown, files = true, own = false) => {
      const project = { groups: { team }, permissions: { team: { files } }, default: 'deny' };
      const e = effectiveFrom({ data: effectiveSample(own ? { permissions: { team: { terminal: true } }, default: 'inherit' } : null, project) })!;
      const [w] = whoRows(e.rules, { me: null, from, beside: 'no', t });
      return [w!.who, w!.line, w!.also, w!.sign];
    };
    expect(row([pass, office])).toEqual(['acc.who.project.mixed', 'acc.say.hidden', undefined, 'key']);
    expect(row([pass, office], true, true)).toEqual(['acc.who.mixed team', 'acc.say.hidden', undefined, 'key']);
    expect(row([office, account])).toEqual(['acc.who.project.mixed', 'acc.say.hidden', 'acc.who.project.identity', 'key']);
    expect(row([office, account], true, true)).toEqual(['acc.who.mixed team', 'acc.say.hidden', 'acc.who.project.identity', 'key']);
    // Its rule opens nothing: nobody gets in by it.
    expect(row([pass, office], false)).toEqual(['acc.who.project.mixed', undefined, undefined, 'key']);
    // Addresses and nothing else: no sign-in is spoken of.
    expect(row([office, home])).toEqual(['acc.who.project.ip', undefined, undefined, 'list']);
    expect(row([office, all, pass])).toEqual(['acc.who.everyone', undefined, undefined, 'web']);
    expect(row([pass, { type: 'token', param: 'k', value: 'x' }])).toEqual(['acc.who.project.mixed', undefined, undefined, 'key']);
  });
  it('a group of the project with Hoody accounts among its ways in says that whose is not told', () => {
    const project = { groups: { team: [pass, { type: 'hoody-identity' }] }, permissions: { team: { files: true } }, default: 'deny' };
    const e = effectiveFrom({ data: effectiveSample(null, project) })!;
    const [w] = whoRows(e.rules, { me: null, from, beside: 'no', t });
    expect([w!.who, w!.line]).toEqual(['acc.who.project.mixed', 'acc.who.project.identity']);
  });
  it('a sign-in with any Hoody account is said as that', () => {
    expect(rows(doc({ team: { type: 'hoody-identity' } }, { team: { files: true } }))[0]?.[0]).toBe('acc.who.anyAccount');
    expect(rows(doc({ team: { type: 'hoody-identity', users: ['a'] } }, { team: { files: true } }))[0]?.[0]).toBe('acc.who.identity');
  });
});

describe('that anybody gets in is said of any rules', () => {
  it('a group of every address with every program is anyone, never "a part"', () => {
    expect(says(doc({ w: all, team: pass }, { w: { '*': true }, team: { files: true } }))[0]).toBe('acc.short.anyone');
    expect(says(doc({ w: all, team: pass }, { w: { http: [8080] }, team: { files: [1] } }))[0]).toBe('acc.say.part');
  });
  it('an open default asks for a password only where a rule of a password group opens something', () => {
    expect(says(doc({ team: pass }, { team: { terminal: true } }, { default: 'allow' }))[0]).toBe('acc.say.anyoneAsks');
    expect(says(doc({ team: pass }, { team: { terminal: false } }, { default: 'allow' }))[0]).toBe('acc.short.anyone');
  });
  it('an open default with refusals for every address, or with a password for all but one program, is a part', () => {
    expect(says(doc({ w: all }, { w: { terminal: false } }, { default: 'allow' }))[0]).toBe('acc.say.part');
    expect(says(doc({ team: pass }, { team: { '*': true, files: false } }, { default: 'allow' }))[0]).toBe('acc.say.part');
  });
  it('two ranges that hold every address between them', () => {
    expect(says(doc(halves, { a: { '*': true }, b: { '*': true } }))[0]).toBe('acc.short.anyone');
    // A gap between them: some address is kept out.
    expect(says(doc({ ...halves, b: { type: 'ip', range: '128.0.0.0/2' } }, { a: { '*': true }, b: { '*': true } }))[0]).not.toBe('acc.short.anyone');
    expect(summaryOf(doc(halves, { a: every, b: every }), 'no', 'project')).toEqual([{ key: 'sum.anyone' }]);
  });
});
