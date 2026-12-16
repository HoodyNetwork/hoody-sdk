// The default-candidates answer is parsed at the boundary (parts/defaultSwitch.logic.ts candidatesOf): real shapes read,
// one malformed row per field read, the contradictions, and the rules the menu and the guided delete take from it.
import { describe, expect, it } from 'vitest';
import { candidatesOf, deleteBlockOf, deleteGate, deleteRefusedForDefault, guidedStep, liveDefault, makeDefaultProves, menuDefault, ownershipOf, reasonOf, switchPlace, type Candidates } from './parts/defaultSwitch.logic';

const A = 'c0a7150000000000000000a1';
const C = 'c0a7150000000000000000c3';
const F = 'c0a7150000000000000000f6';
const B = 'c0a7150000000000000000b2';
const P1 = '6a0000000000000000000001';
const P2 = '6a0000000000000000000002';
const S = '5e0000000000000000000012';

const row = (id: string, o: Record<string, unknown> = {}) => ({ id, name: `n-${id.slice(-2)}`, project_id: P1, server_id: S, is_default: false, eligible: true, reason: null, delete_blocked: null, ...o });
const answer = (o: Record<string, unknown> = {}, rows: unknown[] = [row(C, { is_default: true, eligible: false }), row(A), row(F), row(B, { project_id: P2, eligible: false, reason: 'DEFAULT_NOT_IN_FIRST_PROJECT' })]) => ({
  statusCode: 200,
  data: { current_default: { id: C, name: 'cedar', valid: true }, can_switch: true, switch_blocked: null, computers: rows, ...o },
});

describe('candidatesOf: real shapes', () => {
  it('reads the contract shape, rows in the API order', () => {
    const c = candidatesOf(answer())!;
    expect(c.current).toEqual({ id: C, name: 'cedar', valid: true });
    expect(c.canSwitch).toBe(true);
    expect(c.switchBlocked).toBeNull();
    expect(c.rows.map((r) => r.id)).toEqual([C, A, F, B]);
    expect(c.rows[3]).toMatchObject({ eligible: false, reason: 'DEFAULT_NOT_IN_FIRST_PROJECT', projectId: P2 });
  });
  it('no default at all, a blocked switch, a null server and a delete block all read', () => {
    const c = candidatesOf(answer({ current_default: null, can_switch: false, switch_blocked: 'NO_BASE_FREE_SERVER' }, [row(A, { server_id: null, delete_blocked: 'COMPUTER_SERVER_MISSING' })]))!;
    expect(c.current).toBeNull();
    expect(c.switchBlocked).toBe('NO_BASE_FREE_SERVER');
    expect(c.rows[0]).toMatchObject({ serverId: null, deleteBlocked: 'COMPUTER_SERVER_MISSING' });
  });
  it('an empty list reads (no computer of the owner listed)', () => {
    expect(candidatesOf(answer({ current_default: null }, []))?.rows).toEqual([]);
  });
});

describe('candidatesOf: one malformed value per field read is unknown', () => {
  const bad: [string, unknown][] = [
    ['no data', { statusCode: 200 }],
    ['data is a list', { data: [] }],
    ['current_default not an object', answer({ current_default: 'cedar' })],
    ['current_default.id missing', answer({ current_default: { name: 'cedar', valid: true } })],
    ['current_default.name missing', answer({ current_default: { id: C, valid: true } })],
    ['current_default.valid not boolean', answer({ current_default: { id: C, name: 'cedar', valid: 'yes' } })],
    ['can_switch missing', answer({ can_switch: undefined })],
    ['switch_blocked a number', answer({ switch_blocked: 3 })],
    ['computers missing', answer({ computers: undefined })],
    ['row id empty', answer({}, [row('')])],
    ['row name missing', answer({ current_default: null }, [{ ...row(A), name: undefined }])],
    ['row project_id missing', answer({ current_default: null }, [{ ...row(A), project_id: undefined }])],
    ['row server_id a number', answer({ current_default: null }, [row(A, { server_id: 7 })])],
    ['row is_default missing', answer({ current_default: null }, [row(A, { is_default: undefined })])],
    ['row eligible missing', answer({ current_default: null }, [row(A, { eligible: 'true' })])],
    ['row reason not a code', answer({ current_default: null }, [row(A, { eligible: false, reason: 'not a code!' })])],
    ['row delete_blocked not a code', answer({ current_default: null }, [row(A, { delete_blocked: { code: 'X' } })])],
    ['row not an object', answer({ current_default: null }, ['atlas'])],
  ];
  it.each(bad)('%s', (_why, raw) => {
    expect(candidatesOf(raw)).toBeNull();
  });
});

describe('candidatesOf: contradictions are unknown', () => {
  const bad: [string, unknown][] = [
    ['a blocked switch without why', answer({ can_switch: false, switch_blocked: null })],
    ['an open switch that names a block', answer({ switch_blocked: 'NO_BASE_FREE_SERVER' })],
    ['an eligible row with a reason', answer({}, [row(C, { is_default: true, eligible: false }), row(A, { reason: 'DEFAULT_COMPUTER_STATE' })])],
    ['an ineligible row that says no why', answer({}, [row(C, { is_default: true, eligible: false }), row(A, { eligible: false })])],
    ['two defaults', answer({}, [row(C, { is_default: true, eligible: false }), row(A, { is_default: true, eligible: false })])],
    ['a default row current_default does not name', answer({ current_default: null }, [row(C, { is_default: true, eligible: false })])],
    ['a default row another current_default names', answer({ current_default: { id: A, name: 'atlas', valid: true } }, [row(C, { is_default: true, eligible: false }), row(A)])],
    ['one computer listed twice', answer({}, [row(C, { is_default: true, eligible: false }), row(A), row(A)])],
  ];
  it.each(bad)('%s', (_why, raw) => {
    expect(candidatesOf(raw)).toBeNull();
  });
});

describe('words for codes', () => {
  it('known codes keep their name, any other is other', () => {
    expect(reasonOf('DEFAULT_SERVER_UNSUPPORTED')).toBe('DEFAULT_SERVER_UNSUPPORTED');
    expect(reasonOf('SOMETHING_NEW')).toBe('other');
    expect(deleteBlockOf('SUBSERVER_DORMANT')).toBe('SUBSERVER_DORMANT');
    expect(deleteBlockOf('SOMETHING_NEW')).toBe('other');
  });
});

describe('where the default may change, and which delete is guided', () => {
  it('only a sign-in session under All realms', () => {
    expect(switchPlace(true, 'all')).toBe(true);
    expect(switchPlace(false, 'all')).toBe(false);
    expect(switchPlace(true, '6a00000000000000000000ff')).toBe(false);
  });
  it('a live default is the default whose server has not ended', () => {
    expect(liveDefault({ is_default: true })).toBe(true);
    expect(liveDefault({ is_default: true, server_expired: true })).toBe(false);
    expect(liveDefault({ is_default: false })).toBe(false);
    expect(liveDefault({})).toBe(false);
  });
});

describe('menuDefault', () => {
  const c = candidatesOf(answer())!;
  it('an eligible own computer is on; the default and a computer not listed have none', () => {
    expect(menuDefault({ id: A }, true, { data: c, isError: false })).toEqual({ kind: 'on' });
    expect(menuDefault({ id: C, is_default: true }, true, { data: c, isError: false })).toEqual({ kind: 'none' });
    expect(menuDefault({ id: 'c0a715000000000000000107' }, true, { data: c, isError: false })).toEqual({ kind: 'none' });
  });
  it('an ineligible row is off with its reason; a blocked switch turns every row off with its why', () => {
    expect(menuDefault({ id: B }, true, { data: c, isError: false })).toEqual({ kind: 'off', reason: 'DEFAULT_NOT_IN_FIRST_PROJECT' });
    const blocked = candidatesOf(answer({ can_switch: false, switch_blocked: 'DEFAULT_BEING_PREPARED' }))!;
    expect(menuDefault({ id: A }, true, { data: blocked, isError: false })).toEqual({ kind: 'off', reason: 'DEFAULT_BEING_PREPARED' });
  });
  it('before the read: loading, or unread after a failure, for an own computer only', () => {
    expect(menuDefault({ id: A }, true, { data: undefined, isError: false })).toEqual({ kind: 'loading' });
    expect(menuDefault({ id: A }, true, { data: undefined, isError: true })).toEqual({ kind: 'unread' });
    expect(menuDefault({ id: A }, false, { data: undefined, isError: false })).toEqual({ kind: 'none' });
  });
});

describe('guidedStep', () => {
  const read = (o: Record<string, unknown> = {}, rows?: unknown[]): Candidates => candidatesOf(answer(o, rows))!;
  it('picks from the eligible others in the API order', () => {
    expect(guidedStep(read(), C)).toEqual({ kind: 'pick', rows: [expect.objectContaining({ id: A }), expect.objectContaining({ id: F })] });
  });
  it('a blocked switch stops before any pick', () => {
    expect(guidedStep(read({ can_switch: false, switch_blocked: 'DEFAULT_SUPPORT_REQUIRED' }), C)).toEqual({ kind: 'stop', why: { switch: 'DEFAULT_SUPPORT_REQUIRED' } });
  });
  it.each(['LAST_COMPUTER_ON_FREE_SERVER', 'SUBSERVER_DORMANT', 'COMPUTER_SERVER_MISSING', 'COMPUTER_QUARANTINED', 'COMPUTER_FINALIZING'])('the default blocked from delete by %s stops', (code) => {
    expect(guidedStep(read({}, [row(C, { is_default: true, eligible: false, delete_blocked: code }), row(A)]), C)).toEqual({ kind: 'stop', why: { delete: code } });
  });
  it('no eligible other: none', () => {
    expect(guidedStep(read({}, [row(C, { is_default: true, eligible: false }), row(B, { project_id: P2, eligible: false, reason: 'DEFAULT_NOT_IN_FIRST_PROJECT' })]), C)).toEqual({ kind: 'none' });
  });
  it('after the switch: free when nothing blocks the delete, stop when something still does', () => {
    const after = read({ current_default: { id: A, name: 'atlas', valid: true } }, [row(C), row(A, { is_default: true, eligible: false })]);
    expect(guidedStep(after, C)).toEqual({ kind: 'free' });
    const still = read({ current_default: { id: A, name: 'atlas', valid: true } }, [row(C, { delete_blocked: 'LAST_COMPUTER_ON_FREE_SERVER' }), row(A, { is_default: true, eligible: false })]);
    expect(guidedStep(still, C)).toEqual({ kind: 'stop', why: { delete: 'LAST_COMPUTER_ON_FREE_SERVER' } });
  });
  it('a computer the read does not list is gone', () => {
    expect(guidedStep(read(), 'c0a715000000000000000118')).toEqual({ kind: 'gone' });
  });
});

describe('makeDefaultProves', () => {
  it('only a read that names the sent computer the default proves it', () => {
    const after = candidatesOf(answer({ current_default: { id: A, name: 'atlas', valid: true } }, [row(C), row(A, { is_default: true, eligible: false })]));
    expect(makeDefaultProves({ computer: A }, [[after]])).toBe('applied');
    expect(makeDefaultProves({ computer: A }, [[candidatesOf(answer())]])).toBeUndefined();
    expect(makeDefaultProves({ computer: A }, [[]])).toBeUndefined();
    expect(makeDefaultProves({}, [[after]])).toBeUndefined();
  });
});

describe('the API\'s own shape: the valid default row is eligible with no reason', () => {
  const real = candidatesOf(answer({}, [row(C, { is_default: true, eligible: true }), row(A), row(B, { project_id: P2, eligible: false, reason: 'DEFAULT_NOT_IN_FIRST_PROJECT' })]))!;
  it('reads, and the default is never offered nor given the item', () => {
    expect(real.rows[0]).toMatchObject({ isDefault: true, eligible: true, reason: null });
    expect(menuDefault({ id: C, is_default: true }, true, { data: real, isError: false })).toEqual({ kind: 'none' });
    expect(guidedStep(real, C)).toEqual({ kind: 'pick', rows: [expect.objectContaining({ id: A })] });
  });
  it('a default the caller can\'t see: current_default null, no row flagged, every eligible row on', () => {
    const hidden = candidatesOf(answer({ current_default: null }, [row(A), row(F)]))!;
    expect(hidden.current).toBeNull();
    expect(menuDefault({ id: A }, true, { data: hidden, isError: false })).toEqual({ kind: 'on' });
  });
});

describe('ownershipOf and deleteGate', () => {
  const U = '64f0ada00000000000000001';
  const projects = [{ id: P1, owner: U }, { id: P2, owner: 'f'.repeat(24) }, { id: '6a0000000000000000000003' }];
  it('own, other, unknown', () => {
    expect(ownershipOf({ project_id: P1 }, projects, U)).toBe('own');
    expect(ownershipOf({ project_id: P2 }, projects, U)).toBe('other');
    expect(ownershipOf({ project_id: '6a0000000000000000000003' }, projects, U)).toBe('unknown');
    expect(ownershipOf({ project_id: P1 }, undefined, U)).toBe('unknown');
    expect(ownershipOf({ project_id: P1 }, projects, null)).toBe('unknown');
  });
  const live = { is_default: true };
  it('a live default is never plain: the place first, then whose it is', () => {
    expect(deleteGate(live, 'unknown', false)).toEqual({ kind: 'off', why: 'elsewhere' });
    expect(deleteGate(live, 'own', false)).toEqual({ kind: 'off', why: 'elsewhere' });
    expect(deleteGate(live, 'unknown', true)).toEqual({ kind: 'off', why: 'checking' });
    expect(deleteGate(live, 'other', true)).toEqual({ kind: 'off', why: 'notYours' });
    expect(deleteGate(live, 'own', true)).toEqual({ kind: 'guided' });
  });
  it('an expired default and any other computer delete plainly, whatever is known', () => {
    expect(deleteGate({ is_default: true, server_expired: true }, 'unknown', false)).toEqual({ kind: 'plain' });
    expect(deleteGate({ is_default: false }, 'unknown', true)).toEqual({ kind: 'plain' });
  });
  it('a refusal reads the default state again for the DELETE codes and any 409 only', () => {
    expect(deleteRefusedForDefault({ outcome: 'failed', code: 'COMPUTER_IS_DEFAULT', status: 403 })).toBe(true);
    expect(deleteRefusedForDefault({ outcome: 'failed', code: 'LAST_COMPUTER_ON_FREE_SERVER', status: 409 })).toBe(true);
    expect(deleteRefusedForDefault({ outcome: 'failed', code: 'INVALID_STATE', status: 409 })).toBe(true);
    expect(deleteRefusedForDefault({ outcome: 'failed', code: 'FORBIDDEN', status: 403 })).toBe(false);
    expect(deleteRefusedForDefault({ outcome: 'pending' })).toBe(false);
  });
});
