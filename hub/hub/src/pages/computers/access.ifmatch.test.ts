// Vitest: the three If-Match access verdicts (whole rules, a people-or-keys step, a project's rules) are one rule,
// ifMatchVerdict. Past `from` a write over `from` can no longer take effect, so a read that does not show it
// releases it ('not_applied' in core's sense: lock freed, key kept). Only at from + 1 is it also known never to have
// applied; at a later version it may have applied and been overwritten, which is why no page words that release as
// "not made". The version still `from` or older, or a document that is not this one: nothing proved.
import { describe, expect, it } from 'vitest';
import { ifMatchVerdict, MY_IP_GROUP, rulesFrom, writeVerdict, type AccessRules } from './parts/access.logic';
import { stepVerdict } from './parts/access.picked';
import { projectWriteVerdict } from './parts/projectPerms.logic';

const CID = '64b7f0c2a1e3d4f5a6b7c8d9';
const PID = '74b7f0c2a1e3d4f5a6b7c8d0';
const at = (v: number, d: Record<string, unknown>): AccessRules => rulesFrom({ data: { project: PID, computer: CID, file_version: v, ...d } })!;
const shut = (v: number) => at(v, { groups: {}, permissions: {}, default: 'deny' });
const open = (v: number) => at(v, { groups: {}, permissions: {}, default: 'allow' });

// Each verdict, asked for "private" (deny by default) or the step that writes it, over version 3.
const cases = [
  { name: 'writeVerdict', judge: (r: AccessRules) => writeVerdict({ computer: CID, want: 'private', from: 3 }, [[{ [CID]: r }]]) },
  { name: 'stepVerdict', judge: (r: AccessRules) => stepVerdict({ computer: CID, from: 3, op: 'deny' }, [[{ [CID]: r }]]) },
  { name: 'projectWriteVerdict', judge: (r: AccessRules) => projectWriteVerdict({ project: PID, want: 'private', from: 3 }, [[{ [PID]: r }]]) },
];

describe('ifMatchVerdict', () => {
  it('unknown at or before from, as asked = applied, otherwise released', () => {
    expect(ifMatchVerdict(3, 2, () => true)).toBeUndefined();
    expect(ifMatchVerdict(3, 3, () => true)).toBeUndefined();
    expect(ifMatchVerdict(3, 4, () => true)).toBe('applied');
    expect(ifMatchVerdict(3, 4, () => false)).toBe('not_applied');
    expect(ifMatchVerdict(3, 9, () => false)).toBe('not_applied');
    expect(ifMatchVerdict(3, Number.NaN, () => true)).toBeUndefined();
  });
  it('reads nothing of the document until the version moved', () => {
    let asked = 0;
    expect(ifMatchVerdict(3, 3, () => (asked++, true))).toBeUndefined();
    expect(asked).toBe(0);
  });
});

describe.each(cases)('$name follows ifMatchVerdict', ({ judge }) => {
  it.each([2, 3])('version %i (from or older): nothing proved', (v) => {
    expect(judge(shut(v))).toBeUndefined();
    expect(judge(open(v))).toBeUndefined();
  });
  it.each([4, 5, 9])('version %i, as asked: applied; otherwise released, never held', (v) => {
    expect(judge(shut(v))).toBe('applied');
    expect(judge(open(v))).toBe('not_applied');
  });
  it('the same answers as the rule itself, at from + 1 and past it', () => {
    for (const v of [2, 3, 4, 7]) for (const r of [shut(v), open(v)]) {
      expect(judge(r)).toBe(ifMatchVerdict(3, v, () => r.allowByDefault === false));
    }
  });
});

it('the "Only my IP" write keeps its address rule under the shared verdict', () => {
  const mine = (v: number, range: string) => at(v, { groups: { [MY_IP_GROUP]: { type: 'ip', range } }, permissions: { [MY_IP_GROUP]: { '*': true, logs: true } }, default: 'deny' });
  const id = { computer: CID, want: 'myIp', ip: '198.51.100.4', from: 3 };
  expect(writeVerdict(id, [[{ [CID]: mine(5, '198.51.100.4/32') }]])).toBe('applied');
  expect(writeVerdict(id, [[{ [CID]: mine(5, '198.51.100.5/32') }]])).toBe('not_applied');
  expect(writeVerdict(id, [[{ [CID]: mine(3, '198.51.100.4/32') }]])).toBeUndefined();
});
