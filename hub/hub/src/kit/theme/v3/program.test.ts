// short.ts (left-out keys), patch.ts (changes) and program.ts (what the `hoody` program and the dashboard agent ask): every
// answer is held against the reader, never against a copy of its rules.
import { describe, expect, it, vi } from 'vitest';
import { HOODY_SEEDS } from '../derive';
import { blockIds, CURRENT } from './catalogue';
import { buildFull, buildSimple } from './documents';
import { dashboardExamples } from './examples';
import { applyChanges, CHANGES_MAX } from './patch';
import { answer } from './answer';
import { draft } from './draft';
import { CARDS, catalogue, check, examples, outline, PARTS, shorten } from './program';
import { readProposal } from './read';
import { completeDocument, GREETINGS, plainTracks } from './short';
import { ACTION_IDS, ACTIONS, TILE_KINDS } from './tiles';
import { copyJson, type Json } from './walk';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const C1 = 'a'.repeat(24);
const C2 = 'b'.repeat(24);

const SHOP: Json = {
  name: 'My shop',
  reason: 'Orders first, then the machines behind them.',
  own: [{ id: 'own-1', says: 'Orders of the shop', shape: 'values' }, { id: 'own-2', says: 'The computer the shop runs on', shape: 'computer' }],
  tiles: [
    { id: 'tile-1', title: 'Orders today', number: { reads: { from: 'own-1', field: 'orders_today' } } },
    { id: 'tile-2', title: 'Orders this week', chart: { form: 'bars', series: [{ reads: { from: 'own-1', field: 'orders_week' } }] } },
    { id: 'tile-3', title: 'Shop server: disk', meter: { reads: { computer: 'own-2', reads: 'disk' }, warn: 80, danger: 90 } },
    { id: 'tile-4', title: 'My computers', list: { rows: { hub: 'computers' } } },
  ],
  layout: { pages: { home: { views: { main: { dashboard: { slots: { cards: [
    { block: 'tile-1', size: 'm' }, { block: 'tile-2', size: 'm' }, { block: 'tile-3', size: 's' }, { block: 'tile-4', size: 'l' },
  ] } } } } } } },
};
const dash = (doc: Json): O => (doc as O).layout.pages.home.views.main.dashboard;
const shop = (change: (doc: O) => void): Json => { const d = copyJson(SHOP) as O; change(d); return d; };
const reads = (doc: Json) => { const r = readProposal(JSON.stringify(doc)); return r.ok ? 'ok' : `${r.code} ${r.path}`; };

describe('a short document', () => {
  it('becomes a whole one the reader accepts', () => {
    expect(reads(completeDocument(SHOP))).toBe('ok');
    expect(reads(completeDocument({ name: 'Green', reason: 'Only the accent.', look: { colours: { light: { accent: '#1A7F37' } } } }))).toBe('ok');
    expect(reads(completeDocument({ name: 'Plain', reason: 'Nothing changed.' }))).toBe('ok');
  });
  it('leaves a whole document as it is', () => {
    for (const doc of [buildFull(), buildSimple(), ...dashboardExamples().map((e) => e.doc)]) expect(completeDocument(doc)).toEqual(doc);
  });
  it('invents nothing: no tile, no card, and no greeting beside tiles', () => {
    const doc = completeDocument(SHOP) as O;
    expect(doc.tiles).toHaveLength(4);
    expect(dash(doc).slots.cards.map((c: O) => c.block)).toEqual(['home.tile-1', 'home.tile-2', 'home.tile-3', 'home.tile-4']);
    const lead = dash(doc).slots.lead.map((c: O) => c.block);
    for (const id of GREETINGS) expect(lead).not.toContain(id);
    expect(dash(doc).variant).toBe('ordered');
  });
  it('puts back the states a written slot lacks, once each', () => {
    const doc = completeDocument(shop((d) => { dash(d).slots.lead = []; }));
    expect(reads(doc)).toBe('ok');
    const all = Object.values(dash(doc).slots as O).flat().map((c) => (c as O).block);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain('home.error');
  });
  it('gives a label in one language to English too', () => {
    const doc = completeDocument({ name: 'M', reason: 'r', nav: { groups: [{ label: { text: { de: 'Arbeit' } }, entries: [{ id: 'home' }, { id: 'account' }] }] } }) as O;
    expect(doc.nav.groups[0].label.text).toMatchObject({ de: 'Arbeit', en: 'Arbeit', fr: '' });
    expect(reads(doc)).toBe('ok');
  });
});

describe('changes', () => {
  const whole = completeDocument(SHOP);
  const apply = (changes: Json) => { const r = applyChanges(whole, changes); if (!r.ok) throw new Error(JSON.stringify(r.faults)); return r; };

  it('move and resize one tile and leave every other byte', () => {
    const r = apply([{ place: 'tile-4', at: 0, size: 'full' }]);
    const back = copyJson(r.document) as O;
    dash(back).slots.cards = dash(whole).slots.cards;
    expect(JSON.stringify(back)).toBe(JSON.stringify(whole));
    expect(dash(r.document).slots.cards[0]).toEqual({ block: 'home.tile-4', size: 'full', params: 'default' });
    expect(r.changed).toHaveLength(1);
  });
  it('take a tile away with its place and the own data only it read', () => {
    const doc = apply([{ path: 'tiles.tile-3', remove: true }]).document as O;
    expect(doc.tiles.map((t: O) => t.id)).toEqual(['tile-1', 'tile-2', 'tile-4']);
    expect(doc.own.map((o: O) => o.id)).toEqual(['own-1']);
    expect(reads(doc)).toBe('ok');
  });
  it('put another tile in the place of one, on the same own data, and let a button hold an entry', () => {
    const instead = (tile: O) => apply([{ path: 'tiles.tile-3', remove: true }, { path: 'tiles', insert: tile }, { place: 'tile-7', size: 's' }]).document as O;
    const state = { id: 'tile-7', title: 'Shop server', state: { reads: { computer: 'own-2', reads: 'state' } } };
    const button = { id: 'tile-7', title: 'Shop server', actions: { buttons: [{ do: 'computer.restart', on: 'own-2' }] } };
    for (const tile of [state, button]) {
      expect(instead(tile).own.map((o: O) => o.id)).toEqual(['own-1', 'own-2']);
      expect(reads(instead(tile))).toBe('ok');
    }
    const r = applyChanges(instead(button), [{ path: 'tiles.tile-7', remove: true }]);
    expect(r.ok && (r.document as O).own.map((o: O) => o.id)).toEqual(['own-1']);
  });
  it('add a tile, and place a card of the Hub', () => {
    const r = apply([{ path: 'tiles', insert: { id: 'tile-5', title: 'Unread', number: { reads: { hub: 'mail.unread' } } } }, { place: 'tile-5', size: 's', at: 1 }, { place: 'home.w-mail-mail' }]);
    expect(reads(r.document)).toBe('ok');
    expect(dash(r.document).slots.cards[1].block).toBe('home.tile-5');
  });
  it('name one colour, not the whole look, where the look followed the account', () => {
    const r = apply([{ path: 'look.colours.light.accent', value: '#1a7f37' }]);
    expect(r.changed).toEqual(['look.colours.light.accent: #eeff22 -> #1a7f37']);
    expect(reads(r.document)).toBe('ok');
  });
  it('are all laid on or none, and say which one is wrong', () => {
    const r = applyChanges(whole, [{ place: 'tile-1', size: 'l' }, { path: 'tiles.tile-9.title', value: 'x' }, { path: '__proto__.x', value: 1 }]);
    expect(r).toMatchObject({ ok: false, faults: [{ path: 'changes.1' }, { path: 'changes.2' }] });
    expect(applyChanges(whole, []).ok).toBe(false);
    expect(applyChanges(whole, Array.from({ length: CHANGES_MAX + 1 }, () => ({ place: 'tile-1', at: 0 }))).ok).toBe(false);
  });
});

describe('check', () => {
  it('accepts what the reader accepts and says what is read', () => {
    expect(check(SHOP)).toMatchObject({ ok: true, tiles: 4, reads: ['own-1.orders_today', 'own-1.orders_week', 'own-2 (computer): disk', 'computers'], warnings: [] });
  });
  describe('of the same value from several computers', () => {
    const at = (computer: string, reads: string): O => (reads === 'state' ? { state: { reads: { computer, reads } } } : reads === 'disk' ? { meter: { reads: { computer, reads } } } : { number: { reads: { computer, reads } } });
    const design = (tiles: O[]) => check({
      name: 'Machines', reason: 'r', tiles: tiles.map((t, i) => ({ id: `tile-${i + 1}`, title: `Box ${i + 1}`, ...t })),
      own: ['own-1', 'own-2'].filter((id) => JSON.stringify(tiles).includes(id)).map((id) => ({ id, says: id, shape: 'computer' })),
      layout: { pages: { home: { views: { main: { dashboard: { slots: { cards: tiles.map((t, i) => ({ block: `tile-${i + 1}`, size: t.computers ? 'full' : 's' })) } } } } } } },
    } as Json) as O;
    const said = (r: O) => r.warnings.filter((w: O) => w.path === 'tiles');
    it('warns once of a box for each, and names the kind that shows them in rows', () => {
      const r = design([at('own-1', 'state'), at('own-1', 'disk'), at('own-2', 'state'), at('own-2', 'disk'), at('own-2', 'cpu')]);
      expect(r.ok).toBe(true);
      expect(said(r)).toEqual([{ path: 'tiles', says: expect.stringContaining('tile-1, tile-2, tile-3, tile-4 read state, disk'), needs: expect.stringContaining('"computers"') }]);
      const four = ['cpu', 'memory', 'disk', 'state'];
      expect(said(design(['own-1', 'own-2'].flatMap((c) => four.map((x) => at(c, x)))))[0].needs).toContain('3 of these values');
    });
    it('names each fault of the kind once: no rows, an unknown value, one twice', () => {
      const faults = (rows: O[], reads: string[]) => design([{ computers: { rows, reads } }]).faults as O[];
      const rows = [{ name: 'Shop', computer: 'own-1' }];
      expect(faults(rows, ['state', 'network'])).toMatchObject([{ path: 'tiles.tile-1.computers.reads.1', allowed: ['state', 'cpu', 'memory', 'disk', 'programs.running', 'programs.failed'] }]);
      expect(faults(rows, ['disk', 'disk'])).toMatchObject([{ path: 'tiles.tile-1.computers.reads.1', problem: expect.stringContaining('twice') }]);
      expect(faults(rows, [])).toMatchObject([{ path: 'tiles.tile-1.computers.reads', problem: expect.stringContaining('at least one') }]);
      expect(faults([], ['disk'])).toMatchObject([{ path: 'tiles.tile-1.computers.rows', problem: expect.stringContaining('at least one') }]);
    });
    it('says nothing of one computer, of different values, or of the kind itself, whose values are all told as read', () => {
      expect(said(design([at('own-1', 'state'), at('own-1', 'disk')]))).toEqual([]);
      expect(said(design([at('own-1', 'state'), at('own-2', 'disk')]))).toEqual([]);
      const r = design([{ computers: { rows: [{ name: 'Shop', computer: 'own-1' }, { name: 'Blog', computer: 'own-2' }], reads: ['state', 'disk'] } }]);
      expect(r).toMatchObject({ ok: true, warnings: [], reads: ['own-1 (computer): state', 'own-1 (computer): disk', 'own-2 (computer): state', 'own-2 (computer): disk'] });
    });
  });
  it('names every fault at once, each at its place with what is allowed', () => {
    const r = check(shop((d) => {
      d.tiles[0].number.reads = { hub: 'computers.up' };
      d.tiles[1].chart.form = 'pie';
      d.tiles[3] = { id: 'tile-4', title: 'Load', gauge: {} };
      dash(d).slots.cards.push({ block: 'home.weather' });
    })) as O;
    expect(r.ok).toBe(false);
    const at = r.faults.map((f: O) => f.path);
    expect(at).toEqual(expect.arrayContaining(['tiles.tile-1.number.reads.hub', 'tiles.tile-2.chart.form', 'tiles.tile-4.gauge', 'layout.pages.home.views.main.dashboard.slots.cards.home.weather.block']));
    expect(r.faults.find((f: O) => f.path.endsWith('.form')).allowed).toEqual(['line', 'bars']);
    expect(r.faults.find((f: O) => f.path.endsWith('.gauge')).allowed).toEqual(expect.arrayContaining([...TILE_KINDS]));
  });
  it('tells a tile without a place, a place without a tile, and own data nobody reads', () => {
    const paths = (d: Json) => (check(d) as O).faults.map((f: O) => f.path);
    expect(paths(shop((d) => { dash(d).slots.cards.pop(); }))).toEqual(['tiles.tile-4']);
    expect(paths(shop((d) => { dash(d).slots.cards.push({ block: 'tile-9' }); }))).toHaveLength(1);
    expect(paths(shop((d) => { d.own.push({ id: 'own-3', says: 'Nothing', shape: 'values' }); }))).toEqual(['own.own-3']);
  });
  describe('an example answer', () => {
    const ORDERS = { orders_today: 42, orders_week: [31, 28, 40] };
    /** The shop with examples on its two entries. */
    const shown = (values: unknown, computer: unknown = { disk: 61 }, more: (d: O) => void = () => {}) => check(shop((d) => { d.own[0].example = values; d.own[1].example = computer; more(d); })) as O;
    it('that has all its tiles read is no fault, and is kept by a short document and by a change', () => {
      expect(shown(ORDERS)).toMatchObject({ ok: true, warnings: [] });
      const whole = completeDocument(shop((d) => { d.own[0].example = ORDERS; }));
      const short = shorten(whole) as O;
      expect(short.own.map((o: O) => o.example)).toEqual([ORDERS, undefined]);
      expect(completeDocument(short)).toEqual(whole);
      const r = draft({ changes: [{ path: 'own.own-1.example', value: { ...ORDERS, orders_today: 7 } }] }, draft({ document: whole }) as O) as O;
      expect(r.ok && r.document.own[0].example).toEqual({ ...ORDERS, orders_today: 7 });
    });
    it('names every field its tiles read when one is missing, and goes on to the next fault', () => {
      const r = shown({ orders_today: 42 }, { disk: 161 }, (d) => { d.look = { colours: { light: { accent: 'green' } } }; });
      expect(r.faults.map((f: O) => f.path).sort()).toEqual(['look.colours.light.accent', 'own.own-1.example.orders_week', 'own.own-2.example.disk']);
      expect(r.faults.find((f: O) => f.path.endsWith('orders_week')).allowed).toEqual(['all of these:', 'orders_today', 'orders_week']);
      expect(r.faults.find((f: O) => f.path.endsWith('disk')).allowed).toContain('0 to 100');
    });
    it.each([
      ['a text', 'forty', '', 'as the script would answer'],
      ['a list', [ORDERS], '', 'as the script would answer'],
      ['nothing as a value', { ...ORDERS, note: null }, '.note', 'left out'],
      ['a link', { ...ORDERS, note: 'https://example.com' }, '.note', 'no links'],
      ['a long text', { ...ORDERS, note: 'a'.repeat(81) }, '.note', '1 to 80'],
      ['a name with a dot', { ...ORDERS, 'a.b': 1 }, '.a.b', 'no dot'],
      ['too much of it', { ...ORDERS, more: Array.from({ length: 1100 }, () => 1) }, '', '2048 bytes'],
    ])('says what to write in place of %s', (_, example, at, words) => {
      const r = shown(example);
      expect(r.faults.map((f: O) => f.path)).toEqual([`own.own-1.example${at}`]);
      expect(r.faults[0].allowed).toContain(words);
    });
    it('of a computer is told its words, and an entry of another shape that it has none', () => {
      expect(shown(ORDERS, { disk: 61, address: 'x' }).faults).toEqual([{ path: 'own.own-2.example.address', problem: expect.any(String), allowed: expect.arrayContaining(['state', 'cpu', 'programs.failed', 'programs']) }]);
      expect(shown(ORDERS, { disk: 61, state: 'running' }).faults).toEqual([{ path: 'own.own-2.example.state', problem: expect.any(String), allowed: ['fine', 'look', 'down'] }]);
      const r = shown(ORDERS, undefined, (d) => {
        d.own.push({ id: 'own-3', says: 'Puts the shop online', shape: 'script', example: { a: 1 } });
        d.tiles.push({ id: 'tile-5', title: 'Shop', actions: { buttons: [{ do: 'script.run', on: 'own-3' }] } });
        dash(d).slots.cards.push({ block: 'tile-5', size: 's' });
      });
      expect(r.faults).toEqual([{ path: 'own.own-3.example', problem: expect.stringContaining('script'), allowed: ['none'] }]);
    });
    it('brings no second fault when only the name of a tile\'s field is wrong', () => {
      const r = shown(ORDERS, { disk: 61 }, (d) => { d.tiles[0].number.reads.field = 'orders today'; });
      expect(r.faults.map((f: O) => f.path)).toEqual(['tiles.tile-1.number.reads.field']);
    });
    it('is told in the catalogue with one the reader takes', () => {
      const { own } = catalogue('tiles') as O;
      expect(own.means).toContain('80 characters');
      expect(own.examples).toContain('2048 bytes');
      expect(check(shop((d) => { d.own[0] = own.example; d.tiles[0].number.reads.field = 'signups_today'; d.tiles[1].chart.series[0].reads.field = 'signups_week'; }))).toMatchObject({ ok: true });
    });
  });
  it('offers no time to an own entry that nothing reads by itself', () => {
    const r = check(shop((d) => {
      d.own.push({ id: 'own-3', says: 'Puts the shop online', shape: 'script', every: 60 });
      d.tiles.push({ id: 'tile-5', title: 'Shop', actions: { buttons: [{ do: 'script.run', on: 'own-3' }] } });
      dash(d).slots.cards.push({ block: 'tile-5', size: 's' });
    })) as O;
    expect(r.faults).toEqual([{ path: 'own.own-3.every', problem: expect.stringContaining('script'), allowed: ['default'] }]);
  });
  it('says what a meter without a full length and money without a currency need, and goes on behind them', () => {
    const r = check(shop((d) => {
      d.tiles[0].number = { reads: { from: 'own-1', field: 'total' }, as: 'money', unit: 'euros' };
      d.tiles[2].meter = { reads: { hub: 'mail.unread' } };
      d.tiles[3] = { id: 'tile-4', title: 'Orders', table: { rows: { from: 'own-1', field: 'orders' }, columns: [{ head: 'Total', field: 'total', as: 'money' }] } };
      d.tiles.push({ id: 'tile-5', title: 'Balance', number: { reads: { hub: 'account.balance' }, as: 'money' } });
      dash(d).slots.cards.push({ block: 'tile-5', size: 's' });
      d.own = [d.own[0]];
    })) as O;
    expect(r.faults.map((f: O) => f.path).sort()).toEqual(['tiles.tile-1.number.unit', 'tiles.tile-3.meter.most', 'tiles.tile-4.table.columns.0.unit']);
    expect(r.faults.find((f: O) => f.path.endsWith('.most')).allowed).toContain('the number');
    for (const f of r.faults.filter((x: O) => x.path.endsWith('.unit'))) expect(f.allowed).toContain('EUR');
  });
  it('warns of a tile at a size its kind is not made for, and still accepts it', () => {
    const at = (tile: string, size: string) => check(shop((d) => { dash(d).slots.cards.find((c: O) => c.block === tile).size = size; })) as O;
    const wide = at('tile-3', 'full');
    expect(wide).toMatchObject({ ok: true, warnings: [{ path: 'tiles.tile-3', says: expect.stringContaining('meter at size full'), needs: expect.stringContaining('{"place":"tile-3","size":"m"}') }] });
    expect(at('tile-2', 's').warnings).toMatchObject([{ needs: expect.stringContaining('"size":"m"') }]);
    // A number is large only with a curve under it, and over the whole row it is a strip.
    expect(at('tile-1', 'full').warnings).toEqual([]);
    const large = (line: boolean) => (check(shop((d) => {
      dash(d).slots.cards[0].size = 'l';
      if (line) d.tiles[0].number.line = { from: 'own-1', field: 'orders_week' };
      else delete d.tiles[0].number.line;
    })) as O).warnings;
    // Alone in its row it is still told of the lead block it could be.
    expect(large(true)).toMatchObject([{ path: 'tiles.tile-1', says: expect.stringContaining('alone'), needs: expect.stringContaining('lead block') }]);
    expect(large(false)).toMatchObject([{ path: 'tiles.tile-1', needs: expect.stringContaining('"size":"m"') }]);
    // A list may take the whole row, and the next size with the same width is as good.
    // (Over the whole row it leaves the small tile before it alone, which is said of that tile.)
    for (const [tile, size] of [['tile-4', 'full'], ['tile-4', 'xl'], ['tile-4', 's'], ['tile-1', 'xs']] as const) {
      const r = at(tile, size);
      expect(r.ok).toBe(true);
      expect(r.warnings.filter((w: O) => w.path === `tiles.${tile}`), `${tile} ${size}`).toEqual([]);
    }
    // Half a page holds a table of three columns, not one of four.
    const table = (n: number) => (check(shop((d) => {
      const fields = ['no', 'total', 'at', 'state'].slice(0, n).map((field) => ({ head: field, field }));
      d.tiles[1] = { id: 'tile-2', title: 'Last orders', table: { rows: { from: 'own-1', field: 'last_orders' }, columns: fields } };
    })) as O).warnings;
    expect(table(3)).toEqual([]);
    expect(table(4)).toMatchObject([{ path: 'tiles.tile-2', needs: expect.stringContaining('"size":"l"') }]);
    // Our own examples show no agent what it is then warned of.
    for (const e of dashboardExamples()) expect(check(e.doc)).toMatchObject({ ok: true, warnings: [] });
  });
  it('warns of colours that are hard to read, in the words of the Hub, and still accepts them', () => {
    const r = check(shop((d) => { d.look = { colours: { light: { ink: '#ff69b4', card: '#ffff00' } } }; })) as O;
    expect(r.ok).toBe(true);
    const ink = r.warnings.find((w: O) => w.path === 'look.colours.light.ink');
    expect(ink.says).toMatch(/^Text is hard to read on its background \(light: /);
  });
  describe('of own colours', () => {
    const OURS = HOODY_SEEDS.colours;
    const found = (colours: O) => ((check(shop((d) => { d.look = { colours }; })) as O).warnings as O[]);
    const half = (colours: O) => found(colours).filter((w) => /^look\.colours\.(light|dark)$/.test(w.path));
    const darkBut = (role: string): O => Object.fromEntries(Object.entries(OURS.dark).filter(([k]) => k !== role));

    it('warns when they stand in one half only, and names the other', () => {
      for (const [made, other] of [['dark', 'light'], ['light', 'dark']] as const) {
        const w = half({ [made]: { accent: made === 'dark' ? '#7ee787' : '#1a7f37' } });
        expect(w).toMatchObject([{ path: `look.colours.${other}`, says: expect.stringContaining(`a person whose Hub is ${other} keeps the usual colours`), needs: expect.stringContaining(`colours under ${other} too: the same ones`) }]);
      }
    });
    it('does not when both halves have some, when both are the same, or when there are none', () => {
      expect(half({ light: { accent: '#1a7f37' }, dark: { accent: '#7ee787' } })).toEqual([]);
      // Hoody's own dark colours by day too: the dark half is the usual one, and nothing is forgotten.
      expect(found({ light: OURS.dark, dark: OURS.dark })).toEqual([]);
      expect(found({ light: {}, dark: {} })).toEqual([]);
    });
    it('names the colour that was left out where that is what makes a part hard to read', () => {
      const needs = (colours: O, path: string) => found(colours).find((w) => w.path === path)?.needs as string | undefined;
      // A light half made dark, all but the menu.
      // Its menu then follows its page (look/made.ts menuBeside): nothing to warn of.
      expect(found({ light: darkBut('sidebar'), dark: { accent: '#7ee787' } })).toEqual([]);
      // The page made dark, its text forgotten; then its cards.
      expect(needs({ light: { ground: OURS.dark.ground, card: OURS.dark.card } }, 'look.colours.light.ink')).toMatch(/^look\.colours\.light\.ink, look\.colours\.light\.raised, look\.colours\.light\.fill: left out/);
      expect(needs({ light: darkBut('card') },'look.colours.light.ink')).toMatch(/^look\.colours\.light\.card: left out/);
      expect(needs({ light: { accent: '#161616' } },'look.colours.light.onAccent')).toMatch(/^look\.colours\.light\.onAccent: left out/);
    });
    it('names none where the design\'s own colours do not go with each other', () => {
      const ws = found({ light: { ink: '#ff69b4' }, dark: { ground: '#0d1117', ink: '#14181f' } }).filter((w) => /\.ink$/.test(w.path));
      expect(ws.map((w) => w.path)).toEqual(['look.colours.light.ink', 'look.colours.dark.ink']);
      for (const w of ws) expect(w).not.toHaveProperty('needs');
    });
  });
  it('ends on anything', () => {
    for (const x of [null, 3, 'x', [], {}, { tiles: 5 }, { tiles: [null, 3] }, { layout: { pages: { home: { views: 4 } } } }, { own: [{ id: 'own-1' }] }, { nav: { groups: 'x' } }]) expect(check(x as Json)).toHaveProperty('ok');
  });
});

describe('a draft', () => {
  const orders = { own: 'own-1', computer: C1, path: '/shop/orders' };
  const first = draft({ document: SHOP, bindings: [orders], cannot: ['No map.'] }) as O;
  const paths = (q: O, before: O | null = null) => (draft(q, before) as O).faults?.map((f: O) => f.path);

  it('is accepted with everything the Hub needs, and says what nothing stands behind', () => {
    expect(first).toMatchObject({ ok: true, place: 'beside', bindings: [orders], cannot: ['No map.'], unconnected: ['own-2'], warnings: [] });
    expect(first.document).toEqual(completeDocument(SHOP));
    expect(first.views).toEqual((outline(SHOP) as O).views);
  });
  it('with changes builds on the one before and keeps what stood behind the rest', () => {
    const r = draft({ changes: [{ place: 'tile-1', size: 'l' }], bindings: [{ own: 'own-2', computer: C2 }] }, first) as O;
    expect(r).toMatchObject({ ok: true, place: 'beside', unconnected: [], bindings: [orders, { own: 'own-2', computer: C2 }] });
    expect(r.changed).toHaveLength(1);
    const less = draft({ changes: [{ path: 'tiles.tile-3', remove: true }] }, r) as O;
    expect(less.bindings).toEqual([{ ...orders, shape: 'values' }]);
    expect(paths({ changes: [{ place: 'tile-1', size: 'l' }] })).toEqual(['changes']);
  });
  it('never calls an entry connected that the Hub could not connect', () => {
    const r = draft({ changes: [{ place: 'tile-1', size: 'l' }] }, { ...first, bindings: [{ ...orders, computer: 'my shop' }] }) as O;
    expect(r).toMatchObject({ ok: true, bindings: [], unconnected: ['own-1', 'own-2'] });
  });
  const button = shop((d) => {
    d.own = [{ id: 'own-1', says: 'Puts the shop online', shape: 'script' }, d.own[1]];
    d.tiles = [{ id: 'tile-1', title: 'Shop', actions: { buttons: [{ do: 'script.run', on: 'own-1' }, { do: 'computer.restart', on: 'own-2' }] } }];
    dash(d).slots.cards = [{ block: 'tile-1', size: 'm' }];
  });
  it('lets go of what stood behind an entry whose shape changed: a script for a button is never read by a tile', () => {
    const deploy = { own: 'own-1', computer: C1, path: '/shop/deploy' };
    const turned: Json = [{ path: 'own.own-1.shape', value: 'values' }, { path: 'tiles.tile-1', remove: true }, { path: 'tiles', insert: { id: 'tile-2', title: 'Shop', number: { reads: { from: 'own-1', field: 'x' } } } }, { place: 'tile-2', size: 'm' }];
    const was = draft({ document: button, bindings: [deploy, { own: 'own-2', computer: C1 }] }) as O;
    expect(was).toMatchObject({ ok: true, unconnected: [], bindings: [{ ...deploy, shape: 'script' }, { own: 'own-2', shape: 'computer' }] });
    // The same with a record that does not say the shape: its document does.
    for (const before of [was, { ...was, bindings: [deploy] }]) {
      const r = draft({ changes: turned }, before) as O;
      expect(r.faults).toBeUndefined();
      expect(r.unconnected).toContain('own-1');
      expect(r.bindings.map((b: O) => b.own)).not.toContain('own-1');
    }
    expect(paths({ document: button, bindings: [{ ...deploy, shape: 'values' }] })).toEqual(['bindings.0.shape']);
  });
  it('lets go of what a button acts on when its sentence changes, and keeps values through a new wording', () => {
    const deploy = { own: 'own-1', computer: C1, path: '/shop/deploy' };
    const server = { own: 'own-2', computer: C1 };
    const was = draft({ document: button, bindings: [deploy, server] }) as O;
    const reworded = (id: string, value: string): Json => [{ path: `own.${id}.says`, value }];
    expect(draft({ changes: reworded('own-1', 'Empties the cache') }, was)).toMatchObject({ ok: true, unconnected: ['own-1'], bindings: [server] });
    expect(draft({ changes: reworded('own-2', 'The backup server') }, was)).toMatchObject({ ok: true, unconnected: ['own-2'], bindings: [deploy] });
    // Named again in the same call, it is connected to what was named.
    expect(draft({ changes: reworded('own-1', 'Empties the cache'), bindings: [{ ...deploy, path: '/shop/cache' }] }, was)).toMatchObject({ ok: true, unconnected: [], bindings: [server, { path: '/shop/cache' }] });
    expect(draft({ changes: reworded('own-1', 'Bestellungen des Ladens') }, first)).toMatchObject({ ok: true, unconnected: ['own-2'], bindings: [orders] });
  });
  it('takes a program by its id and a Bot with its realm, as a kept connection needs them', () => {
    const doc = shop((d) => {
      d.own = [{ id: 'own-1', says: 'The shop program', shape: 'program' }, { id: 'own-2', says: 'The shop Bot', shape: 'bot' }];
      d.tiles = [{ id: 'tile-1', title: 'Shop', actions: { buttons: ['own-1', 'own-2'].map((on, i) => ({ do: ACTION_IDS.find((a) => ACTIONS[a] === (['program', 'bot'] as const)[i])!, on })) } }];
      dash(d).slots.cards = [{ block: 'tile-1', size: 'm' }];
    });
    const bot = { own: 'own-2', computer: C1, realm: 'global', bot: 'b1' };
    expect(draft({ document: doc, bindings: [{ own: 'own-1', computer: C1, program: '7' }, bot] })).toMatchObject({ ok: true, unconnected: [] });
    expect(paths({ document: doc, bindings: [{ own: 'own-1', computer: C1, program: 'shop' }, { ...bot, realm: 'mine' }] })).toEqual(['bindings.0.program', 'bindings.1.realm']);
  });
  it('names a wrong button alone, not the right tiles that read the same entry', () => {
    const doc = shop((d) => {
      d.tiles.push({ id: 'tile-5', title: 'Server', actions: { buttons: [{ do: 'computer.reboot', on: 'own-1' }] } }, { id: 'tile-6', title: 'Empty', actions: { buttons: [] } });
      dash(d).slots.cards.push({ block: 'tile-5', size: 's' }, { block: 'tile-6', size: 's' });
    });
    const faults = (draft({ document: doc }) as O).faults as O[];
    expect(faults.map((f) => f.path).sort()).toEqual(['tiles.tile-5.actions.buttons.0.do', 'tiles.tile-5.actions.buttons.0.on', 'tiles.tile-6.actions.buttons']);
    expect(faults.find((f) => f.path.endsWith('.on'))!.allowed).toContain('own-2');
  });
  it('sends nothing, whatever the document holds', () => {
    const sent = vi.fn();
    vi.stubGlobal('fetch', sent);
    for (const action of ['check', 'outline', 'draft']) expect(answer({ action, document: button })).toMatchObject({ ok: true });
    expect(answer({ action: 'patch', document: button, changes: [{ place: 'tile-1', size: 's' }] })).toMatchObject({ ok: true });
    vi.unstubAllGlobals();
    expect(sent).not.toHaveBeenCalled();
  });
  it('says what a dashboard beside Home does not use', () => {
    const doc = shop((d) => { d.nav = { groups: [{ entries: [{ id: 'home' }, { id: 'account' }] }] }; d.layout.shell = 'no-menu'; });
    const of = (place: string) => (draft({ document: doc, place }) as O).warnings.map((w: O) => w.path);
    expect(of('beside')).toEqual(['nav', 'layout.shell']);
    expect(of('screen')).toEqual(['nav', 'layout.shell']);
    // In place of Home both are used; that the usual cards are gone is said there ("usual" below).
    expect(of('home')).toEqual(['home']);
  });
  describe('the frame', () => {
    const framed = (shell: Json) => draft({ document: shop((d) => { d.layout.shell = shell; dash(d).slots.cards.push('usual'); }), place: 'home' }) as O;
    const tier = (r: O, t: string) => r.document.layout.shell.tiers[t];
    it('takes every word the catalogue names, on a computer and a tablet, without a warning', () => {
      const f = catalogue('frame') as O;
      expect(f.frames.map((x: O) => x.id)).toEqual(['simple', 'icons', 'no-menu', 'menu-right']);
      const quiet = ['account'];
      for (const x of f.frames) {
        const r = framed(x.write.layout.shell);
        expect(r, x.id).toMatchObject({ ok: true, warnings: [] });
        for (const t of ['tablet', 'desktop']) expect(tier(r, t).areas.flat(), x.id).toEqual(expect.arrayContaining(['notice', 'line', 'main', 'dock']));
        // What the words say of the bar at the top is what the frame gets, on a phone too.
        if (x.id === 'menu-right') {
          expect(x.means).toContain('the whole bar');
          expect(tier(r, 'phone')).toBe('inherit');
          expect(tier(r, 'desktop').topbar).toHaveLength(5);
        } else {
          expect(x.means, x.id).toContain('quiet bar');
          for (const t of ['phone', 'tablet', 'desktop']) expect(tier(r, t).topbar, `${x.id} ${t}`).toEqual(quiet);
        }
      }
      for (const [word, nav] of [['simple', 'list'], ['icons', 'rail'], ['no-menu', 'none']] as const) expect(tier(framed(word), 'desktop').nav, word).toBe(nav);
      // The way the catalogue names to keep the whole bar.
      expect(tier(framed({ tiers: { desktop: { nav: 'rail' } } }), 'desktop')).toMatchObject({ nav: 'rail', topbar: ['brand', 'context', 'palette', 'actions', 'account'] });
      expect(f.own.means).toContain('{"tiers":{"desktop":{"nav":"rail"}}}');
      expect(framed(f.own.example.layout.shell)).toMatchObject({ ok: true, warnings: [] });
      expect(framed('tabs').faults).toMatchObject([{ path: 'layout.shell', allowed: expect.arrayContaining(['simple', 'icons', 'no-menu', 'menu-right']) }]);
    });
    it('fills one key of the desktop up with the usual frame, and gives the tablet its own', () => {
      const r = framed({ tiers: { desktop: { railDefault: 'collapsed' } } });
      expect(r).toMatchObject({ ok: true, warnings: [] });
      expect(tier(r, 'desktop')).toMatchObject({ railDefault: 'collapsed', nav: 'list', ask: 'push' });
      expect(tier(r, 'tablet')).toMatchObject({ railDefault: 'collapsed', nav: 'list', ask: 'overlay' });
      expect(tier(framed({ tiers: { desktop: { nav: 'none' } } }), 'tablet').nav).toBe('none');
      // A tablet the document names stays as it is.
      expect(tier(framed({ tiers: { desktop: { nav: 'none' }, tablet: { nav: 'rail' } } }), 'tablet').nav).toBe('rail');
    });
    it('changes the frame of a design with the same word', () => {
      const r = draft({ changes: [{ path: 'layout.shell', value: 'icons' }] }, draft({ document: SHOP, place: 'home' }) as O) as O;
      expect(r).toMatchObject({ ok: true, place: 'home', warnings: [] });
      expect(tier(r, 'desktop').nav).toBe('rail');
    });
    it('takes and writes a row or a column as its plain word, never under the key "token"', () => {
      const at = 'layout.shell.tiers.desktop';
      const areas = [['side', 'top', 'top'], ['side', 'line', 'line'], ['side', 'main', 'dock']];
      const r = framed({ tiers: { desktop: { areas, rows: ['topbar-h', 'auto', 'fr'], cols: ['sidebar-w', 'fr', 'dock'] } } });
      expect(r.ok).toBe(true);
      expect(tier(r, 'desktop')).toMatchObject({ rows: [{ token: 'topbar-h' }, 'auto', 'fr'], cols: [{ token: 'sidebar-w' }, 'fr', { runtime: 'dock' }] });
      const short = shorten(r.document as Json);
      expect(tier({ document: short } as O, 'desktop')).toMatchObject({ rows: ['topbar-h', 'auto', 'fr'], cols: ['sidebar-w', 'fr', 'dock'] });
      expect(completeDocument(short)).toEqual(r.document);
      // The way of a document stays right too, and means the same.
      expect(framed({ tiers: { desktop: { areas, rows: [{ token: 'topbar-h' }, 'auto', 'fr'], cols: [{ token: 'sidebar-w' }, 'fr', { runtime: 'dock' }] } } }).document).toEqual(r.document);
      const change = (path: string, value: Json) => draft({ changes: [{ path: `${at}.${path}`, value }] }, r) as O;
      expect(change('rows.0', 'auto').changed).toEqual([`${at}.rows.0: topbar-h -> auto`]);
      expect(change('cols', ['sidebar', 'fr', 'dock']).changed).toEqual([`${at}.cols.0: sidebar-w -> sidebar`]);
      const wrong = change('rows.0', 'topbar');
      expect(wrong.faults).toMatchObject([{ path: `${at}.rows.0`, allowed: expect.arrayContaining([expect.stringContaining('"topbar-h"')]) }]);
      for (const x of [short, r.changed ?? null, change('rows.0', 'auto').changed, wrong, catalogue('frame'), examples('dense')]) expect(JSON.stringify(x)).not.toContain('"token"');
    });
    it('comes back from its plain words everywhere: in every tier, and in a state with rows and columns of its own', () => {
      const doc = completeDocument(shop((d) => { d.layout.shell = 'menu-right'; })) as O;
      doc.layout.shell.states.rail = { areas: [['side', 'top'], ['side', 'main']], cols: [{ runtime: 'sidebar' }, 'fr'], rows: [{ token: 'topbar-h' }, 'fr'] };
      expect(reads(doc)).toBe('ok');
      for (const whole of [doc, completeDocument(shop((d) => { d.layout.shell = 'icons'; })), completeDocument(SHOP), buildFull(), buildSimple()] as Json[]) {
        expect(JSON.stringify(plainTracks(whole))).not.toMatch(/"(token|runtime)":/);
        expect(completeDocument(plainTracks(whole))).toEqual(whole);
        expect(completeDocument(shorten(whole))).toEqual(completeDocument(whole));
      }
      expect((shorten(doc) as O).layout.shell.states.rail).toMatchObject({ cols: ['sidebar', 'fr'], rows: ['topbar-h', 'fr'] });
      const r = draft({ changes: [{ path: 'layout.shell.states.rail.rows', value: ['auto', 'fr'] }, { path: 'layout.shell.states.rail.cols.0', value: 'sidebar-w' }] }, { document: doc, place: 'home', bindings: [], cannot: [] }) as O;
      expect(r.document.layout.shell.states.rail).toMatchObject({ rows: ['auto', 'fr'], cols: [{ token: 'sidebar-w' }, 'fr'] });
    });
    it('takes a bar at the top with fewer parts, and warns only of what the bar does not do', () => {
      const says = (topbar: Json) => framed({ tiers: { desktop: { topbar } } }).warnings.map((w: O) => `${w.path.replace('layout.shell.tiers.desktop.', '')} ${w.says}`);
      for (const bar of [['brand', 'palette', 'actions', 'account'], ['context', 'account'], ['actions', 'palette', 'account'], ['account'], ['brand', 'account'], ['brand', 'context', 'palette', 'actions', 'account']]) expect(says(bar), bar.join(' ')).toEqual([]);
      expect(says(['palette', 'actions'])).toEqual([expect.stringMatching(/^topbar has no "account"/)]);
      expect(says(['account', 'actions', 'palette', 'context', 'brand'])).toEqual([expect.stringMatching(/^topbar changes nothing/)]);
      // Without a menu the bar leads Home (shell/navDoc.ts homeForBar), whatever it names.
      expect((catalogue('frame') as O).frames.find((x: O) => x.id === 'no-menu').means).toContain('a Home button');
      // A phone's menu at the bottom stays, also for somebody who asked for no menu.
      expect((catalogue('frame') as O).frames.find((x: O) => x.id === 'no-menu').means).toContain('A phone keeps its menu at the bottom');
      expect((catalogue('frame') as O).own.means).toContain('The bell and the account menu are always there');
      for (const word of ['brand', 'context', 'palette', 'actions']) expect((catalogue('frame') as O).own.means).toContain(`"${word}"`);
    });
    it('warns of a menu nobody draws, and of a frame without a place for messages', () => {
      const of = (desktop: Json) => framed({ tiers: { desktop } }).warnings.map((w: O) => w.path);
      expect(of({ nav: 'tabs' })).toEqual(['layout.shell.tiers.desktop.nav']);
      expect(of({ areas: [['side', 'top'], ['side', 'main']], cols: [{ runtime: 'sidebar' }, 'fr'], rows: ['auto', 'fr'], ask: 'overlay' })).toEqual(['layout.shell.tiers.desktop.areas']);
    });
  });
  it('speaks of the colours of the menu only where the design draws the menu', () => {
    const doc = shop((d) => { d.look = { colours: { dark: { ink: '#c2185b', sidebar: '#c2185b' } } }; });
    const of = (place: string) => (draft({ document: doc, place }) as O).warnings.map((w: O) => w.path);
    expect(of('home')).toContain('look.colours.dark.sidebar');
    for (const place of ['beside', 'screen']) {
      expect(of(place)).not.toContain('look.colours.dark.sidebar');
      expect(of(place)).toContain('look.colours.dark.ink');
    }
  });
  it('says that a screen on the wall has letters of the usual size, until they are larger', () => {
    const says = (place: string, look?: Json) => (draft({ document: shop((d) => { if (look !== undefined) d.look = look; }), place }) as O).notes.some((n: string) => n.includes('look.type.scale 1.25'));
    expect(says('screen')).toBe(true);
    expect(says('screen', { spacing: 'roomy' })).toBe(true);
    expect(says('screen', { type: { scale: 1.25 } })).toBe(false);
    expect(says('beside')).toBe(false);
  });
  it('is told what a person would notice first, still accepted, and a change only of what it brought', () => {
    const doc = shop((d) => { dash(d).slots.cards = [{ block: 'tile-2', size: 'l' }, { block: 'tile-1', size: 's' }, { block: 'tile-3', size: 'm' }, { block: 'tile-4', size: 'm' }]; });
    const r = draft({ document: doc }) as O;
    expect(r).toMatchObject({ ok: true, warnings: [{ path: 'tiles.tile-1', says: expect.stringContaining('as tall as tile-2'), needs: expect.stringContaining('{"place":"tile-1","size":"full"}') }] });
    expect((draft({ changes: [{ path: 'name', value: 'Mine' }] }, r) as O).warnings).toEqual([]);
    const twin = draft({ changes: [{ path: 'tiles.tile-4.title', value: 'Orders today' }] }, r) as O;
    expect(twin.warnings).toMatchObject([{ path: 'tiles.tile-4', says: expect.stringContaining('same title as tile-1') }]);
  });
  it('names the length of a long title once: with the mark "Example" beside it in the warning, without it in the notes', () => {
    const long = (example: boolean) => draft({ document: shop((d) => {
      dash(d).slots.cards = [{ block: 'tile-2', size: 'l' }, { block: 'tile-1', size: 's' }, { block: 'tile-3', size: 's' }, { block: 'tile-4', size: 'full' }];
      d.tiles[0].title = 'Orders that came in today';
      if (example) d.own[0].example = { orders_today: 42, orders_week: [31, 28, 42] };
    }) }) as O;
    const notes = (r: O) => r.notes.filter((n: string) => n.includes('the title of'));
    expect([long(true).warnings.map((w: O) => w.path), notes(long(true))]).toEqual([['tiles.tile-1'], []]);
    expect([long(false).warnings, notes(long(false))]).toEqual([[], [expect.stringContaining('24 characters')]]);
  });
  it('refuses a binding that does not fit its entry, and a document together with changes', () => {
    expect(paths({ document: SHOP, bindings: [{ own: 'own-9', computer: C1, path: '/x' }] })).toEqual(['bindings.0.own']);
    expect(paths({ document: SHOP, bindings: [{ own: 'own-1', computer: C1, path: 'https://x.example/orders?key=1' }] })).toEqual(['bindings.0.path']);
    expect(paths({ document: SHOP, bindings: [{ ...orders, every: 60 }, orders] })).toEqual(['bindings.0.every', 'bindings.1.own']);
    for (const path of ['shop/orders', '/shop/../orders', '/shop//orders', '/api/v1/exec', '/a b', `/${'x'.repeat(512)}`]) expect(paths({ document: SHOP, bindings: [{ ...orders, path }] })).toEqual(['bindings.0.path']);
    for (const path of ['/', '/api/v10', '/shop/v1.2/orders.ts']) expect(draft({ document: SHOP, bindings: [{ ...orders, path }] })).toMatchObject({ ok: true });
    expect(paths({ document: SHOP, bindings: [{ ...orders, computer: 'my shop' }] })).toEqual(['bindings.0.computer']);
    expect(paths({ document: SHOP, changes: [] })).toEqual(['']);
    expect(paths({})).toEqual(['']);
    expect(paths({ document: SHOP, place: 'left', cannot: 'no' })).toEqual(['cannot', 'place']);
  });
  it('warns of a card that only Home draws, unless it is for Home', () => {
    const doc = shop((d) => { dash(d).slots.cards.push({ block: 'home.w-mail-mail' }); });
    expect((draft({ document: doc }) as O).warnings.map((w: O) => w.path)).toEqual(['home.w-mail-mail']);
    expect((draft({ document: doc, place: 'home' }) as O).warnings).toEqual([]);
  });
});

describe('the rest of the tool', () => {
  it('draws the rows of Home and says what stands alone', () => {
    const r = outline(SHOP) as O;
    expect(Object.keys(r.views).sort()).toEqual(['1280', '1440', 'phone']);
    expect(r.views['1440']).toEqual(['| Orders today (number), m | Orders this week (chart), m |', '| Shop server: disk (meter), s | My computers (list), l |']);
    expect(r.views.phone).toHaveLength(4);
    expect(r.notes.some((n: string) => n.includes('at 1280 the row with tile-3'))).toBe(true);
    expect(r.notes.some((n: string) => n.includes('at 1440'))).toBe(false);
  });
  describe('a page of its own', () => {
    const placed = (cards: [string, string][], place = 'beside') => draft({ place, document: shop((d) => {
      dash(d).slots.cards = cards.map(([block, size]) => ({ block, size }));
      d.tiles = d.tiles.filter((t: O) => cards.some(([block]) => block === t.id));
      d.own = d.own.filter((o: O) => JSON.stringify(d.tiles).includes(o.id));
    }) }) as O;
    it('writes a lead block as one row and a strip as one line', () => {
      const lead = placed([['tile-2', 'l'], ['tile-1', 's'], ['tile-3', 's'], ['tile-4', 'full']]);
      expect(lead.views['1440']).toEqual(['| Orders this week (chart), l, over two rows | Orders today (number), s / Shop server: disk (meter), s |', '| My computers (list), full |']);
      expect(lead.views['1280']).toEqual(['| Orders this week (chart), l |', '| Orders today (number), s | Shop server: disk (meter), s |', '| My computers (list), full |']);
      expect(lead).toMatchObject({ notes: [], warnings: [] });
      const strip = placed([['tile-1', 'full'], ['tile-2', 'm'], ['tile-4', 'm'], ['tile-3', 'm']]);
      expect(strip.views['1440'][0]).toBe('| Orders today (number), one line |');
    });
    it('warns of a small value alone in a wide row, and of no other tile', () => {
      const paths = (cards: [string, string][], place?: string) => placed(cards, place).warnings.map((w: O) => w.path);
      const wide: [string, string][] = [['tile-2', 'm'], ['tile-4', 'm']];
      // An `s` shares no row, and an `m` has nobody to share with where its neighbours keep rows of their own.
      const rows: [string, string][] = [['tile-2', 'full'], ['tile-4', 'full']];
      for (const [before, size] of [[wide, 's'], [rows, 's'], [rows, 'm']] as const) {
        const r = placed([...before, ['tile-1', size]]);
        expect(r.warnings, size).toMatchObject([{ path: 'tiles.tile-1', says: expect.stringContaining('alone'), needs: expect.stringContaining('{"place":"tile-1","size":"full"}') }]);
      }
      // Beside tiles of its own size it is not alone: the list next to it shares its row (tiles/rows.pure.ts).
      const shared = placed([...wide, ['tile-1', 'm']]);
      expect(shared.warnings).toEqual([]);
      for (const view of ['1280', '1440']) expect(shared.views[view], view).toEqual(['| Orders this week (chart), m |', '| My computers (list), m | Orders today (number), m |']);
      // A meter has no strip, and Home draws none.
      expect(placed([...wide, ['tile-3', 's']]).warnings[0].needs).toBe('another small tile beside it');
      expect(paths([...wide, ['tile-1', 'full']])).toEqual([]);
      expect(paths([...wide, ['tile-1', 'full']], 'home')).toEqual(['tiles.tile-1', 'home']);
      expect(paths([...wide, ['tile-1', 's'], ['tile-3', 's']])).toEqual([]);
      expect(paths([['tile-1', 'm'], ['tile-3', 'm'], ['tile-2', 'm']])).toEqual([]);
    });
  });
  describe('"usual" in the cards of Home', () => {
    const full = dash(buildFull()).slots as O;
    const ids = (list: Json) => (list as O[]).map((x) => x.block as string);
    const usual = ids(full.cards);
    const tile = (n: number): Json => ({ block: `tile-${n}`, size: 'm' });
    const mine = (cards: Json[], more: O = {}) => shop((d) => {
      Object.assign(dash(d).slots, { cards, ...more });
      d.tiles = d.tiles.filter((t: O) => JSON.stringify(cards).includes(`"${t.id}"`));
      d.own = d.own.filter((o: O) => JSON.stringify(d.tiles).includes(o.id));
    });
    const home = (cards: Json[], more?: O) => draft({ document: mine(cards, more), place: 'home' }) as O;
    const slots = (r: O) => dash(r.document).slots as O;

    it('is the usual Home with the person\'s tile where it stands: Ask, every card and the questions stay', () => {
      const r = home([tile(1), 'usual']);
      expect(r).toMatchObject({ ok: true, warnings: [] });
      expect(ids(slots(r).cards)).toEqual(['home.tile-1', ...usual]);
      expect({ ...slots(r), cards: null }).toEqual({ ...full, cards: null });
      // What the Hub puts there itself is nothing for the agent to thin out or arrange.
      expect(r.notes.some((n: string) => /more than nine|columns free/.test(n))).toBe(false);
      expect(ids(slots(home(['usual', tile(1)])).cards)).toEqual([...usual, 'home.tile-1']);
      expect(ids(slots(home([tile(1), 'usual', tile(4)])).cards)).toEqual(['home.tile-1', ...usual, 'home.tile-4']);
    });
    it('leaves out the cards that are named, in whatever slot and with or without their page', () => {
      const rest = usual.filter((id) => id !== 'home.w-mail-mail');
      for (const block of ['home.w-mail-mail', 'w-mail-mail']) expect(ids(slots(home([{ block, size: 'l' }, tile(1), 'usual'])).cards)).toEqual(['home.w-mail-mail', 'home.tile-1', ...rest]);
    });
    it('brings Ask back to a Home that had lost it, as a change', () => {
      const before = home([tile(1)]);
      expect(ids(slots(before).lead)).not.toContain('home.ask');
      const cards = 'layout.pages.home.views.main.dashboard.slots.cards';
      for (const change of [{ place: 'usual' }, { path: cards, insert: 'usual' }] as Json[]) {
        const r = draft({ changes: [change] }, before) as O;
        expect(r).toMatchObject({ ok: true, warnings: [] });
        expect(slots(r)).toEqual(slots(home([tile(1), 'usual'])));
      }
      expect(ids(slots(draft({ changes: [{ place: 'usual', at: 0 }] }, before) as O).cards)).toEqual([...usual, 'home.tile-1']);
      expect((draft({ changes: [{ place: 'usual', remove: true }] }, before) as O).faults).toMatchObject([{ path: 'changes.0', problem: expect.stringContaining('"at"') }]);
    });
    it('is refused twice, in another slot, and beside Home, each time in words', () => {
      const once = expect.stringContaining('stands once, and only in the cards of Home');
      expect(home([tile(1), 'usual', 'usual']).faults).toMatchObject([{ problem: once }]);
      expect(home([tile(1)], { faq: ['usual'] }).faults).toMatchObject([{ problem: once }]);
      const beside = { faults: [{ path: 'cards', problem: expect.stringContaining('a page beside it') }] };
      for (const place of ['beside', 'screen']) expect(draft({ document: mine([tile(1), 'usual']), place })).toMatchObject(beside);
      expect(draft({ changes: [{ place: 'usual' }] }, draft({ document: mine([tile(1)]) }) as O)).toMatchObject(beside);
    });
    it('is said where Home has lost everything, once, and not for a design of the menu or the colours alone', () => {
      const r = home([tile(1)]);
      expect(r.warnings).toMatchObject([{ path: 'home', says: expect.stringContaining('Ask and the usual cards are gone'), needs: expect.stringContaining('"usual"') }]);
      // It never says that this is right, and a wish about the look alone finds its own way out in it.
      expect(r.warnings[0].says).not.toContain('right');
      expect(r.warnings[0].needs).toMatch(/^for a wish about colours, letters, the menu or the frame, send the design again without "tiles", "own" and "cards"/);
      expect((draft({ changes: [{ path: 'name', value: 'Mine' }] }, r) as O).warnings).toEqual([]);
      expect((draft({ document: { name: 'Green', reason: 'r', nav: (catalogue('nav') as O).example.nav }, place: 'home' }) as O).warnings).toEqual([]);
      expect(home([tile(1), { block: 'home.w-mail-mail' }]).warnings).toEqual([]);
      expect(home([tile(1)], { lead: [{ block: 'home.needs-you' }, { block: 'home.ask' }] }).warnings).toEqual([]);
    });
    it('is told when the Needs-you strip is gone, and the change it names puts it back', () => {
      const gone = [{ path: 'home.needs-you', says: expect.stringContaining('is missing'), needs: expect.stringContaining('unless the person asked') }];
      // Left out, the lead has it; written without it, also beside the usual cards, it is missing.
      expect(ids(slots(home([tile(1)])).lead)).toContain('home.needs-you');
      for (const cards of [[tile(1), 'usual'], [tile(1), { block: 'home.w-mail-mail' }]] as Json[][]) {
        const r = home(cards, { lead: [{ block: 'home.ask' }] });
        expect(r).toMatchObject({ ok: true, warnings: gone });
        const change = JSON.parse(/\{.*?\}/.exec(r.warnings[0].needs)![0]) as Json;
        const back = draft({ changes: [change] }, r) as O;
        expect(back).toMatchObject({ ok: true, warnings: [] });
        expect(ids(slots(back).lead)[0]).toBe('home.needs-you');
      }
      // Beside Home, Home itself keeps the strip.
      for (const place of ['beside', 'screen']) expect((draft({ document: mine([tile(1)], { lead: [] }), place }) as O).warnings.map((w: O) => w.path)).not.toContain('home.needs-you');
    });
    it('comes back in the short form, so the next wish does not read thirty cards', () => {
      for (const cards of [[tile(1), 'usual'], ['usual', tile(1)], [{ block: 'home.w-mail-mail', size: 'l' }, tile(1), 'usual']] as Json[][]) {
        const whole = home(cards).document as Json;
        const short = shorten(whole) as O;
        expect(dash(short).slots.cards).toContain('usual');
        expect(Object.keys(dash(short).slots)).toEqual(['cards']);
        expect(completeDocument(short)).toEqual(whole);
      }
      // One card taken away: the rest is no longer the usual Home, and every card is named.
      const less = draft({ changes: [{ place: 'home.keys', remove: true }] }, home([tile(1), 'usual'])) as O;
      expect(ids(slots(less).cards)).toEqual(['home.tile-1', ...usual.filter((id) => id !== 'home.keys')]);
      expect(completeDocument(shorten(less.document))).toEqual(less.document);
    });
    it('is the first thing the catalogue says of the cards', () => {
      expect(Object.keys(catalogue('cards'))[2]).toBe('usual');
      expect((catalogue('cards') as O).usual).toContain('{"block":"tile-1","size":"m"},"usual"');
    });
  });
  it('draws a design in place of Home on the grid Home has: three columns at 1440, said once', () => {
    // No two own tiles of size m follow each other.
    const single = shop((d) => { dash(d).slots.cards = [{ block: 'tile-1', size: 'm' }, { block: 'tile-3', size: 's' }, { block: 'tile-4', size: 's' }, { block: 'tile-2', size: 'm' }]; });
    const r = draft({ document: single, place: 'home' }) as O;
    expect(r.views['1920']).toEqual((outline(single) as O).views['1440']);
    expect(r.views['1440']).not.toEqual(r.views['1920']);
    expect(r.notes.filter((n: string) => n.includes('at 1440'))).toEqual([expect.stringContaining('3 columns')]);
  });
  it('gives Home four columns at 1440 too where two own tiles stand side by side', () => {
    const r = draft({ document: SHOP, place: 'home' }) as O;
    expect(r.views['1440']).toEqual(r.views['1920']);
    expect(r.views['1920']).toEqual((outline(SHOP) as O).views['1440']);
    expect(r.notes.filter((n: string) => n.includes('Home has 3 columns'))).toEqual([]);
    // Also where the design asks for three, at Home and on a page of its own: a whole row then fills all four.
    const three = shop((d) => { Object.assign(dash(d), { columns: 3 }); dash(d).slots.cards[3].size = 'full'; });
    for (const place of ['home', 'beside']) expect((draft({ document: three, place }) as O).notes.some((n: string) => /tile-4 leaves/.test(n)), place).toBe(false);
  });
  it('gives examples that are short and mean the whole ones', () => {
    for (const e of dashboardExamples()) expect(completeDocument(shorten(e.doc))).toEqual(e.doc);
    for (const e of examples('my shop').examples as O[]) expect(check(e.document).ok).toBe(true);
    expect((examples('processor and memory of my computers').examples as O[])[0]!.wish).toContain('Processor');
    expect((examples('for my mother, big letters').examples as O[])[0]).toMatchObject({ place: 'home' });
    // The one for Home is a new Home, and is told what that means.
    for (const e of dashboardExamples()) {
      const r = draft({ document: shorten(e.doc), place: e.place }) as O;
      expect(r.ok, e.id).toBe(true);
      expect(r.warnings.map((w: O) => w.path), e.id).toEqual(e.place === 'home' ? ['home'] : []);
    }
  });
  it('finds the example with the largest letters for a screen on a wall, whatever it is called', () => {
    for (const wish of ['a wall screen', 'for the TV in our lobby', 'office screen', 'readable from ten metres away']) {
      expect((examples(wish).examples as O[])[0], wish).toMatchObject({ place: 'screen', document: { look: { type: { scale: 1.25 } } } });
    }
    // Its form is what it shows: an ordinary wish never gets a page without the menu for a word of its contents.
    for (const wish of ['a small workshop, repairs of today', 'people inside and free lockers of my gym', 'open tickets', 'monitor my servers', 'water temperature of my aquarium']) {
      expect((examples(wish).examples as O[]).map((e) => e.place), wish).not.toContain('screen');
    }
    // An example shows no agent what it is then told to look at.
    const w = dashboardExamples().find((e) => e.place === 'screen')!;
    expect((draft({ document: w.doc, place: w.place }) as O).notes).toEqual([]);
  });
  it('has a catalogue whose every id and example is real', () => {
    for (const p of PARTS) expect(catalogue(p)).toMatchObject({ cv: CURRENT.cv, part: p });
    for (const id of Object.keys(CARDS)) expect(blockIds(CURRENT).has(id), id).toBe(true);
    for (const part of ['nav', 'frame', 'look'] as const) expect(check({ name: 'E', reason: 'r', ...((catalogue(part) as O).example) })).toMatchObject({ ok: true });
    // The names before still work, and nothing hides where the size of the letters is.
    for (const name of ['colours', 'colors']) expect(catalogue(name)).toEqual(catalogue('look'));
    expect(catalogue('menu')).toEqual(catalogue('nav'));
    for (const r of [catalogue(), catalogue('letters')] as O[]) expect(r.holds.look).toContain('letters');
    // Letters, corners, spacing and depth by their values, each one the reader takes.
    const { shapes } = catalogue('look') as O;
    const looks: O[] = [
      ...shapes.type.head.map((head: string) => ({ type: { head } })), ...shapes.type.text.map((text: string) => ({ type: { text } })), ...shapes.type.scale.map((scale: number) => ({ type: { scale } })),
      ...shapes.spacing.map((spacing: string) => ({ spacing })), ...shapes.depth.map((depth: string) => ({ depth })), ...shapes.shape.corner.map((corner: string) => ({ shape: { corner } })), ...shapes.shape.lineWeight.map((lineWeight: number) => ({ shape: { lineWeight } })),
    ];
    for (const look of looks) expect(check({ name: 'E', reason: 'r', look }), JSON.stringify(look)).toMatchObject({ ok: true });
    expect(check({ name: 'E', reason: 'r', nav: { groups: [{ entries: [{ id: 'home' }, { id: 'mail', label: { text: { de: 'Briefe' } } }] }] } })).toMatchObject({ ok: true });
    const own = [{ id: 'own-1', says: 'a', shape: 'values' }, { id: 'own-2', says: 'b', shape: 'computer' }, { id: 'own-3', says: 'c', shape: 'page' }, { id: 'own-4', says: 'd', shape: 'computer' }];
    for (const item of (catalogue('tiles') as O).items) {
      const read = JSON.stringify(item.example);
      const doc = { name: 'E', reason: 'r', tiles: [item.example], own: own.filter((o) => read.includes(o.id)), layout: { pages: { home: { views: { main: { dashboard: { slots: { cards: [{ block: 'tile-1', size: item.sizes[0] }] } } } } } } } };
      expect(check(doc as Json), item.id).toMatchObject({ ok: true });
    }
    expect(catalogue('letters')).toMatchObject({ ok: false, faults: [{ path: 'part', allowed: [...PARTS] }] });
  });
  it('answers a wrong question with what is allowed', () => {
    expect(answer({ action: 'draw' })).toMatchObject({ ok: false, faults: [{ path: 'action' }] });
    expect(answer({ action: 'check' })).toMatchObject({ ok: false, faults: [{ path: 'document' }] });
    expect(answer({ action: 'patch', document: SHOP, changes: [{ place: 'tile-1', size: 'l' }] })).toMatchObject({ ok: true });
    expect(answer({ action: 'draft', document: SHOP })).toMatchObject({ ok: true, unconnected: ['own-1', 'own-2'] });
    expect(answer({ action: 'draft', before: { document: SHOP }, changes: [{ place: 'tile-1', size: 'l' }] })).toMatchObject({ ok: true });
    expect(answer({ action: 'picture' })).toMatchObject({ ok: false });
  });
});
