// What a program sees in a finished design (noticed.ts): for each kind one design that is told of it and one that is not,
// and none for our own documents. draft.ts, which hands these warnings on, is tested in program.test.ts.
import { describe, expect, it } from 'vitest';
import { buildFull, buildSimple } from './documents';
import type { Place } from './draft';
import { dashboardExamples } from './examples';
import { noticed, NOTICED_MAX } from './noticed';
import { applyChanges } from './patch';
import { readProposal } from './read';
import { completeDocument } from './short';
import { copyJson, type Json } from './walk';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Card = readonly [tile: O, size: string];
const own = (field: string, from = 'own-1'): Json => ({ from, field });
const number = (field: string, more: O = {}): O => ({ number: { reads: own(field), ...more } });
const chart = (field: string, labels = 'days'): O => ({ chart: { form: 'bars', series: [{ reads: own(field) }], labels: own(labels) } });
const table = (field: string, columns: O[]): O => ({ table: { rows: own(field), columns: columns.map((c) => ({ head: c.field, ...c })) } });

const EXAMPLE: O = {
  visits: 9, visits_before: 7, week: [5, 8, 6, 7, 9, 4, 9], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], sales: 80.5, open: 3, walk_count: 2, all_walks: 2, state: 'fine', word: 'Open', said: 'All doors are shut',
  walks: [{ dog: 'Rex', at: '2027-01-12', km: 4 }, { dog: 'Bella', at: '2027-01-13', km: 6 }], nearest: 4,
};
/** A design with tiles in their order; `own-1` is a script whose example has the fields above. */
function design(cards: readonly Card[], more: O = {}, example: O = {}): Json {
  const tiles = cards.map(([t, size], i) => ({ tile: { id: `tile-${i + 1}`, title: `Title ${i + 1}`, ...t }, size }));
  const text = JSON.stringify(tiles);
  const all = [{ id: 'own-1', says: 'dog walks', shape: 'values', example: { ...EXAMPLE, ...example } }, { id: 'own-2', says: 'home computer', shape: 'computer', example: { state: 'fine', disk: 40 } }];
  const { layout, ...rest } = more;
  const doc = completeDocument({
    name: 'Walks', reason: 'r', tiles: tiles.map((t) => t.tile), own: all.filter((o) => text.includes(o.id)),
    layout: { ...layout, pages: { home: { views: { main: { dashboard: { slots: { cards: tiles.map((t) => ({ block: t.tile.id, size: t.size })) } } } } } } }, ...rest,
  });
  // A design the reader refuses would prove nothing.
  const r = readProposal(JSON.stringify(doc));
  expect(r.ok ? 'ok' : `${r.code} ${r.path}`).toBe('ok');
  return doc;
}
const paths = (doc: Json, place: Place = 'beside'): string[] => noticed(doc, place).map((w) => w.path);
/** The first change a warning names, laid on the design. */
const mended = (doc: Json, place: Place = 'beside'): Json => {
  const needs = noticed(doc, place)[0]!.needs!;
  const end = [...needs].findIndex((_, i) => { try { JSON.parse(needs.slice(needs.indexOf('{'), i + 1)); return needs[i] === '}'; } catch { return false; } });
  const r = applyChanges(doc, [JSON.parse(needs.slice(needs.indexOf('{'), end + 1)) as Json]);
  if (!r.ok) throw new Error(JSON.stringify(r.faults));
  return r.document;
};
const LEAD: readonly Card[] = [[chart('week'), 'l'], [number('visits'), 's'], [number('sales'), 's']];

describe('our own documents', () => {
  it.each(dashboardExamples().map((e) => [e.id, e] as const))('the example %s shows nothing it is then warned of', (_id, e) => {
    expect(noticed(e.doc, e.place)).toEqual([]);
  });
  it('nor do the ready-made ones, at any place', () => {
    for (const doc of [buildFull(), buildSimple()]) for (const place of ['home', 'beside', 'screen'] as const) expect(noticed(doc, place)).toEqual([]);
  });
  it('nor does a lead block with a list below', () => {
    expect(noticed(design([...LEAD, [table('walks', [{ field: 'dog' }, { field: 'at', as: 'time' }]), 'full']]), 'beside')).toEqual([]);
  });
});

describe('the menu', () => {
  const nav = (...ids: string[]): O => ({ nav: { groups: [{ entries: ids.map((id) => ({ id })) }] } });
  const LINKS: readonly Card[] = [[{ links: { links: [{ name: 'Mail', to: { open: 'mail' } }] } }, 'full']];
  it('without the page the person is on is told, and the change it names lists it', () => {
    const doc = completeDocument({ name: 'Short', reason: 'r', ...nav('mail', 'files') });
    expect(noticed(doc, 'home')).toMatchObject([{ path: 'nav.groups', needs: expect.stringContaining('"home" first') }]);
    expect(noticed(mended(doc, 'home'), 'home')).toEqual([]);
  });
  it('with it, or not drawn at all, or beside Home, is not', () => {
    expect(noticed(completeDocument({ name: 'Short', reason: 'r', ...nav('home', 'mail') }), 'home')).toEqual([]);
    expect(noticed(completeDocument({ name: 'Short', reason: 'r', ...nav('mail'), layout: { shell: 'no-menu' } }), 'home')).toEqual([]);
    expect(noticed(completeDocument({ name: 'Short', reason: 'r', ...nav('mail') }), 'beside')).toEqual([]);
  });
  it('left whole beside a page of links alone is told; a short one, a frame of its own, or a page with more on it is not', () => {
    expect(paths(design(LINKS), 'home')).toEqual(['nav']);
    expect(paths(design(LINKS, nav('home', 'mail')), 'home')).toEqual([]);
    expect(paths(design(LINKS, { layout: { shell: 'icons' } }), 'home')).toEqual([]);
    expect(paths(design([...LINKS, [{ list: { rows: { hub: 'computers' } } }, 'full']]), 'home')).toEqual([]);
    expect(paths(design(LINKS), 'beside')).toEqual([]);
  });
});

describe('colours', () => {
  const look = (light: O, dark: O = light): Json => completeDocument({ name: 'Look', reason: 'r', look: { colours: { light, dark } } });
  const ROSE = { ground: '#fdeef1', card: '#fff7f8', fill: '#f8dbe1', line: '#efc5ce', ink: '#40232a', muted: '#6e4a53', link: '#a02c4a' };
  it('all changed but the main button is told, once for both halves', () => {
    expect(noticed(look(ROSE), 'beside')).toMatchObject([{ path: 'look.colours.light.accent', says: expect.stringContaining('(light and dark)') }]);
    expect(noticed(look({ ...ROSE, accent: '#a02c4a', onAccent: '#ffffff' }), 'beside')).toEqual([]);
  });
  it('only the button changed is told, and a page that has the colour itself is not', () => {
    const button = { accent: '#1a7f37', onAccent: '#ffffff' };
    expect(noticed(look(button), 'beside')).toMatchObject([{ path: 'look.colours.light', needs: expect.stringContaining('leave it only when they asked for buttons') }]);
    expect(paths(look({ ...button, ground: '#f6f9f6', line: '#cfe3d4' }))).toEqual(['look.colours.light']);
    expect(paths(look({ ...button, ground: '#dff3e4' }))).toEqual([]);
    expect(paths(look({ ...button, fill: '#d5ecdb' }))).toEqual([]);
    // In Home's place a coloured menu is a colour one sees at once.
    expect(paths(look({ ...button, sidebar: '#cfe8d6' }), 'home')).toEqual([]);
  });
  it('the usual look, and the usual dark colours by day too, are not', () => {
    const usual = (completeDocument({ name: 'Look', reason: 'r', look: { type: { scale: 1.1 } } }) as O).look.colours;
    expect(noticed(look(usual.light, usual.dark), 'beside')).toEqual([]);
    expect(noticed(look(usual.dark, usual.dark), 'beside')).toEqual([]);
  });
});

describe('a curve', () => {
  const lined = (line: string, reads = 'visits', more: O = {}): O => number(reads, { line: own(line), ...more });
  it('over the rows of a table is no course over time, and is told once', () => {
    const doc = design([[lined('walks.*.km', 'nearest'), 'm'], [table('walks', [{ field: 'dog' }, { field: 'km' }]), 'm']]);
    expect(noticed(doc, 'beside')).toMatchObject([{ path: 'tiles.tile-1', says: expect.stringContaining('over the rows of tile-2') }]);
    expect(noticed(mended(doc), 'beside')).toEqual([]);
  });
  it('that only leads away from the number is told; one that ends at it, at the value before it, or goes up and down is not', () => {
    const at = (week: number[], more: O = {}) => paths(design([[lined('week', 'visits', more), 'm']], {}, { week }));
    expect(at([9, 12, 20])).toEqual(['tiles.tile-1']);
    expect(at([9, 5, 4, 2])).toEqual(['tiles.tile-1']);
    expect(at([4, 7, 5, 9])).toEqual([]);
    expect(at([9, 12, 8, 15])).toEqual([]);
    expect(at([9, 8, 7], { before: own('visits_before') })).toEqual([]);
    expect(at([9, 5, 7, 9])).toEqual([]);
    expect(at([9, 5, 3, 7], { before: own('visits_before') })).toEqual([]);
    expect(at([3, 5, 3, 4])).toEqual([]);
  });
  it('drawn large is told of the chart that has days and values; a small one, and the chart, are not', () => {
    expect(noticed(design([[lined('week'), 'l'], [number('sales'), 's'], [number('open'), 's']]), 'beside')).toMatchObject([{ path: 'tiles.tile-1', needs: expect.stringContaining('"labels"') }]);
    expect(paths(design([[lined('week'), 'm']]))).toEqual([]);
    expect(paths(design(LEAD))).toEqual([]);
  });
});

describe('the same twice', () => {
  const WALKS = table('walks', [{ field: 'dog' }, { field: 'km' }]);
  it('a curve and a chart of one list: the curve goes, and nothing else is said of it', () => {
    const doc = design([[number('visits', { line: own('week') }), 'l'], [chart('week'), 'full']]);
    expect(noticed(doc, 'beside')).toMatchObject([{ path: 'tiles.tile-1', says: expect.stringContaining('same figures as tile-2') }]);
    expect(noticed(mended(doc), 'beside')).toEqual([]);
  });
  it('a value in two tiles, a chart of what a table lists, and rows that another list has whole', () => {
    expect(paths(design([[number('visits'), 'm'], [{ meter: { reads: own('visits'), most: 20 } }, 'm']]))).toEqual(['tiles.tile-2']);
    expect(paths(design([[WALKS, 'm'], [chart('walks.*.km', 'walks.*.dog'), 'm']]))).toEqual(['tiles.tile-2']);
    expect(paths(design([[WALKS, 'm'], [{ list: { rows: { from: 'own-1', field: 'walks', name: 'dog' } } }, 'm']]))).toEqual(['tiles.tile-2']);
    expect(paths(design([[{ list: { rows: { hub: 'bots' } } }, 'm'], [{ list: { rows: { hub: 'bots' } } }, 'm']]))).toEqual(['tiles.tile-2']);
  });
  it('a count beside the list it counts, of own data and of the Hub', () => {
    const doc = design([[number('walk_count'), 'm'], [WALKS, 'm']]);
    expect(noticed(doc, 'beside')).toMatchObject([{ path: 'tiles.tile-1', says: expect.stringContaining('counts the rows that tile-2 shows') }]);
    expect(noticed(mended(doc), 'beside')).toEqual([]);
    expect(paths(design([[{ list: { rows: { hub: 'computers' } } }, 'm'], [{ number: { reads: { hub: 'computers.all' } } }, 'm']]))).toEqual(['tiles.tile-2']);
  });
  it('two titles that are the same', () => {
    expect(noticed(design([[{ title: 'Walks', ...number('visits') }, 'm'], [{ title: 'walks', ...WALKS }, 'm']]), 'beside')).toMatchObject([{ path: 'tiles.tile-2', says: expect.stringContaining('same title as tile-1') }]);
  });
  it('is not today\'s value beside the week, other columns of the same rows, another number, or one computer\'s two values', () => {
    expect(paths(design(LEAD))).toEqual([]);
    expect(paths(design([[WALKS, 'm'], [table('walks', [{ field: 'dog' }, { field: 'at', as: 'time' }]), 'm']]))).toEqual([]);
    // By its name it counts nothing, so nobody can tell.
    expect(paths(design([[number('all_walks'), 'm'], [WALKS, 'm']]))).toEqual([]);
    expect(paths(design([[number('walk_number'), 'm'], [WALKS, 'm']], {}, { walk_number: 2 }))).toEqual([]);
    expect(paths(design([[{ number: { reads: { hub: 'bots.waiting' } } }, 'm'], [{ list: { rows: { hub: 'bots' } } }, 'm']]))).toEqual([]);
    expect(paths(design([[{ state: { reads: { computer: 'own-2', reads: 'state' } } }, 'm'], [{ meter: { reads: { computer: 'own-2', reads: 'disk' } } }, 'm']]))).toEqual([]);
  });
});

describe('boxes and titles', () => {
  it('one figure beside a large tile is told, on either side, and the strip it names is not', () => {
    for (const cards of [[LEAD[0]!, LEAD[1]!], [LEAD[1]!, LEAD[0]!]]) {
      const doc = design(cards);
      expect(noticed(doc, 'beside')).toMatchObject([{ says: expect.stringContaining('mostly empty'), needs: expect.stringContaining('"size":"full"') }]);
      expect(noticed(mended(doc), 'beside')).toEqual([]);
    }
  });
  it('two such places are one warning that names both', () => {
    const doc = design([LEAD[0]!, LEAD[1]!, [table('walks', [{ field: 'dog' }]), 'l'], [number('sales'), 's']]);
    expect(noticed(doc, 'beside')).toMatchObject([{ path: 'tiles.tile-2', says: expect.stringContaining('The same at tiles.tile-4') }]);
  });
  it('two figures beside it, figures among themselves, and a design in Home\'s place are not', () => {
    expect(paths(design(LEAD))).toEqual([]);
    expect(paths(design([[number('visits'), 's'], [number('sales'), 's'], [number('open'), 'm'], LEAD[0]!, [{ note: { text: 'Bring water' } }, 's']]))).toEqual([]);
    expect(paths(design([LEAD[0]!, LEAD[1]!]), 'home')).toEqual([]);
    // In two columns the large tile takes the row, and the figure has the next one.
    const two = copyJson(design([LEAD[0]!, LEAD[1]!])) as O;
    two.layout.pages.home.views.main.dashboard.columns = 2;
    expect(noticed(two, 'beside')).toEqual([]);
  });
  const titled = (title: string, size: string, more: O = {}, example: O | 'none' = {}): Json => {
    const doc = copyJson(design([[{ title, ...number('visits') }, size], [number('sales'), 's'], [number('open'), 's'], [{ meter: { reads: { computer: 'own-2', reads: 'disk' } } }, 's']], more)) as O;
    if (example === 'none') doc.own[0].example = 'none';
    return doc;
  };
  it('a title that is cut off beside the mark is told with the length that fits, sooner with larger letters', () => {
    expect(noticed(titled('Walks with all of the dogs', 's'), 'beside')).toMatchObject([{ path: 'tiles.tile-1', needs: 'a title of at most 16 characters, or size m' }]);
    expect(noticed(titled('Walks this month', 's', { look: { type: { scale: 1.25 } } }), 'beside')).toMatchObject([{ needs: 'a title of at most 12 characters, or size m' }]);
    expect(paths(titled('今週の犬の散歩の回数と距離', 's'))).toEqual(['tiles.tile-1']);
  });
  it('one that fits is not, nor on a wider tile, without the mark, or on Home, whose tiles are wider', () => {
    for (const title of ['Walks this month', 'まだ届けていない']) expect(paths(titled(title, 's'))).toEqual([]);
    expect(paths(titled('Walks with all of the dogs', 'm'))).toEqual([]);
    expect(paths(titled('Walks with the dogs', 's', {}, 'none'))).toEqual([]);
    expect(paths(titled('Walks with the dogs', 's'), 'home')).toEqual([]);
  });
});

describe('words', () => {
  const speaking = (title: string, own1: string): Json => { const d = copyJson(design([[{ title, ...number('visits') }, 'm']])) as O; d.own[0].says = own1; return d; };
  it('a sentence in other letters than every title is told; a name, or a language of the same letters, is not', () => {
    expect(noticed(speaking('Прогулки', 'walks with the dogs'), 'beside')).toMatchObject([{ path: 'own.own-1.says', needs: expect.stringContaining('language of the titles') }]);
    expect(paths(speaking('Прогулки', 'прогулки с собаками'))).toEqual([]);
    expect(paths(speaking('Прогулки', 'Home Assistant'))).toEqual([]);
    expect(paths(speaking('Spaziergänge', 'walks with the dogs'))).toEqual([]);
  });
  it('a date as text is told, and the change it names is not', () => {
    const doc = design([[table('walks', [{ field: 'dog' }, { field: 'at' }]), 'm']]);
    expect(noticed(doc, 'beside')).toMatchObject([{ path: 'tiles.tile-1.table.columns.1', says: expect.stringContaining('2027-01-12') }]);
    expect(noticed(mended(doc), 'beside')).toEqual([]);
    expect(paths(design([[table('walks', [{ field: 'dog' }, { field: 'km' }]), 'm']]))).toEqual([]);
  });
  it('one of the Hub\'s words for a state alone in a box is told; with a sentence, a word of its own, or of a computer, it is not', () => {
    const state = (reads: Json, more: O = {}) => paths(design([[{ state: { reads, ...more } }, 'm']]));
    expect(state(own('state'))).toEqual(['tiles.tile-1']);
    expect(state(own('state'), { says: own('said') })).toEqual([]);
    expect(state(own('word'))).toEqual([]);
    expect(state({ computer: 'own-2', reads: 'state' })).toEqual([]);
  });
  it('an example that counts more than its list has is told, unless the list shows only its first rows', () => {
    const count = (n: number, show = 10) => noticed(design([[number('walk_count'), 'm'], [{ table: { ...table('walks', [{ field: 'dog' }]).table, show } }, 'm']], {}, { walk_count: n }), 'beside');
    expect(count(7)).toMatchObject([{ path: 'tiles.tile-1', says: expect.stringContaining('says 7 and the example of tile-2 has 2 rows') }]);
    expect(count(230)).toEqual([]);
    expect(count(7, 2)).toEqual([]);
  });
});

describe('together', () => {
  /** Six kinds at once. */
  const MANY = (): Json => design([
    [number('visits', { line: own('week') }), 'l'], [number('sales'), 's'], [table('walks', [{ field: 'dog' }, { field: 'at' }]), 'm'], [{ state: { reads: own('state') } }, 'm'], [{ title: 'Title 3', ...number('open') }, 'full'],
  ], { look: { colours: { light: { accent: '#1a7f37', onAccent: '#ffffff' }, dark: { accent: '#7fe09a', onAccent: '#101010' } } } });
  it('at most four, what people see first at the top', () => {
    expect(paths(MANY())).toEqual(['look.colours.light', 'tiles.tile-5', 'tiles.tile-1', 'tiles.tile-2']);
    expect(noticed(MANY(), 'beside')).toHaveLength(NOTICED_MAX);
  });
  it('a change is told only of what it brought', () => {
    const before = { document: MANY(), place: 'beside' as const };
    expect(noticed(MANY(), 'beside', before)).toEqual([]);
    const next = applyChanges(MANY(), [{ path: 'tiles.tile-4.title', value: 'Title 1' }]);
    expect(next.ok && noticed(next.document, 'beside', before)).toMatchObject([{ path: 'tiles.tile-4', says: expect.stringContaining('same title') }]);
  });
  it('ends on anything', () => {
    for (const v of [null, 3, 'x', [], {}, { tiles: 3, own: {}, nav: [], look: 'account' }, { look: { colours: { light: 3 } } }] as Json[]) expect(noticed(v, 'home')).toEqual([]);
  });
});
