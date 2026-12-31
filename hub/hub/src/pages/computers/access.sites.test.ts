// "Also open to everyone": a choice that closes the computer, with one or more websites left open. Rules that say the same
// thing are the same choice whoever wrote them and whatever the groups are called; anything the Hub is not sure of is not
// recognised; and saving what is shown changes nothing in who gets in.
import { describe, expect, it } from 'vitest';
import { bodyFor, ipGroupName, modeOf, MY_IP_GROUP, readsAs, replaceBody, restoreBody, rulesFrom, rulesPrint, snapshotOf, summaryOf, type AccessRules, type Want, writeVerdict } from './parts/access.logic';
import { addrGoing, addSteps, peopleOf } from './parts/access.picked';
import { parsePort, sameSites, type Site, sitesFromKeys, siteInfo, siteKeys, siteOffers, splitOpen } from './parts/access.sites';
import { projectBodyFor, projectMode, projectReadsAs, projectWriteVerdict } from './parts/projectPerms.logic';

const PID = 'a'.repeat(24);
const CID = 'c'.repeat(24);
const ALL = { '*': true, logs: true };
const HOME = '203.0.113.7/32';
const EVERYONE = { type: 'ip', range: '0.0.0.0/0' };
type Raw = Record<string, unknown>;
const doc = (data: Raw): AccessRules => rulesFrom({ data: { project: PID, file_version: 3, ...data } })!;
/** The rules an Agent wrote on a real computer (its own names; the same document as the case this was built from). */
const AGENT: Raw = {
  groups: { everyone: EVERYONE, 'my-ip': { type: 'ip', range: HOME } },
  permissions: { everyone: { http: [8080] }, 'my-ip': ALL },
  default: 'deny',
  enable_proxy: true,
};
const agent = doc(AGENT);
const SITE: Site = { program: 'http', port: 8080 };
const open = (permissions: Raw, more: Raw = {}): AccessRules => doc({ groups: { everyone: EVERYONE, 'my-ip': { type: 'ip', range: HOME } }, permissions: { everyone: permissions, 'my-ip': ALL }, default: 'deny', ...more });

/** Who can open what, straight from a document, without the page's own reader: every group's range with each program and
 *  each port it may open. Two documents with the same answer let the same connections in. */
function letsIn(d: Raw): string[] {
  const groups = d.groups as Record<string, { range?: string; type: string }>;
  const out = new Set<string>([`default ${String(d.default)}`, `proxy ${String(d.enable_proxy ?? 'unset')}`]);
  for (const [name, p] of Object.entries(d.permissions as Record<string, Raw>)) {
    const who = groups[name]?.range ?? `${groups[name]?.type} ${name}`;
    for (const [program, v] of Object.entries(p)) {
      const m = typeof v === 'string' ? /^(\d+)-(\d+)$/.exec(v) : null;
      const ports = m ? Array.from({ length: Number(m[2]) - Number(m[1]) + 1 }, (_, i) => Number(m[1]) + i) : Array.isArray(v) ? v : [v];
      for (const x of ports) out.add(`${who} ${program} ${String(x)}`);
    }
  }
  return [...out].sort();
}

describe('the rules an Agent wrote', () => {
  it('read as Only my IP with port 8080 open to everyone', () => {
    expect(modeOf(agent, 'no')).toEqual({ kind: 'myIp', ip: '203.0.113.7', group: 'my-ip', sites: [SITE] });
  });

  it('saved without a change let in exactly who they let in before, under the names they had', () => {
    const body = bodyFor(agent, modeOf(agent, 'no'), { kind: 'myIp', ip: '203.0.113.7', sites: [SITE] }, CID)!;
    expect(letsIn(body)).toEqual(letsIn(AGENT));
    expect(body.groups).toEqual(AGENT.groups);
    expect(body.permissions).toEqual(AGENT.permissions);
    expect(modeOf(doc(body), 'no')).toEqual(modeOf(agent, 'no'));
  });

  it('take another website, lose one, or lose the last one, and nothing else changes', () => {
    const save = (sites: Site[]) => bodyFor(agent, modeOf(agent, 'no'), { kind: 'myIp', ip: '203.0.113.7', sites }, CID)!;
    expect(letsIn(save([SITE, { program: 'http', port: 3000 }]))).toEqual([...letsIn(AGENT), '0.0.0.0/0 http 3000'].sort());
    expect(save([{ program: 'https', port: 8443 }]).permissions).toEqual({ 'hub-open': { https: [8443] }, 'my-ip': ALL });
    expect(save([]).groups).toEqual({ 'my-ip': { type: 'ip', range: HOME } });
  });

  it('say so to an Agent and in the summary, and never "everyone" beside "everyone else"', () => {
    expect(snapshotOf({ rules: agent, project: 'no' }).text).toContain('The Hub reads this as: Only my IP, and open to everyone: http 8080.');
    const lines = summaryOf(agent, 'no');
    expect(lines).toEqual([{ key: 'sum.sites', vars: { ports: '8080' } }, { key: 'sum.restIps', vars: { ips: '203.0.113.7' } }]);
  });
});

describe('recognised by meaning, never by name', () => {
  it('whatever the groups are called, in any order, with the ports as a number, a list or a range', () => {
    const renamed = doc({ groups: { x1: { type: 'ip', range: HOME }, x2: EVERYONE }, permissions: { x2: { http: 8080 }, x1: { logs: true, '*': '*' } }, default: 'deny' });
    expect(modeOf(renamed, 'no')).toEqual({ kind: 'myIp', ip: '203.0.113.7', group: 'x1', sites: [SITE] });
    expect(modeOf(open({ http: '8000-8010', https: [8443] }), 'no')).toMatchObject({ kind: 'myIp', sites: [{ program: 'http', port: 8000, to: 8010 }, { program: 'https', port: 8443 }] });
  });

  it('two groups of everyone are one list, and a program named beside "every program" says nothing new', () => {
    const two = doc({ groups: { a: EVERYONE, b: EVERYONE, me: { type: 'ip', range: HOME } }, permissions: { a: { http: [8080] }, b: { http: [3000, 8080] }, me: { ...ALL, terminal: true, files: true } }, default: 'deny' });
    expect(modeOf(two, 'no')).toMatchObject({ kind: 'myIp', sites: [SITE, { program: 'http', port: 3000 }] });
    const body = bodyFor(two, modeOf(two, 'no'), { kind: 'myIp', ip: '203.0.113.7', sites: [SITE, { program: 'http', port: 3000 }] }, CID)!;
    expect(modeOf(doc(body), 'no')).toEqual(modeOf(two, 'no'));
  });

  it('beside Only these IPs, Private and people, too', () => {
    const list = doc({ groups: { office: { type: 'ip', range: '198.51.100.0/24' }, home: { type: 'ip', range: HOME }, web: EVERYONE }, permissions: { office: ALL, home: ALL, web: { http: [8080] } }, default: 'deny' });
    expect(modeOf(list, 'no')).toEqual({ kind: 'ips', entries: [{ group: 'office', range: '198.51.100.0/24' }, { group: 'home', range: HOME }], sites: [SITE] });
    expect(modeOf(doc({ groups: { web: EVERYONE }, permissions: { web: { http: [8080] } }, default: 'deny' }), 'no')).toEqual({ kind: 'private', sites: [SITE] });
    const people = doc({ groups: { web: EVERYONE, 'hub-person-ana': { type: 'password', password: 'x' } }, permissions: { web: { http: [8080] }, 'hub-person-ana': { terminal: true } }, default: 'deny' });
    expect(modeOf(people, 'no')).toMatchObject({ kind: 'people', unfinished: false, sites: [SITE], entries: [{ name: 'ana' }] });
  });

  it('a range ending in /0 is everyone, whatever stands before it', () => {
    const wide = doc({ ...AGENT, groups: { everyone: { type: 'ip', range: '10.0.0.0/0' }, 'my-ip': { type: 'ip', range: HOME } } });
    expect(modeOf(wide, 'no')).toEqual({ kind: 'myIp', ip: '203.0.113.7', group: 'my-ip', sites: [SITE] });
    expect(summaryOf(wide, 'no')).toEqual(summaryOf(agent, 'no'));
    // Saved without a change it is written as every address, which lets in exactly the same.
    expect(bodyFor(wide, modeOf(wide, 'no'), { kind: 'myIp', ip: '203.0.113.7', sites: [SITE] }, CID)!.groups).toEqual(AGENT.groups);
    // A range that only begins like it is not everyone.
    expect(modeOf(doc({ ...AGENT, groups: { everyone: { type: 'ip', range: '10.0.0.0/10' }, 'my-ip': { type: 'ip', range: HOME } } }), 'no').kind).toBe('advanced');
    // Every IPv6 address is not every address.
    expect(modeOf(doc({ ...AGENT, groups: { everyone: { type: 'ip', range: '::/0' }, 'my-ip': { type: 'ip', range: HOME } } }), 'no').kind).toBe('advanced');
  });

  it('a group of several sign-ins with every address among them: no choice of this page, and never "everyone else is kept out"', () => {
    const mixed = (range: string) => doc({ groups: { team: [{ type: 'password', password: 'x' }, { type: 'ip', range }] }, permissions: { team: ALL }, default: 'deny' });
    for (const range of ['0.0.0.0/0', '10.0.0.0/0']) {
      expect(modeOf(mixed(range), 'no')).toEqual({ kind: 'advanced', why: ['rules'] });
      // Every program for every address: that is anyone. Only a part for them: said as a group's own rule.
      expect(summaryOf(mixed(range), 'no')).toEqual([{ key: 'sum.anyone' }]);
      const refused = doc({ groups: { all: { type: 'ip', range } }, permissions: { all: { '*': false } }, default: 'allow' });
      expect(summaryOf(refused, 'no')).toEqual([{ key: 'sum.rulesFor', vars: { groups: 'all' } }]);
      const part = doc({ groups: { team: [{ type: 'password', password: 'x' }, { type: 'ip', range }] }, permissions: { team: { files: true } }, default: 'deny' });
      expect(summaryOf(part, 'no')).toEqual([{ key: 'sum.mixed' }]);
    }
    expect(summaryOf(mixed(HOME), 'no')).toEqual([{ key: 'sum.rulesFor', vars: { groups: 'team' } }]);
  });

  it('the Hub\'s own documents read as before, with no list of websites in them', () => {
    expect(modeOf(doc({ groups: { [MY_IP_GROUP]: { type: 'ip', range: HOME } }, permissions: { [MY_IP_GROUP]: ALL }, default: 'deny' }), 'no')).toEqual({ kind: 'myIp', ip: '203.0.113.7' });
    // One address the person typed into Only these IPs stays that choice.
    expect(modeOf(doc({ groups: { [ipGroupName(HOME)]: { type: 'ip', range: HOME } }, permissions: { [ipGroupName(HOME)]: ALL }, default: 'deny' }), 'no').kind).toBe('ips');
  });
});

describe('in doubt, not recognised', () => {
  const advanced = (r: AccessRules) => expect(modeOf(r, 'no')).toEqual({ kind: 'advanced', why: ['rules'] });
  it('everyone may open anything but plain ports', () => {
    for (const p of [{ http: [8080], terminal: true }, { '*': true }, { '*': true, logs: true }, { http: true }, { http: [8080], logs: true }, { http: [] }, { http: false }, { http: [8080], https: false }, {}, { exec: [1] }]) advanced(open(p));
  });
  it('a port no rule can name, a range that runs backwards or is too wide', () => {
    for (const p of [{ http: [0] }, { http: [70000] }, { http: ['8080'] }, { http: '9000-8000' }, { http: '1-65535' }, { http: 'x' }]) advanced(open(p));
  });
  it('a group of everyone with no rule, a rule for a group that is not there, another default, or the group half allowed', () => {
    advanced(doc({ ...AGENT, permissions: { 'my-ip': ALL } }));
    advanced(doc({ ...AGENT, permissions: { ...(AGENT.permissions as Raw), ghost: { http: [1] } } }));
    advanced(doc({ ...AGENT, default: 'allow' }));
    advanced(doc({ ...AGENT, permissions: { everyone: { http: [8080] }, 'my-ip': { '*': true } } }));
    advanced(doc({ ...AGENT, permissions: { everyone: { http: [8080] }, 'my-ip': { ...ALL, terminal: false } } }));
  });
  it('the project has rules, the addresses are off, or hooks run', () => {
    expect(modeOf(agent, 'yes')).toEqual({ kind: 'advanced', why: ['project'] });
    expect(modeOf(agent, 'unknown')).toEqual({ kind: 'advanced', why: ['projectUnknown'] });
    expect(modeOf(doc({ ...AGENT, enable_proxy: false }), 'no')).toEqual({ kind: 'advanced', why: ['proxyOff'] });
    expect(modeOf(doc({ ...AGENT, hooks: { http: [{}] } }), 'no')).toEqual({ kind: 'advanced', why: ['hooks'] });
  });
});

describe('what a save writes', () => {
  const plain = doc({ groups: {}, permissions: {}, default: 'allow' });
  const body = (r: AccessRules, w: Want) => bodyFor(r, modeOf(r, 'no'), w, CID);
  it('the group of open websites has the Hub\'s name, beside each choice that closes', () => {
    expect(body(plain, { kind: 'myIp', ip: '203.0.113.7', sites: [SITE] })).toEqual({
      project: PID, computer: CID,
      groups: { [MY_IP_GROUP]: { type: 'ip', range: HOME }, 'hub-open': EVERYONE },
      permissions: { [MY_IP_GROUP]: ALL, 'hub-open': { http: [8080] } },
      default: 'deny',
    });
    expect(body(plain, { kind: 'private', sites: [SITE] })).toMatchObject({ groups: { 'hub-open': EVERYONE }, permissions: { 'hub-open': { http: [8080] } }, default: 'deny' });
    // Anyone with the address: nothing is closed, so nothing is listed as open beside it.
    expect(body(agent, { kind: 'anyone' })).toMatchObject({ groups: {}, permissions: {}, default: 'allow' });
  });
  it('a name already taken is never taken over, a range has its own group, a bad port writes nothing', () => {
    const taken = doc({ groups: { 'hub-open': { type: 'ip', range: '198.51.100.0/24' } }, permissions: { 'hub-open': ALL }, default: 'deny' });
    expect(Object.keys(body(taken, { kind: 'ips', ranges: ['198.51.100.0/24'], sites: [SITE] })!.groups as Raw)).toEqual(['hub-open', 'hub-open-2']);
    expect(body(plain, { kind: 'private', sites: [SITE, { program: 'http', port: 9000, to: 9010 }] })!.permissions).toEqual({ 'hub-open': { http: [8080] }, 'hub-open-2': { http: '9000-9010' } });
    expect(body(plain, { kind: 'private', sites: [{ program: 'http', port: 0 }] })).toBeNull();
  });
  it('every written document reads back as what was asked, sites included', () => {
    const sites: Site[] = [SITE, { program: 'https', port: 8443 }, { program: 'http', port: 9000, to: 9010 }];
    const wants: Want[] = [{ kind: 'myIp', ip: '203.0.113.7', sites }, { kind: 'private', sites }, { kind: 'ips', ranges: ['198.51.100.0/24', HOME], sites }, { kind: 'ips', ranges: [HOME], sites }];
    for (const from of [plain, agent]) for (const w of wants) {
      const m = modeOf(doc(body(from, w)!), 'no');
      expect(readsAs(m, { kind: w.kind, ...(w.kind === 'myIp' ? { ip: w.ip } : {}), ...(w.kind === 'ips' ? { ips: w.ranges } : {}), sites }), JSON.stringify(w)).toBe(true);
      expect(readsAs(m, { kind: w.kind, ...(w.kind === 'myIp' ? { ip: w.ip } : {}), ...(w.kind === 'ips' ? { ips: w.ranges } : {}) })).toBe(false);
    }
  });
  it('a people document is written only from the whole stored one, and keeps its passwords', () => {
    const stored = { project: PID, groups: { 'hub-person-ana': { type: 'password', username: 'ana', password: 'hash', salt: 's' } }, permissions: { 'hub-person-ana': { terminal: true } }, default: 'deny', file_version: 7, etag: 'file:v7' };
    const r = rulesFrom({ data: stored })!;
    const w: Want = { kind: 'people', sites: [SITE] };
    expect(bodyFor(r, modeOf(r, 'no'), w, CID)).toBeNull();
    const b = bodyFor(r, modeOf(r, 'no'), w, CID, stored)!;
    expect(b.groups).toEqual({ ...stored.groups, 'hub-open': EVERYONE });
    expect(b).not.toHaveProperty('file_version');
    // A stored document of another version is not the one that was shown.
    expect(bodyFor(r, modeOf(r, 'no'), w, CID, { ...stored, file_version: 8 })).toBeNull();
  });
  it('a held write is proved only by the same websites', () => {
    const identity = { computer: CID, want: 'myIp', ip: '203.0.113.7', sites: siteKeys([SITE]), from: 2 };
    expect(writeVerdict(identity, [[{ [CID]: agent }]])).toBe('applied');
    expect(writeVerdict({ ...identity, sites: siteKeys([{ program: 'http', port: 3000 }]) }, [[{ [CID]: agent }]])).toBe('not_applied');
    expect(writeVerdict({ ...identity, sites: undefined }, [[{ [CID]: agent }]])).toBe('not_applied');
    expect(writeVerdict({ ...identity, from: 3 }, [[{ [CID]: agent }]])).toBeUndefined();
  });
});

describe('adding people beside open websites', () => {
  it('drops the addresses and keeps the websites', () => {
    expect(addSteps('hub-person-ana', 'person', ['*'], agent).filter((s) => s.op === 'drop')).toEqual([{ op: 'drop', group: 'my-ip' }]);
    expect(addrGoing(agent)).toEqual([HOME]);
  });
  it('a cut add beside an open website still reads as an unfinished add', () => {
    const cut = doc({ groups: { web: EVERYONE, [MY_IP_GROUP]: { type: 'ip', range: HOME }, 'hub-key-k': { type: 'token' } }, permissions: { web: { http: [8080] }, [MY_IP_GROUP]: ALL, 'hub-key-k': { files: true } }, default: 'deny' });
    expect(peopleOf(cut)).toMatchObject({ unfinished: true, myIp: true });
    expect(modeOf(cut, 'no').kind).toBe('people');
  });
});

describe('replacing rules the page can\'t hold', () => {
  const foreign: Raw = { project: PID, computer: CID, groups: { team: { type: 'password', username: 'ops', password: 'hash', salt: 's' }, everyone: EVERYONE }, permissions: { team: { terminal: [1] }, everyone: { '*': true } }, default: 'deny', enable_proxy: false, hooks: { terminal: [{ url: 'https://hooks.example/t' }] }, file_version: 9, etag: 'file:v9', schema_version: 1 };
  const r = rulesFrom({ data: foreign })!;
  it('writes the choice alone, with the addresses on', () => {
    expect(modeOf(r, 'no').kind).toBe('advanced');
    expect(bodyFor(r, modeOf(r, 'no'), { kind: 'private' }, CID)).toBeNull();
    const b = replaceBody(r, { kind: 'myIp', ip: '203.0.113.7', sites: [SITE] }, { project: PID, computer: CID })!;
    expect(b).toEqual({ project: PID, computer: CID, enable_proxy: true, groups: { [MY_IP_GROUP]: { type: 'ip', range: HOME }, 'hub-open': EVERYONE }, permissions: { [MY_IP_GROUP]: ALL, 'hub-open': { http: [8080] } }, default: 'deny' });
  });
  it('the old document goes back whole, without the fields the API sets', () => {
    const b = restoreBody(foreign)!;
    expect(b).toEqual({ project: PID, computer: CID, groups: foreign.groups, permissions: foreign.permissions, default: 'deny', enable_proxy: false, hooks: foreign.hooks });
    // What proves it was put back holds no password, and is the same for the same rules at another version.
    expect(rulesPrint(rulesFrom({ data: { ...b, file_version: 11 } })!)).toBe(rulesPrint(r));
    expect(rulesPrint(agent)).not.toBe(rulesPrint(r));
    expect(rulesPrint(r)).not.toMatch(/hash|ops|team/);
    expect(writeVerdict({ computer: CID, want: 'restore', print: rulesPrint(r), from: 10 }, [[{ [CID]: { ...r, version: 11 } }]])).toBe('applied');
  });
});

describe('a project\'s rules', () => {
  it('take the same websites, and are proved by them', () => {
    expect(projectMode(agent)).toBe('myIp');
    const plain = doc({ groups: {}, permissions: {}, default: 'allow' });
    const b = projectBodyFor(plain, { kind: 'myIp', ip: '203.0.113.7', sites: [SITE] }, PID)!;
    expect(b.permissions).toEqual({ [MY_IP_GROUP]: ALL, 'hub-open': { http: [8080] } });
    expect(projectReadsAs(doc(b), { kind: 'myIp', ip: '203.0.113.7', sites: [SITE] })).toBe(true);
    expect(projectReadsAs(doc(b), { kind: 'myIp', ip: '203.0.113.7' })).toBe(false);
    expect(projectWriteVerdict({ project: PID, want: 'myIp', ip: '203.0.113.7', sites: ['http:8080'], from: 2 }, [[{ [PID]: agent }]])).toBe('applied');
  });
});

describe('the list itself', () => {
  it('two lists are the same when they open the same ports', () => {
    expect(sameSites([{ program: 'http', port: 1, to: 3 }], [{ program: 'http', port: 3 }, { program: 'http', port: 1 }, { program: 'http', port: 2 }])).toBe(true);
    expect(sameSites([SITE], [{ program: 'https', port: 8080 }])).toBe(false);
    expect(sameSites(undefined, [])).toBe(true);
    expect(sitesFromKeys(siteKeys([SITE, { program: 'https', port: 1, to: 2 }]))).toEqual([SITE, { program: 'https', port: 1, to: 2 }]);
    expect(sitesFromKeys(['ftp:1'])).toBeNull();
    expect(splitOpen(agent)?.rest.groups.map((g) => g.name)).toEqual(['my-ip']);
  });
  it('a typed port is a whole number from 1 to 65535', () => {
    expect(['8080', ' 1 ', '65535'].map(parsePort)).toEqual([8080, 1, 65535]);
    expect(['', '0', '65536', '80.5', '-1', 'web', '8080-8090'].map(parsePort)).toEqual([null, null, null, null, null, null, null]);
  });
  it('offers the computer\'s own websites by name, each once, without the Hub\'s own programs', () => {
    const from = {
      listeners: [{ port: 8080, program: 'node', kind: 'web' }, { port: 3000, program: 'vite', kind: 'web' }, { port: 5432, program: 'postgres', kind: 'other' }, { port: 9000, program: 'kit', kind: 'web', kit: { name: null } }],
      aliases: [{ name: 'shop', url: 'https://shop.example.test', port: 8080, program: 'http' as const }],
      addresses: [{ host: 'corner-bakery.example.test', url: 'https://corner-bakery.example.test/', port: 8080, program: 'http' as const }],
    };
    expect(siteOffers(from).map((o) => [o.site.port, o.name, o.program])).toEqual([[8080, 'corner-bakery', 'node'], [3000, 'vite', 'vite']]);
    expect(siteInfo(SITE, from).url).toBe('https://corner-bakery.example.test/');
    expect(siteInfo({ program: 'http', port: 7000 }, from).name).toBeNull();
  });
});
