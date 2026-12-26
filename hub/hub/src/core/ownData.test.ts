// A dashboard's own data without a page: which stored choices are read back, what is asked and how often, why a read
// failed, and which scripts can be chosen. pages/dashboards/page.test.tsx holds the reads and the presses themselves.
import { describe, expect, it } from 'vitest';
import type { OwnEntry } from '../kit/theme/v3/tiles';
import { placedTiles } from './dashboards';
import { mapReading, needsOf, readingOf, usageOfStats } from './dashboardSources';
import { scriptAddress, scriptsOf } from './ownChoices';
import { answerOf, askedOf, connectionOf, connectionsOf, ownComputer, troubleOf, type OwnConnection } from './ownData';

const A = 'a'.repeat(24);
const values = (path: string, folder = 1): OwnConnection => ({ shape: 'values', computer: A, folder, path });
const entry = (id: string, shape: OwnEntry['shape'], every: OwnEntry['every'] = 'default'): OwnEntry => ({ id, says: 'orders', shape, every });

describe('a stored choice', () => {
  it('is read back when it is exactly one', () => {
    const all: OwnConnection[] = [
      values('/shop/orders'),
      { shape: 'script', computer: A, folder: 3, path: '/restock' },
      { shape: 'computer', computer: A },
      { shape: 'page', computer: A, at: { http: 3000 }, path: '/' },
      { shape: 'page', computer: A, at: { exec: 1 }, path: '/floor' },
      { shape: 'program', computer: A, program: '12' },
    ];
    for (const c of all) expect(connectionOf(structuredClone(c))).toEqual(c);
  });
  it('is nothing when it names an address, a query, the kit’s own API or no computer', () => {
    for (const path of ['https://example.com/x', '//example.com', '/a?b=1', '/api/v1/exec/scripts', '/a/../b', 'orders', '/a b', `/${'x'.repeat(600)}`]) expect(connectionOf({ ...values('/'), path }), path).toBeNull();
    for (const raw of [null, [], 'x', { shape: 'values' }, { ...values('/a'), computer: 'atlas' }, { ...values('/a'), folder: 0 }, { ...values('/a'), folder: '1' }, { shape: 'page', computer: A, at: { http: 70000 }, path: '/' }, { shape: 'other', computer: A }]) expect(connectionOf(raw)).toBeNull();
  });
  it('carries nothing that was stored beside it', () => {
    expect(connectionOf({ ...values('/a'), key: 'x', url: 'y' })).toEqual(values('/a'));
  });
  it('one that does not read is left out, the others stay', () => {
    expect(connectionsOf({ 'own-1': values('/a'), 'own-2': { shape: 'values' }, other: values('/b') })).toEqual({ 'own-1': values('/a') });
    expect(connectionsOf(null)).toEqual({});
  });
});

describe('what is asked', () => {
  it('one script behind two entries is read once, at the shorter time, and never more often than every 30 seconds', () => {
    const asked = askedOf([entry('own-1', 'values', 300), entry('own-2', 'values', 30), entry('own-3', 'values')], { 'own-1': values('/a'), 'own-2': values('/a'), 'own-3': values('/b') });
    expect(asked.map((a) => [a.c.path, a.every, a.ids])).toEqual([['/a', 30, ['own-1', 'own-2']], ['/b', 60, ['own-3']]]);
    expect(askedOf([{ ...entry('own-1', 'values'), every: 1 } as unknown as OwnEntry], { 'own-1': values('/a') })[0]!.every).toBe(30);
  });
  it('a script that does something is never read, nor an entry whose choice was made for another shape', () => {
    const script: OwnConnection = { shape: 'script', computer: A, folder: 1, path: '/restock' };
    expect(askedOf([entry('own-1', 'script')], { 'own-1': script })).toEqual([]);
    expect(askedOf([entry('own-1', 'values')], { 'own-1': script })).toEqual([]);
    expect(askedOf([entry('own-1', 'script')], { 'own-1': values('/restock') })).toEqual([]);
    expect(askedOf([entry('own-1', 'values')], {})).toEqual([]);
  });
  it('only the Hub’s reads that a tile names', () => {
    const needs = needsOf([{ id: 'tile-1', title: 'a', number: { reads: { hub: 'mail.unread' }, as: 'default', unit: '', before: 'none', better: 'none', line: 'none' } }]);
    expect(needs).toMatchObject({ mail: true, computers: false, bots: false, unread: false, balance: false });
    expect([needs.stats.size, needs.programs.size]).toEqual([0, 0]);
  });
  it('every computer a row names, for the values the rows show and no others', () => {
    const rows = [{ name: 'Shop', computer: 'own-1' }, { name: 'Blog', computer: 'own-2' }];
    const of = (reads: ('state' | 'disk' | 'programs.failed')[]) => { const n = needsOf([{ id: 'tile-1', title: 'a', computers: { rows, reads } }]); return [[...n.stats], [...n.programs]]; };
    expect(of(['state'])).toEqual([[], []]);
    expect(of(['state', 'disk'])).toEqual([['own-1', 'own-2'], []]);
    expect(of(['programs.failed'])).toEqual([[], ['own-1', 'own-2']]);
  });
});

describe('why there is no answer', () => {
  const why = (f: () => unknown): unknown => { try { f(); } catch (e) { return troubleOf(e, false); } return 'answered'; };
  it('is said by what the script answered', () => {
    expect(answerOf(200, '{"today":0}')).toEqual({ today: 0 });
    expect(why(() => answerOf(500, '{}'))).toEqual({ w: 'refused', status: 500 });
    expect(why(() => answerOf(404, ''))).toEqual({ w: 'gone' });
    expect(why(() => answerOf(403, ''))).toEqual({ w: 'noAccess' });
    expect(why(() => answerOf(200, '<p>hello</p>'))).toEqual({ w: 'notJson' });
    expect(why(() => answerOf(200, ''))).toEqual({ w: 'notJson' });
  });
  it('is said by how the read ended, and a page that moved on says nothing', () => {
    expect(troubleOf({ kind: 'too_large' }, false)).toEqual({ w: 'tooLarge' });
    expect(troubleOf(new Error('x'), true)).toEqual({ w: 'slow' });
    expect(troubleOf(new Error('x'), false)).toEqual({ w: 'unreachable' });
    expect(troubleOf({ stale: true }, false)).toBeNull();
  });
  it('a computer that is off, gone, in another realm or not read yet is each its own reason', () => {
    const o = { whole: true, more: false, failed: false, everyRealm: true };
    const row = { id: A, name: 'atlas', status: 'stopped' };
    expect(ownComputer(A, [row], o)).toMatchObject({ why: { w: 'asleep', computer: 'atlas' } });
    for (const [status, state] of [['starting', 'starting'], ['restarting', 'starting'], ['paused', 'paused'], ['failed', 'failed'], ['host_reinstalled', 'reinstalled'], ['odd', 'unknown']]) {
      expect(ownComputer(A, [{ ...row, status }], o), status).toMatchObject({ why: { w: 'notOn', computer: 'atlas', state } });
    }
    expect(ownComputer(A, [{ ...row, status: 'deleting' }], o)).toEqual({ why: { w: 'gone' } });
    expect(ownComputer(A, [], o)).toEqual({ why: { w: 'gone' } });
    expect(ownComputer(A, [], { ...o, everyRealm: false })).toEqual({ why: { w: 'realm' } });
    expect(ownComputer(A, [], { ...o, whole: false })).toEqual({ why: { w: 'unreachable' } });
    expect(ownComputer(A, null, o)).toEqual({ why: 'loading' });
    expect(ownComputer(A, null, { ...o, failed: true })).toEqual({ why: { w: 'unreachable' } });
  });
  it('a failed refresh keeps the last value with its time; without one there is no value', () => {
    const q = { data: 4, error: new Error('x'), isError: true, dataUpdatedAt: 7 };
    expect(readingOf(q)).toEqual({ s: 'ok', v: 4, at: 7, late: { w: 'unreachable' } });
    expect(readingOf({ ...q, data: undefined })).toEqual({ s: 'no', why: { w: 'unreachable' } });
    expect(readingOf({ ...q, data: undefined, isError: false })).toEqual({ s: 'loading' });
    expect(mapReading(readingOf({ ...q, isError: false }), () => null)).toEqual({ s: 'no', why: { w: 'unreachable' } });
  });
  it('a use that was not measured is missing, not 0', () => {
    expect(usageOfStats({ data: { cpu: {}, memory: { usage: 5 }, disk: { root: { usage: 1, total: 4 } } } })).toEqual({ cpu: null, memory: null, disk: { used: 1, most: 4 } });
    expect(usageOfStats(null)).toEqual({ cpu: null, memory: null, disk: null });
  });
});

describe('the scripts to choose from', () => {
  it('a file’s address, and none for what cannot be called as it stands', () => {
    expect(scriptAddress('default/1/shop/orders.ts')).toEqual({ folder: 1, path: '/shop/orders' });
    expect(scriptAddress('default/2/shop/index.js')).toEqual({ folder: 2, path: '/shop' });
    expect(scriptAddress('default/1/index.ts')).toEqual({ folder: 1, path: '/' });
    for (const f of ['default/1/orders/[id].ts', 'default/1/_shared/x.ts', 'default/1/x.d.ts', 'default/1/x.test.ts', 'default/1/readme.md', 'x.ts', 3]) expect(scriptAddress(f), String(f)).toBeNull();
  });
  it('are read from either form of the list, by name, without the ones switched off', () => {
    const list = scriptsOf({ scripts: [{ path: 'default/1/b.ts', magicComments: { label: 'Orders' } }, { path: 'default/1/a.ts' }, { path: 'default/1/off.ts', magicComments: { enabled: false } }, { path: 'default/1/dir', isDirectory: true }] }, 'values', A);
    expect(list?.map((c) => [c.name, c.small, c.connection])).toEqual([['a', undefined, values('/a')], ['Orders', 'b', values('/b')]]);
    expect(scriptsOf({ entries: [{ path: 'shop/orders.ts', type: 'file' }, { path: 'shop', type: 'directory' }] }, 'script', A)?.map((c) => c.connection)).toEqual([{ shape: 'script', computer: A, folder: 1, path: '/shop/orders' }]);
  });
  it('an answer that is no list is not an empty list', () => {
    expect(scriptsOf({ ok: true }, 'values', A)).toBeNull();
    expect(scriptsOf({ scripts: [] }, 'values', A)).toEqual([]);
  });
});

it('a dashboard beside Home draws the placed tiles in order and leaves out the Hub’s own cards and tiles placed nowhere', () => {
  const tile = (id: string) => ({ id, title: id, note: { text: 'x' } });
  const home = { views: { main: { dashboard: { columns: 3, slots: { cards: [{ block: 'home.tile-2', size: 'm' }, { block: 'home.computers', size: 's' }, { block: 'home.tile-1', size: 'odd' }] } } } } };
  const out = placedTiles(home, [tile('tile-1'), tile('tile-2'), tile('tile-3')]);
  expect(out.tiles.map((x) => [x.tile.id, x.size])).toEqual([['tile-2', 'm'], ['tile-1', 's']]);
  expect(out.columns).toBe(3);
  expect(placedTiles(null, [])).toEqual({ tiles: [] });
});
