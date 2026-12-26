// Vitest: what a tile draws for what its sources answer. The rule all of these hold: a value that is not there is said to
// be missing, it is never drawn as 0.
import { describe, expect, it } from 'vitest';
import type { Tile } from '../theme/v3/tiles';
import { choicesOf, drawOf, levelOf, linkOf, ownOf, textOf, timeOf, type Draw, type HubFigure, type Reading, type TileSources } from './tile.read';

const AT = Date.UTC(2026, 11, 24, 12);
const ok = <V,>(v: V, at = AT): Reading<V> => ({ s: 'ok', v, at });
const sources = (own: Record<string, Reading<unknown>>, more: Partial<TileSources> = {}): TileSources => ({
  own: (id) => own[id] ?? { s: 'loading' },
  page: () => ({ s: 'loading' }),
  number: () => ({ s: 'loading' }),
  list: () => ({ s: 'loading' }),
  state: () => ({ s: 'loading' }),
  computerNumber: () => ({ s: 'loading' }),
  computerList: () => ({ s: 'loading' }),
  computerState: () => ({ s: 'loading' }),
  button: () => ({ s: 'loading' }),
  open: (d) => (d === 'bots' ? '/bots' : null),
  ...more,
});
const f = (field: string, from = 'own-1') => ({ from, field });
const number = (over: object = {}): Tile => ({ id: 'tile-1', title: 'Orders', number: { reads: f('n'), as: 'default', unit: '', before: 'none', better: 'none', line: 'none', ...over } });
const meter = (over: object = {}): Tile => ({ id: 'tile-1', title: 'Stock', meter: { reads: f('n'), as: 'default', unit: '', most: 200, warn: 'none', danger: 'none', ...over } });
const chart = (over: object = {}): Tile => ({ id: 'tile-1', title: 'Week', chart: { form: 'line', series: [{ name: 'a', reads: f('a') }, { name: 'b', reads: f('b') }], labels: 'none', as: 'default', unit: '', ...over } });
const body = (d: Draw) => { if (d.s !== 'draw') throw new Error(`drew ${JSON.stringify(d)}`); return d.body; };

describe('buttons', () => {
  const tile = (...b: ['computer.start' | 'computer.open' | 'script.run', string][]): Tile => ({ id: 'tile-1', title: 'Do', actions: { buttons: b.map(([act, on]) => ({ do: act, on })) } });
  const connect = (id: string) => ({ s: 'no', why: { w: 'connect', id, says: 'the shop', shape: 'computer' } }) as const;
  it('names what the person chose and what it can do now', () => {
    const d = body(drawOf(tile(['computer.start', 'own-1'], ['computer.open', 'own-1']), sources({}, { button: (_, act) => ok({ name: 'atlas', can: act === 'computer.open' }) })));
    expect(d).toMatchObject({ b: 'buttons', buttons: [{ act: 'computer.start', own: 'own-1', is: { name: 'atlas', can: false } }, { act: 'computer.open', is: { can: true } }] });
  });
  it('says once what is missing for all of them, else beside the button that needs it', () => {
    expect(drawOf(tile(['computer.start', 'own-1'], ['computer.open', 'own-1']), sources({}, { button: connect }))).toEqual(connect('own-1'));
    const d = body(drawOf(tile(['computer.start', 'own-1'], ['script.run', 'own-2']), sources({}, { button: (id) => (id === 'own-1' ? ok({ name: 'atlas', can: true }) : connect(id)) })));
    expect(d).toMatchObject({ buttons: [{ is: { name: 'atlas' } }, { own: 'own-2', why: { w: 'connect', id: 'own-2' } }] });
  });
  it('name each entry they ask a choice for', () => {
    expect(choicesOf(tile(['computer.start', 'own-1'], ['computer.open', 'own-1']), sources({}, { button: connect }))).toEqual(['own-1']);
    expect(choicesOf(tile(['computer.start', 'own-1'], ['script.run', 'own-2']), sources({}, { button: (id) => (id === 'own-1' ? ok({ name: 'atlas', can: true }) : connect(id)) }))).toEqual(['own-2']);
  });
  it('are part of what the tile needs', () => {
    expect(ownOf(tile(['computer.start', 'own-1'], ['script.run', 'own-2']))).toEqual(['own-1', 'own-2']);
  });
});

describe('values over several computers', () => {
  const all: Tile = { id: 'tile-1', title: 'Bots', list: { rows: { hub: 'bots' }, show: 5 } };
  it('says that some did not answer, and never "nothing here" then', () => {
    expect(drawOf(all, sources({}, { list: () => ({ s: 'ok', v: [], part: true }) }))).toEqual({ s: 'no', why: { w: 'part' } });
    expect(drawOf(all, sources({}, { list: () => ({ s: 'ok', v: [] }) }))).toEqual({ s: 'empty' });
    expect(drawOf(all, sources({}, { list: () => ({ s: 'ok', v: [{ id: 'a', name: 'Ada' }], part: true }) }))).toMatchObject({ s: 'draw', also: { w: 'part' } });
  });
});

describe('a number', () => {
  it('draws it, with 0 as a value like any other', () => {
    expect(drawOf(number(), sources({ 'own-1': ok({ n: 0 }) }))).toMatchObject({ s: 'draw', at: AT, body: { b: 'number', v: 0 } });
    expect(body(drawOf(number(), sources({ 'own-1': ok({ n: '59.90' }) })))).toMatchObject({ v: 59.9 });
  });
  it.each([
    ['missing', {}, { w: 'field', field: 'n' }],
    ['null', { n: null }, { w: 'field', field: 'n' }],
    ['a word', { n: 'soon' }, { w: 'kind', field: 'n', wants: 'number' }],
    ['an empty text', { n: '' }, { w: 'kind', field: 'n', wants: 'number' }],
    ['true', { n: true }, { w: 'kind', field: 'n', wants: 'number' }],
    ['a list', { n: [1] }, { w: 'kind', field: 'n', wants: 'number' }],
  ])('%s is a trouble, never 0', (_, answer, why) => {
    expect(drawOf(number(), sources({ 'own-1': ok(answer) }))).toEqual({ s: 'no', why });
  });
  it('says the change, good or bad only where the document says which way is better', () => {
    const src = sources({ 'own-1': ok({ n: 90, was: 100 }) });
    expect(body(drawOf(number({ before: f('was'), better: 'up' }), src))).toMatchObject({ change: { by: -10, good: false } });
    expect(body(drawOf(number({ before: f('was'), better: 'down' }), src))).toMatchObject({ change: { by: -10, good: true } });
    expect(body(drawOf(number({ before: f('was') }), src))).toMatchObject({ change: { by: -10, good: null } });
  });
  it('keeps the number when the value before is missing, and says so', () => {
    const d = drawOf(number({ before: f('was') }), sources({ 'own-1': ok({ n: 90 }) }));
    expect(d).toMatchObject({ s: 'draw', also: { w: 'field', field: 'was' } });
    expect(body(d)).not.toHaveProperty('change');
  });
  it('keeps the last values with their time while a newer read fails', () => {
    expect(drawOf(number(), sources({ 'own-1': { s: 'ok', v: { n: 4 }, at: AT, late: { w: 'unreachable' } } }))).toMatchObject({ s: 'draw', at: AT, late: { w: 'unreachable' }, body: { v: 4 } });
  });
  it('flags programs that failed by itself, and only when there are any', () => {
    const at = (reads: string, v: number) => body(drawOf(number({ reads: { computer: 'own-1', reads } }), sources({}, { computerNumber: () => ok<HubFigure>({ v, form: { as: 'number', unit: '' } }) })));
    expect(at('programs.failed', 1)).toMatchObject({ v: 1, look: true });
    expect(at('programs.failed', 0)).not.toHaveProperty('look');
    expect(at('programs.running', 4)).not.toHaveProperty('look');
  });
  it('takes the Hub\'s own form unless the document names one', () => {
    const src = sources({}, { computerNumber: () => ok<HubFigure>({ v: 5e9, form: { as: 'bytes', unit: '' }, most: 1e10 }) });
    expect(body(drawOf(number({ reads: { computer: 'own-1', reads: 'disk' } }), src))).toMatchObject({ form: { as: 'bytes' } });
    expect(body(drawOf(meter({ reads: { computer: 'own-1', reads: 'disk' }, most: 'default' }), src))).toMatchObject({ most: 1e10, pct: 50 });
  });
});

describe('a meter', () => {
  it('warns from above, or from below where danger is the lower one', () => {
    expect(levelOf(80, 75, 90)).toEqual({ tone: 'warn', low: false });
    expect(levelOf(95, 75, 90)).toEqual({ tone: 'danger', low: false });
    expect(levelOf(8, 25, 10)).toEqual({ tone: 'danger', low: true });
    expect(levelOf(60, 25, 10)).toEqual({ tone: 'neutral', low: true });
    expect(levelOf(99, 'none', 'none').tone).toBe('neutral');
  });
  it('has no share of nothing, and names no length nobody set', () => {
    expect(drawOf(meter({ most: f('room') }), sources({ 'own-1': ok({ n: 1, room: 0 }) }))).toEqual({ s: 'empty' });
    expect(drawOf(meter({ most: 'default' }), sources({ 'own-1': ok({ n: 1 }) }))).toEqual({ s: 'no', why: { w: 'most' } });
    expect(body(drawOf(meter({ most: 'default', as: 'percent' }), sources({ 'own-1': ok({ n: 40 }) })))).toMatchObject({ most: 100, pct: 40 });
  });
});

describe('a chart', () => {
  it('keeps gaps as gaps, and reads times as times', () => {
    const d = body(drawOf(chart({ labels: f('t') }), sources({ 'own-1': ok({ a: [1, null, 3], b: [2, 2, 'x'], t: ['2026-12-22', '2026-12-23', '2026-12-24'] }) })));
    expect(d).toMatchObject({ series: [{ values: [1, null, 3] }, { values: [2, 2, null] }], times: [Date.UTC(2026, 11, 22), Date.UTC(2026, 11, 23), Date.UTC(2026, 11, 24)] });
  });
  it('draws the line it has when another is missing, and says which', () => {
    expect(drawOf(chart(), sources({ 'own-1': ok({ a: [1, 2] }) }))).toMatchObject({ s: 'draw', also: { w: 'field', field: 'b' } });
    expect(drawOf(chart(), sources({ 'own-1': ok({}) }))).toEqual({ s: 'no', why: { w: 'field', field: 'a' } });
    expect(drawOf(chart(), sources({ 'own-1': ok({ a: [], b: [] }) }))).toEqual({ s: 'empty' });
    expect(drawOf(chart(), sources({ 'own-1': ok({ a: ['x'], b: ['y'] }) }))).toEqual({ s: 'no', why: { w: 'kind', field: 'a', wants: 'numbers' } });
  });
});

describe('a table and a list', () => {
  const table: Tile = { id: 'tile-1', title: 'Latest', table: { rows: f('rows'), show: 2, columns: [{ head: 'Name', field: 'name', as: 'text', unit: '' }, { head: 'Total', field: 'total', as: 'money', unit: 'EUR' }, { head: 'State', field: 'state', as: 'state', unit: '' }] } };
  it('leaves a missing cell empty and says how many rows are not shown', () => {
    const d = body(drawOf(table, sources({ 'own-1': ok({ rows: [{ name: 'a', total: null, state: 'ok' }, { name: 'b', total: 'n/a' }, { name: 'c' }] }) })));
    expect(d).toMatchObject({ more: 1, rows: [[{ text: 'a' }, { as: 'none' }, { as: 'state', tone: 'fine' }], [{ text: 'b' }, { as: 'text', text: 'n/a' }, { as: 'none' }]] });
  });
  it('is empty, not broken, without rows', () => {
    expect(drawOf(table, sources({ 'own-1': ok({ rows: [] }) }))).toEqual({ s: 'empty' });
    expect(drawOf(table, sources({ 'own-1': ok({ rows: 'none' }) }))).toMatchObject({ s: 'no', why: { w: 'kind', wants: 'rows' } });
    expect(drawOf(table, sources({ 'own-1': ok({ rows: [{ other: 1 }] }) }))).toMatchObject({ s: 'no', why: { w: 'field', field: 'name' } });
  });
  it('reads a column of midnights as days, and keeps the clock where one value has a time', () => {
    const plan: Tile = { id: 'tile-1', title: 'Returns', table: { rows: f('rows'), show: 9, columns: [{ head: 'Due', field: 'due', as: 'time', unit: '' }] } };
    const cells = (...due: unknown[]) => { const d = body(drawOf(plan, sources({ 'own-1': ok({ rows: due.map((x) => ({ due: x })) }) }))); return d.b === 'table' ? d.rows.map((r) => r[0]) : []; };
    expect(cells('2026-12-10T00:00:00Z', '2026-12-29T00:00:00.000+02:00', '2026-12-30 00:00', '2026-12-31', null)).toMatchObject([{ day: '2026-12-10' }, { day: '2026-12-29' }, { day: '2026-12-30' }, { day: '2026-12-31' }, { as: 'none' }]);
    expect(cells('2026-12-10T00:00:00Z', 'not yet')).toMatchObject([{ day: '2026-12-10' }, { as: 'text', text: 'not yet' }]);
    const clock = cells('2026-12-10T00:00:00Z', '2026-12-11T09:30:00Z');
    expect(clock).toEqual([{ as: 'time', at: Date.UTC(2026, 11, 10) }, { as: 'time', at: Date.UTC(2026, 11, 11, 9, 30) }]);
  });
  it('makes a link of an https address only', () => {
    const list: Tile = { id: 'tile-1', title: 'Issues', list: { rows: { from: 'own-1', field: 'rows', name: 'name', small: 'none', state: 'none', link: 'url' }, show: 9 } };
    const d = body(drawOf(list, sources({ 'own-1': ok({ rows: [{ name: 'a', url: 'https://example.com/a' }, { name: 'b', url: 'javascript:void 0' }, { name: 'c', url: 'http://example.com' }] }) })));
    if (d.b !== 'list') throw new Error(d.b);
    expect(d.rows.map((r) => r.web?.host)).toEqual(['example.com', undefined, undefined]);
    expect(body(drawOf(list, sources({ 'own-1': ok({ rows: ['one', 'two'] }) })))).toMatchObject({ rows: [{ name: 'one' }, { name: 'two' }] });
  });
});

describe('computers, one row for each', () => {
  const tile = (...own: string[]): Tile => ({ id: 'tile-1', title: 'Sites', computers: { rows: own.map((computer, i) => ({ name: `Site ${i + 1}`, computer })), reads: ['state', 'programs.failed', 'disk'] } });
  const no = (why: object) => ({ s: 'no', why }) as Reading<never>;
  const connect = no({ w: 'connect', id: 'own-9', says: 'the wiki', shape: 'computer' });
  const by = (id: string, r: () => Reading<HubFigure>): Reading<HubFigure> => (id === 'own-9' ? connect : id === 'own-8' ? no({ w: 'asleep', computer: 'cedar' }) : r());
  const src = sources({}, {
    computerState: (id) => (id === 'own-9' ? connect : id === 'own-8' ? ok({ state: 'down', word: 'Stopped' }) : ok({ state: 'fine', word: 'Running' })),
    computerNumber: (id, what) => by(id, () => (what === 'disk' ? (id === 'own-2' ? no({ w: 'unreachable' }) : ok({ v: 60, form: { as: 'bytes', unit: '' }, most: 80 })) : ok({ v: id === 'own-2' ? 2 : 0, form: { as: 'number', unit: '' } }))),
    button: (id) => (id === 'own-9' ? connect : ok({ name: id, to: `/computers?sel=${id}`, can: true })),
  });
  it('have their values as shares and counts, and a count of what failed is marked', () => {
    expect(body(drawOf(tile('own-1', 'own-2'), src))).toEqual({
      b: 'computers', reads: ['state', 'programs.failed', 'disk'], rows: [
        { id: 'r1', own: 'own-1', name: 'Site 1', to: '/computers?sel=own-1', at: AT, cells: [{ as: 'state', word: 'Running', tone: 'fine' }, { as: 'figure', v: 0, form: { as: 'number', unit: '' } }, { as: 'figure', v: 75, form: { as: 'percent', unit: '' } }] },
        // One value did not come: its cell says so, the others stand.
        { id: 'r2', own: 'own-2', name: 'Site 2', to: '/computers?sel=own-2', at: AT, cells: [{ as: 'state', word: 'Running', tone: 'fine' }, { as: 'figure', v: 2, form: { as: 'number', unit: '' }, look: true }, { as: 'trouble', why: { w: 'unreachable' } }] },
      ],
    });
  });
  it('say once for the whole row that a computer is off or not chosen, and ask for each choice', () => {
    const t = tile('own-1', 'own-8', 'own-9', 'own-9');
    const b = body(drawOf(t, src));
    if (b.b !== 'computers') throw new Error(b.b);
    expect(b.rows.map((r) => ('why' in r ? r.why.w : 'values'))).toEqual(['values', 'asleep', 'connect', 'connect']);
    expect(new Set(choicesOf(t, src))).toEqual(new Set(['own-9']));
    expect(ownOf(t)).toEqual(['own-1', 'own-8', 'own-9']);
  });
  it('wait row by row, and all together only while none has answered', () => {
    const slow = { ...src, computerNumber: ((id, what) => (id === 'own-2' ? { s: 'loading' } : src.computerNumber(id, what))) as TileSources['computerNumber'] };
    const b = body(drawOf(tile('own-1', 'own-2'), slow));
    expect(b.b === 'computers' && b.rows.map((r) => 'wait' in r)).toEqual([false, true]);
    expect(drawOf(tile('own-2'), slow)).toEqual({ s: 'loading' });
  });
  it('keep older values with their time and the reason', () => {
    const late = { ...src, computerNumber: (() => ({ s: 'ok', v: { v: 5, form: { as: 'percent', unit: '' } }, at: AT, late: { w: 'unreachable' } })) as TileSources['computerNumber'] };
    const b = body(drawOf(tile('own-1'), late));
    expect(b.b === 'computers' && b.rows[0]).toMatchObject({ at: AT, late: { w: 'unreachable' } });
  });
});

describe('the rest', () => {
  it('reads a state word, and shows an unknown one without a colour', () => {
    const state: Tile = { id: 'tile-1', title: 'Shop', state: { reads: f('s'), says: 'none' } };
    expect(body(drawOf(state, sources({ 'own-1': ok({ s: true }) })))).toEqual({ b: 'state', tone: 'fine' });
    expect(body(drawOf(state, sources({ 'own-1': ok({ s: 'ripening' }) })))).toEqual({ b: 'state', tone: null, word: 'ripening' });
    expect(drawOf(state, sources({ 'own-1': ok({ s: {} }) }))).toMatchObject({ s: 'no', why: { w: 'kind', wants: 'word' } });
  });
  it('leaves out a link to a place this Hub does not have', () => {
    const links: Tile = { id: 'tile-1', title: 'Links', links: { links: [{ name: 'Bots', to: { open: 'bots' } }, { name: 'Gone', to: { open: 'nowhere' } }, { name: 'Docs', to: { web: 'hoody.com/docs' } }] } };
    expect(body(drawOf(links, sources({})))).toEqual({ b: 'links', links: [{ id: 'l1', name: 'Bots', to: '/bots' }, { id: 'l3', name: 'Docs', web: { url: 'https://hoody.com/docs', host: 'hoody.com' } }] });
  });
  it('names every own data entry of a tile once', () => {
    expect(ownOf(chart({ labels: f('t', 'own-2') }))).toEqual(['own-1', 'own-2']);
    expect(ownOf({ id: 'tile-1', title: 'Page', frame: { shows: 'own-3' } })).toEqual(['own-3']);
  });
});

describe('words of an answer', () => {
  it('are one line of plain text, cut to their place', () => {
    expect(textOf('a\n\u202eb\u0000  c')).toBe('a b c');
    expect(textOf('x'.repeat(300))).toHaveLength(200);
    expect(textOf('  ')).toBeNull();
    expect(textOf({})).toBeNull();
    expect(textOf(0)).toBe('0');
  });
  it('are a time only when they are one', () => {
    expect(timeOf('2026-12-24T12:00:00Z')).toBe(AT);
    expect(timeOf(AT)).toBe(AT);
    expect(timeOf(2026)).toBeNull();
    expect(timeOf('12')).toBeNull();
  });
  it('are an address only when a person may follow it', () => {
    expect(linkOf('https://example.com/a?b=1')).toEqual({ url: 'https://example.com/a?b=1', host: 'example.com' });
    expect(linkOf('https://ada:pw@example.com')).toBeNull();
    expect(linkOf('data:text/html,x')).toBeNull();
  });
});
