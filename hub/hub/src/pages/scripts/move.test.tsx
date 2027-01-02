// drawn: the words before and after the move, and whether its button can be pressed, are decided in the drawn window
// Vitest: Rename or move. Where a typed place leads, what the window says before it sends, what it sends, and what stands after a
// taken name, a lost answer and a file that did not come along. The data layer runs; only the network answers here.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider, queryClient } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, onFetch, R1, settle, TARGET } from '@core/test/env';
import { SCHEDULE_SETTLE, caps, movePlan, movedAway, notTaken, placeOf, toItems } from './logic';
import { useOverview } from './data';
import { MoveScript, leftBehind } from './parts/MoveScript';
import strings from './strings.en.json';
import type { CompScripts, ScriptItem } from './types';

const row = (path: string, magicComments = {}) => ({ path, magicComments }) as never;
const A = 'default/1/a.ts';

describe('where a typed place leads', () => {
  const rows = [row(A), row('default/1/taken.ts', { label: 'Report' }), row('default/2/free.ts'), row('default/1/orders/[id].ts', { label: 'Order' })];
  it.each([
    ['b', { to: 'default/1/b.ts', route: '/b' }],
    ['/reports/daily', { to: 'default/1/reports/daily.ts', route: '/reports/daily' }],
    ['b.ts', { to: 'default/1/b.ts', route: '/b' }],
    ['b.js', { problem: 'reserved' }],
    ['free', { to: 'default/1/free.ts', route: '/free' }],
    ['a', { problem: 'same' }],
    ['  ', { problem: 'empty' }],
    ['my report', { problem: 'chars' }],
    ['../x', { problem: 'chars' }],
    ['taken', { problem: 'taken', route: '/taken', by: 'Report' }],
    // hoody-exec takes both for one address, whatever the part is called.
    ['orders/[part]', { problem: 'taken', route: '/orders/:part', by: 'Order' }],
    ['orders/new', { to: 'default/1/orders/new.ts', route: '/orders/new' }],
    // A name with a dot first is never run by a schedule.
    ['.daily', { problem: 'reserved' }],
  ])('%s', (typed, want) => { expect(movePlan(A, typed, rows)).toEqual(want); });
  it('keeps the folder and the ending', () => {
    expect(movePlan('default/3/x/old.js', 'x/new', [])).toEqual({ to: 'default/3/x/new.js', route: '/x/new' });
    expect(placeOf('default/3/x/old.js')).toBe('x/old');
  });
});

it('a program that would leave the secret values behind offers no rename', () => {
  expect(caps({ features: [], built: '2026-12-30T00:00:00Z' }).moves).toBe(true);
  expect(caps({ features: [], built: '2026-11-01T00:00:00Z' }).moves).toBe(false);
  expect(caps({ features: [] }).moves).toBe(false);
});

it('names only what stayed behind', () => {
  expect(leftBehind({ companions: [{ path: 'default/1/a.env', outcome: 'stayed' }, { path: 'default/1/a.md', outcome: 'moved' }, null] })).toEqual(['a.env']);
  expect(leftBehind({ data: 1 })).toEqual([]);
});

it('a move whose answer was lost is followed once the list has the script at its new place only', () => {
  const at = (...paths: string[]) => paths.map((path) => ({ id: `atlas.1111~${path}` }));
  const sent = { from: 'atlas.1111~a.ts', to: 'atlas.1111~b.ts' };
  expect(movedAway(at('b.ts', 'c.ts'), 'atlas.1111~a.ts', sent)?.id).toBe('atlas.1111~b.ts');
  expect(movedAway(at('a.ts', 'b.ts'), 'atlas.1111~a.ts', sent)).toBeUndefined();
  expect(movedAway(at('c.ts'), 'atlas.1111~a.ts', sent)).toBeUndefined();
  expect(movedAway(at('b.ts'), 'atlas.1111~x.ts', sent)).toBeUndefined();
  expect(movedAway(at('b.ts'), 'atlas.1111~a.ts', null)).toBeUndefined();
});

describe('a schedule the computer did not take', () => {
  const last = (notRunning: string[] | undefined) => toItems([{
    id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', err: null, caps: {}, agent: {}, realmIds: [], instances: {}, aliases: [], summary: {},
    rows: [row(A, { schedule: '* * * * *' })], notRunning,
  } as never])[0]?.lastRun;
  it('says so for the script it is about', () => {
    expect(last([A])).toBe('notRunning');
    expect(last(['default/1/b.ts'])).not.toBe('notRunning');
    expect(last(undefined)).not.toBe('notRunning');
  });
  it('only after a read made a while after it was first missing: the computer takes a new schedule after it has answered', () => {
    const since = new Map<string, number>(), miss = [{ path: A, as: 'r1' }];
    expect(notTaken(since, miss, 1000, 1000)).toEqual([]);
    expect(notTaken(since, miss, 1000 + SCHEDULE_SETTLE - 1, 60_000)).toEqual([]);
    expect(notTaken(since, miss, 1000 + SCHEDULE_SETTLE, 60_000)).toEqual([A]);
    // The person corrected its schedule: the computer may still be loading the file as it is now.
    expect(notTaken(since, [{ path: A, as: 'r2' }], 61_000, 61_000)).toEqual([]);
    expect(notTaken(since, [{ path: A, as: 'r2' }], 61_000 + SCHEDULE_SETTLE, 70_000)).toEqual([A]);
    // Taken, then missing again: it starts anew.
    expect(notTaken(since, [], 71_000, 71_000)).toEqual([]);
    expect(notTaken(since, miss, 80_000, 80_000)).toEqual([]);
    // An old read never says it.
    expect(notTaken(new Map(), [{ path: A, as: 'r1' }], 1000, 90_000)).toEqual([]);
  });
});

describe('the window', () => {
  const item = { id: 'atlas.1111~a.ts', compId: TARGET.container.id, compName: 'atlas', compHandle: 'atlas.1111', path: A, name: 'A', route: '/a', pattern: '/a', served: true } as unknown as ScriptItem;
  const comp = (more = {}) => ({ id: TARGET.container.id, name: 'atlas', handle: 'atlas.1111', state: 'on', rows: [row(A)], aliases: [], ...more }) as unknown as CompScripts;
  const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
  const moved = vi.fn();
  const sending = vi.fn();
  const found = vi.fn();
  const open = (props: { unsaved?: boolean; comp?: CompScripts } = {}) => render(<MoveScript item={item} comp={props.comp ?? comp()} unsaved={!!props.unsaved} onClose={() => undefined} onSend={sending} onMoved={moved} onFound={found} />, { wrapper: CoreQueryProvider });
  const field = () => screen.getByRole('textbox', { name: strings['move.field'] });
  const type = (value: string) => { fireEvent.change(field(), { target: { value } }); };
  const press = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['move.action'] })); await flush(); }); };
  const sent = () => calls.filter((c) => /scripts\/move/.test(c.url));

  beforeEach(() => {
    boot({ realm: R1 });
    queryClient.clear();
    calls.length = 0;
    moved.mockClear();
    sending.mockClear();
    onFetch(() => ({ status: 200, body: { moved: true, companions: [] } }));
    setTarget(TARGET);
  });

  it('opens on the present place and says the new address before anything is sent', async () => {
    open();
    expect((field() as HTMLInputElement).value).toBe('a');
    expect(document.body.textContent).toContain(strings['move.address'].replace('{{route}}', '—'));
    type('reports/daily');
    expect(document.body.textContent).toContain('/reports/daily');
    expect(document.body.textContent).toContain('/a stops answering.');
    expect(sent()).toHaveLength(0);
    await press();
    expect(sent()).toHaveLength(1);
    expect(JSON.stringify(sent()[0])).toContain('default/1/reports/daily.ts');
    expect(JSON.stringify(sent()[0])).not.toContain('overwrite');
    expect(sending).toHaveBeenCalledWith('default/1/reports/daily.ts');
    expect(moved).toHaveBeenCalledWith('default/1/reports/daily.ts');
  });
  it('names public links too, also while they could not be read', () => {
    open({ comp: comp({ aliases: [], aliasesRead: false }) });
    type('b');
    expect(document.body.textContent).toContain('and so do public links to it');
  });
  it('sends nothing while code is not saved', async () => {
    open({ unsaved: true });
    type('b');
    expect(document.body.textContent).toContain(strings['move.unsaved']);
    await press();
    expect(sent()).toHaveLength(0);
  });
  it('a name taken meanwhile is said at the field, and another one can be sent', async () => {
    onFetch(() => ({ status: 409, body: { error: 'Destination already exists. Set overwrite=true to replace' } }));
    open();
    type('b');
    await press();
    expect(document.body.textContent).toContain('/b is already used. Pick another address.');
    expect(moved).not.toHaveBeenCalled();
    // The page forgets it: `b` is another script, and would be opened once `a` is deleted.
    expect(sending).toHaveBeenLastCalledWith(null);
    onFetch(() => ({ status: 200, body: { moved: true } }));
    type('c');
    await press();
    expect(moved).toHaveBeenCalledWith('default/1/c.ts');
  });
  it('a lost answer is not called a failure and is not sent again', async () => {
    onFetch(() => ({ status: 504, body: '' }));
    open();
    type('b');
    await press();
    expect(document.body.textContent).toContain(strings['outcome.pending.settings']);
    await press();
    expect(sent()).toHaveLength(1);
    expect(moved).not.toHaveBeenCalled();
    expect(sending).toHaveBeenLastCalledWith('default/1/b.ts');
  });
  it('Check again says where the script is once the list has it at its new place, takes nobody there and sends nothing', async () => {
    let listed = [A];
    onFetch((call) => (call.method === 'POST' ? { status: 504, body: '' } : { status: 200, body: { data: { computers: [{ id: TARGET.container.id, name: 'atlas', status: 'running', realm_ids: [R1] }] }, scripts: listed.map((path) => ({ path })), schedules: [], summary: [] } }));
    // The page behind the window holds the reads a check makes again.
    const Behind = () => { useOverview(); return null; };
    render(<Behind />, { wrapper: CoreQueryProvider });
    await act(flush);
    open();
    type('b');
    await press();
    const check = async () => { const again = await screen.findByRole('button', { name: 'Check again' }, { timeout: 6000 }); await act(async () => { fireEvent.click(again); await flush(); }); };
    await check();
    expect(found).not.toHaveBeenCalled();
    listed = ['default/1/b.ts'];
    await check();
    await vi.waitFor(() => { expect(found).toHaveBeenCalledWith('default/1/b.ts'); }, { timeout: 5000 });
    expect(moved).not.toHaveBeenCalled();
    expect(sent()).toHaveLength(1);
  });
});
