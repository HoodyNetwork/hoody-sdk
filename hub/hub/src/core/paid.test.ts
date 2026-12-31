// What went through, until it shows: the note counts for every read older than it, over a reload too, and for nobody else.
import { beforeEach, expect, it, vi } from 'vitest';

const at = vi.hoisted(() => ({ account: 'u1' as string | null, kept: {} as Record<string, unknown> }));
vi.mock('./ctx', () => ({ capture: () => ({ account: at.account }) }));
vi.mock('./kit-io', () => ({ partitioned: () => ({
  get: () => at.kept[at.account!],
  set: (v: unknown) => { at.kept[at.account!] = JSON.parse(JSON.stringify(v)); return true; },
  remove: () => delete at.kept[at.account!],
}) }));
import { finishPaid, notePaid, paidNotes, reloadPaid, withPaid } from './paid';

const row = (id: string, over: object = {}) => ({ id, state: 'held', delete_at: '2027-01-05T00:00:00Z' as string | null, active_operation_id: null as string | null, ...over });

beforeEach(() => { at.account = 'u1'; at.kept = {}; reloadPaid(); });

it('a read older than the payment shows the plan as paid; one from after it stands as it is', () => {
  const before = Date.now() - 1000;
  notePaid('a', 'pay');
  const rows = [row('a'), row('b')];
  const [a, b] = withPaid(rows, before, paidNotes());
  expect(a).toMatchObject({ state: 'held', delete_at: null });
  expect(a!.active_operation_id).toBeTruthy();
  expect(b).toBe(rows[1]);
  expect(withPaid(rows, Date.now() + 1, paidNotes())).toBe(rows);
});

it('an upgrade only has its change running', () => {
  notePaid('a', 'upgrade');
  expect(withPaid([row('a', { state: 'active' })], 0, paidNotes())[0]).toMatchObject({ state: 'active', delete_at: '2027-01-05T00:00:00Z', active_operation_id: expect.any(String) });
});

it('it survives a reload, and nobody else at this browser sees it', () => {
  notePaid('a', 'pay');
  reloadPaid();
  expect(Object.keys(paidNotes())).toEqual(['a']);
  at.account = 'u2';
  expect(paidNotes()).toEqual({});
  at.account = 'u1';
  expect(Object.keys(paidNotes())).toEqual(['a']);
});

it('once both were read it is no longer kept, but an older read in this tab still counts as paid', () => {
  notePaid('a', 'pay');
  finishPaid(Date.now() - 1000);
  expect(paidNotes().a!.done).toBeUndefined();
  finishPaid(Date.now() + 1);
  expect(paidNotes().a!.done).toBe(true);
  expect(at.kept.u1).toBeUndefined();
  expect(withPaid([row('a')], 0, paidNotes())[0]!.delete_at).toBeNull();
  reloadPaid();
  expect(paidNotes()).toEqual({});
});

it('a note of more than a day ago, or one it cannot read, says nothing', () => {
  at.kept.u1 = { a: { kind: 'pay', at: Date.now() - 25 * 3_600_000 }, b: { kind: 'x', at: Date.now() }, c: 7 };
  expect(paidNotes()).toEqual({});
});
