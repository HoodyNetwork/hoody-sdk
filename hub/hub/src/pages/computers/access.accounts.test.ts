// A group that takes Hoody accounts, alone or among other sign-ins: what its row says, what an Agent is told, and whether its
// name stands among the passwords and keys that go with replaced rules. Every expected value is written down here by hand.
import { describe, expect, it } from 'vitest';
import { effectiveSample } from './fixtures.effective';
import { effectiveFrom } from './parts/access.effective';
import { rulesFrom, rulesPrint, snapshotOf } from './parts/access.logic';
import { secretGroups } from './parts/AccessReplace';
import { whoText } from './parts/AccessSites';

const t = ((k: string) => k) as never;
const any = { type: 'hoody-identity', audience: 'a' }, two = { ...any, users: ['ada', 'bob'] }, admins = { ...any, allow_types: ['admin'] };
const pass = { type: 'password', password: 'x' }, key = { type: 'token', header: 'X', value: 'x' }, jwt = { type: 'jwt', secret: 'x' };
const office = { type: 'ip', range: '198.51.100.0/24' }, every = { type: 'ip', range: '0.0.0.0/0' };
const read = (team: unknown) => rulesFrom({ data: { file_version: 3, groups: { team }, permissions: { team: { '*': true, files: null, terminal: [1, 2], http: '8000-8100' } }, default: 'deny' } })!;
const told = (r: ReturnType<typeof read>) => /^ {2}group "[^"]*": (.*); may open:/m.exec(snapshotOf({ rules: r, project: 'no' }).text)?.[1];

const NO_ONE_KIND = 'Hoody account sign-in, not for every account';
// The name, the group, its row, the Agent's words, whether a password or key goes with it, and the print it always had.
const GROUPS: Array<[string, unknown, string, string, boolean, string]> = [
  ['any account', any, 'acc.who.anyAccount', 'any Hoody account', false, '933e8d8464d6963e'],
  ['a list of one: any account', [any], 'acc.who.anyAccount', 'any of several sign-ins: any Hoody account', false, 'f6057e2354a011f7'],
  ['a password or any account', [pass, any], 'acc.who.anyAccountOr', 'any of several sign-ins: password sign-in, any Hoody account', true, 'f6057e2354a011f7'],
  ['any account or a password', [any, pass], 'acc.who.anyAccountOr', 'any of several sign-ins: any Hoody account, password sign-in', true, 'f6057e2354a011f7'],
  ['a key or any account', [key, any], 'acc.who.anyAccountOr', 'any of several sign-ins: access token, any Hoody account', true, 'f6057e2354a011f7'],
  ['a signed token or any account', [jwt, any], 'acc.who.anyAccountOr', 'any of several sign-ins: signed token (JWT), any Hoody account', true, 'f6057e2354a011f7'],
  ['two named or any account', [two, any], 'acc.who.anyAccount', 'any of several sign-ins: any Hoody account, these Hoody accounts: 2', false, 'f6057e2354a011f7'],
  ['one range or any account', [office, any], 'acc.who.anyAccountOr', 'any of several sign-ins: IP range "198.51.100.0/24", any Hoody account', false, 'f6057e2354a011f7'],
  ['every address or any account', [every, any], 'acc.who.everyone', 'any of several sign-ins: IP range "0.0.0.0/0", any Hoody account', false, '4eb717d1f7a8c725'],
  ['two named accounts', two, 'acc.who.identity', 'these Hoody accounts: 2', false, '933e8d8464d6963e'],
  ['a list of one: two named', [two], 'acc.who.mixed', 'any of several sign-ins: these Hoody accounts: 2', false, 'f6057e2354a011f7'],
  ['a password or two named', [pass, two], 'acc.who.mixed', 'any of several sign-ins: password sign-in, these Hoody accounts: 2', true, 'f6057e2354a011f7'],
  ['an empty list of accounts', { ...any, users: [] }, 'acc.who.anyAccount', 'any Hoody account', false, '933e8d8464d6963e'],
  ['administrators only', admins, 'acc.who.other', 'any Hoody administrator', false, '933e8d8464d6963e'],
  ['a list of one: administrators only', [admins], 'acc.who.other', 'any of several sign-ins: any Hoody administrator', false, 'f6057e2354a011f7'],
  ['two named or administrators', [two, admins], 'acc.who.mixed', 'any of several sign-ins: any Hoody administrator, these Hoody accounts: 2', false, 'f6057e2354a011f7'],
  ['two named administrators', { ...admins, users: ['ada', 'bob'] }, 'acc.who.identity', 'these Hoody accounts: 2', false, '933e8d8464d6963e'],
  ['a password or administrators', [pass, admins], 'acc.who.mixed', 'any of several sign-ins: password sign-in, any Hoody administrator', true, 'f6057e2354a011f7'],
  ['ordinary accounts only', { ...any, allow_types: ['user'] }, 'acc.who.anyAccount', 'any Hoody account', false, '933e8d8464d6963e'],
  ['accounts written as no list', { ...any, users: 'ada' }, 'acc.who.other', NO_ONE_KIND, false, '933e8d8464d6963e'],
  ['a password', pass, 'acc.who.password', 'password sign-in', true, 'ad63690b97623995'],
  ['a range', office, 'acc.who.ip', 'IP range "198.51.100.0/24"', false, 'b3edc196b6f04222'],
  ['nothing', [], 'acc.who.mixed', 'any of several sign-ins', false, 'f6057e2354a011f7'],
];

describe('a group that takes Hoody accounts', () => {
  it.each(GROUPS)('%s', (_name, group, row, agent, secret, print) => {
    const r = read(group);
    expect(whoText(r.groups[0]!, null, t)).toBe(row);
    expect(told(r)).toBe(agent);
    expect(secretGroups(r)).toEqual(secret ? ['team'] : []);
    // Rules kept from before an update are known again by it.
    expect(rulesPrint(r)).toBe(print);
    expect(JSON.stringify(r)).not.toMatch(/ada|bob/);
  });
  it('a group of the project whose accounts are not told is neither any account nor a number of them', () => {
    for (const [group, row, agent] of [[any, 'acc.who.project.identity', ''], [[pass, any], 'acc.who.project.mixed', 'any of several sign-ins: password sign-in, ']] as const) {
      const { rules } = effectiveFrom({ data: effectiveSample(null, { groups: { team: group }, permissions: { team: { '*': true } }, default: 'deny' }) })!;
      expect([rules.groups[0]!.anyAccount, rules.groups[0]!.accounts]).toEqual([undefined, undefined]);
      expect(whoText(rules.groups[0]!, null, t)).toBe(row);
      expect(told(rules)).toBe(`${agent}Hoody account sign-in (whose accounts count is not told)`);
    }
  });
});
