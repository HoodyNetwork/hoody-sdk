// The padlock's one rule, in every order the answers can come: after a change it says "closed" only once a read shows the new
// version in force. The table is worked out from what was sent and answered, never from the function under test.
import { describe, expect, it } from 'vitest';
import { CHANGE_LOST_MS, lockSays, rulesSay, type LockFacts, type RulesRead } from './parts/access.lock';

const T = 1_000_000;
const change = { from: 4, at: T };
const read = (o: Partial<RulesRead>): RulesRead => ({ version: 4, closes: false, onWay: false, at: T - 1_000, failed: false, ...o });
const before = read({});
const saved = { version: 5, closes: true, at: T + 2_000 };
const has = (at: number, value: 'yes' | 'no' | 'unknown' = 'no') => ({ value, at, failed: false });
const row = (listed: LockFacts['listed'], listedAt: number) => ({ listed, listedAt });

describe('an open computer is closed', () => {
  const cases: [string, LockFacts, string][] = [
    ['nothing answered yet', { ...row('none', T - 500), own: before, ownChange: change }, 'way'],
    ['the list first', { ...row('computer', T + 1_000), own: before, ownChange: change }, 'way'],
    ['the list first, the rules fail', { ...row('computer', T + 1_000), own: read({ failed: true }), ownChange: change }, 'unread'],
    ['the rules first, not in force', { ...row('none', T - 500), own: read({ ...saved, onWay: true }), ownChange: change, projectHas: has(T + 2_000) }, 'way'],
    ['both, not in force', { ...row('computer', T + 3_000), own: read({ ...saved, onWay: true }), ownChange: change }, 'way'],
    ['not in force, then asking fails', { ...row('computer', T + 3_000), own: read({ ...saved, onWay: true, failed: true }), ownChange: change }, 'unread'],
    ['a read sent before the save answers after it', { ...row('computer', T + 1_000), own: read({ at: T + 500 }), ownChange: change }, 'way'],
    ['the realm switched: nothing held, the list says it', { ...row('computer', T + 1_000), ownChange: change }, 'way'],
    ['the realm switched, and the rules cannot be read', { ...row('computer', T + 1_000), ownChange: change, ownFailed: true }, 'unread'],
    ['in force, the list after it', { ...row('computer', T + 3_000), own: read(saved), ownChange: change }, 'listed'],
    ['in force, the list from before', { ...row('none', T - 500), own: read(saved), ownChange: change, projectHas: has(T + 2_000) }, 'computer'],
    ['in force beside project rules', { ...row('project', T - 500), own: read(saved), ownChange: change, projectHas: has(T + 2_000, 'yes') }, 'both'],
    ['in force, a later read fails', { ...row('computer', T + 3_000), own: read({ ...saved, failed: true }), ownChange: change }, 'listed'],
    ['the change was lost: a late read shows the version from before', { ...row('none', T + CHANGE_LOST_MS), own: read({ at: T + CHANGE_LOST_MS + 1 }), ownChange: change }, 'listed'],
  ];
  it.each(cases)('%s', (_name, facts, want) => {
    const says = lockSays(facts);
    expect(says.kind === 'scope' ? says.scope : says.kind).toBe(want);
  });
});

describe('a closed computer is opened', () => {
  const was = read({ closes: true });
  const opened = read({ version: 5, at: T + 2_000 });
  const cases: [string, LockFacts, string][] = [
    ['the list first', { ...row('none', T + 1_000), own: was, ownChange: change }, 'way'],
    ['the rules first, not in force', { ...row('computer', T - 500), own: { ...opened, onWay: true }, ownChange: change, projectHas: has(T + 2_000) }, 'way'],
    ['in force, the list from before', { ...row('computer', T - 500), own: opened, ownChange: change, projectHas: has(T + 2_000) }, 'none'],
    ['in force, the list after it', { ...row('none', T + 3_000), own: opened, ownChange: change }, 'listed'],
  ];
  it.each(cases)('%s', (_name, facts, want) => {
    const says = lockSays(facts);
    expect(says.kind === 'scope' ? says.scope : says.kind).toBe(want);
  });
});

describe('the rules of its project are changed', () => {
  const ruled = read({ version: 5, closes: true, at: T + 2_000 });
  const cases: [string, LockFacts, string][] = [
    ['the list first', { ...row('project', T + 1_000), project: before, projectChange: change }, 'way'],
    ['not in force', { ...row('project', T + 3_000), project: { ...ruled, onWay: true }, projectChange: change }, 'way'],
    ['the rules fail', { ...row('project', T + 1_000), projectChange: change, projectFailed: true }, 'unread'],
    ['in force, its page of the list is from before', { ...row('none', T - 500), project: ruled, projectChange: change }, 'way'],
    ['in force, its page read after it', { ...row('project', T + 3_000), project: ruled, projectChange: change }, 'listed'],
  ];
  it.each(cases)('%s', (_name, facts, want) => expect(lockSays(facts).kind).toBe(want));
});

describe('several changes, late lists and failures', () => {
  const inForce = read(saved);
  const third = { from: 6, at: T + 1_500 };
  const projectOpened = read({ version: 5, at: T + 2_000 });
  const cases: [string, LockFacts, string][] = [
    ['three changes in a row, the read is from before the first', { ...row('computer', T + 1_800), own: read({ closes: true }), ownChange: third }, 'way'],
    ['three changes in a row, the read shows the second', { ...row('computer', T + 1_800), own: read({ version: 6, closes: true, at: T + 1_900 }), ownChange: third }, 'way'],
    ['the same, and the next read fails', { ...row('computer', T + 1_800), own: read({ version: 6, closes: true, at: T + 1_900, failed: true }), ownChange: third }, 'unread'],
    ['opened, the project was not read, the list is from before', { ...row('computer', T - 500), own: read({ version: 5, at: T + 2_000 }), ownChange: change }, 'way'],
    ['closed, the project could not be read, the list is from before', { ...row('none', T - 500), own: inForce, ownChange: change, projectHas: { ...has(T + 2_000), failed: true } }, 'way'],
    ['closed, whether the project has rules is not known', { ...row('none', T - 500), own: inForce, ownChange: change, projectHas: has(T + 2_000, 'unknown') }, 'way'],
    ['the same, and the list cannot be read', { ...row('none', T - 500), listFailed: true, own: inForce, ownChange: change }, 'unread'],
    ['a list sent before the change answers just after the rules', { ...row('none', T + 2_300), own: inForce, ownChange: change }, 'way'],
    ['the rules read again later: the list from after the change still counts', { ...row('computer', T + 3_000), own: read({ ...saved, at: T + 9_000 }), ownChange: { ...change, seen: T + 2_000 } }, 'listed'],
    ['the project opened, a list sent before it answers after the change', { ...row('project', T + 100), project: projectOpened, projectChange: change }, 'way'],
    ['the project opened, whether it has rules was read before that', { ...row('project', T - 500), own: read({ at: T + 100 }), project: projectOpened, projectChange: change, projectHas: has(T + 100, 'yes') }, 'way'],
    ['a change long in force, the rules no longer held: the list read since counts', { ...row('computer', T + 90_000), ownChange: { ...change, seen: T + 2_000, held: true } }, 'listed'],
    ['the same, and the rules cannot be read', { ...row('project', T + 90_000), projectChange: { ...change, seen: T + 2_000, held: true }, projectFailed: true }, 'listed'],
    ['seen but never in force, the rules no longer held', { ...row('computer', T + 90_000), ownChange: { ...change, seen: T + 2_000 } }, 'way'],
    ['in force, the rules no longer held, the list is from before', { ...row('none', T + 2_100), ownChange: { ...change, seen: T + 2_000, held: true } }, 'way'],
    ['the change of the project was lost',{ ...row('none', T - 500), project: read({ at: T + CHANGE_LOST_MS + 1 }), projectChange: change }, 'listed'],
  ];
  it.each(cases)('%s', (_name, facts, want) => {
    const says = lockSays(facts);
    expect(says.kind === 'scope' ? says.scope : says.kind).toBe(want);
  });
});

describe('nothing was changed in this tab', () => {
  const cases: [string, LockFacts, string][] = [
    ['its rules were never read: the list row', row('computer', T), 'listed'],
    ['the list says closed after a read that said open', { ...row('computer', T), own: before }, 'way'],
    ['the same, and asking failed', { ...row('both', T), own: read({ failed: true }) }, 'unread'],
    ['read on its way, changed elsewhere', { ...row('computer', T), own: read({ closes: true, onWay: true, at: T + 1 }) }, 'way'],
    ['read closed, the list agrees', { ...row('computer', T), own: read({ closes: true }) }, 'listed'],
    ['the list says open after a read that said closed', { ...row('none', T), own: read({ closes: true }) }, 'way'],
    ['a read after the list says open, the project was not read', { ...row('computer', T), own: read({ at: T + 50 }) }, 'none'],
    ['the same beside project rules', { ...row('both', T), own: read({ at: T + 50 }) }, 'project'],
    ['a read after the list says closed', { ...row('none', T), own: read({ closes: true, at: T + 50 }) }, 'computer'],
    ['a read after the list that failed counts for nothing', { ...row('computer', T), own: read({ at: T + 50, failed: true }) }, 'listed'],
  ];
  it.each(cases)('%s', (_name, facts, want) => {
    const says = lockSays(facts);
    expect(says.kind === 'scope' ? says.scope : says.kind).toBe(want);
  });
  it('the project was opened, and a read sent before that answers after it: the list decides', () => {
    const project = read({ version: 5, at: T + 2_000 });
    const facts: LockFacts = { ...row('project', T + 2_100), own: read({ at: T + 2_200 }), project, projectChange: change, projectHas: has(T + 2_200, 'yes') };
    expect(lockSays(facts)).toMatchObject({ kind: 'way', list: true });
    expect(lockSays({ ...facts, ...row('none', T + 3_000), own: read({ at: T + 3_100 }), projectHas: has(T + 2_500, 'yes') }).kind).toBe('listed');
    // Asked again once the change was seen: that answer counts, also long after the change and beside a row that is old by then.
    expect(lockSays({ ...facts, ...row('project', T + 90_000), own: read({ at: T + 95_000 }), projectHas: has(T + 95_000, 'no') })).toEqual({ kind: 'scope', scope: 'none' });
  });
});

describe('the rules in words, for a place that reads them itself', () => {
  const opened = read({ version: 5, at: T + 2_000 });
  const cases: [string, LockFacts, string][] = [
    ['nothing was changed', { ...row(undefined, 0), own: before }, 'holds'],
    ['a change just sent', { ...row(undefined, 0), own: before, ownChange: change }, 'way'],
    ['the same, and asking failed', { ...row(undefined, 0), own: read({ failed: true }), ownChange: change }, 'unread'],
    ['saved, not in force', { ...row(undefined, 0), own: read({ ...saved, onWay: true }), ownChange: change }, 'way'],
    ['the same, and asking failed after that', { ...row(undefined, 0), own: read({ ...saved, onWay: true, failed: true }), ownChange: change }, 'unread'],
    ['in force: no list is waited for', { ...row(undefined, 0), own: read(saved), ownChange: change }, 'holds'],
    ['the project changed, whether it has rules was read before', { ...row(undefined, 0), own: before, project: opened, projectChange: change, projectHas: has(T - 500, 'yes') }, 'way'],
    ['the project changed, asking that again failed', { ...row(undefined, 0), own: before, project: opened, projectChange: change, projectHas: { ...has(T - 500, 'yes'), failed: true } }, 'unread'],
    ['the project changed, asked again', { ...row(undefined, 0), own: before, project: opened, projectChange: change, projectHas: has(T + 2_300) }, 'holds'],
  ];
  it.each(cases)('%s', (_name, facts, want) => { expect(rulesSay(facts)).toBe(want); });
});
