// Real-reader tests: the designer's gate is the v3 reader in proposal mode (designer/v3adapter.ts read). Every TEXT_REFUSAL_CASES vector is planted into every text site the real contract has (found
// by walking it, so a new text node fails here until it is planted), bare and inside a sentence; every refusal code a
// proposal can get is planted once and must come back with a repair line of its own (codes.ts), never the generic one.
import { describe, expect, it } from 'vitest';
import { themeText } from '../schema';
import { CURRENT, LOCALES, requiredBlocks } from '../v3/catalogue';
import { DOCUMENT_CONTRACT } from '../v3/contract';
import { buildFull, buildSimple } from '../v3/documents';
import { readReadyMade } from '../v3/read';
import { hintFor, REPAIR_HINTS } from './codes';
import { walk } from './contract';
import { repairLine } from './loop';
import { renderContract } from './contractPrompt';
import { designerContract, read, TEXT_REFUSAL_CASES, toDesignerNode } from './v3adapter';
import { readGate } from './wiring.live';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const FULL = buildFull() as O;
const SIMPLE = buildSimple() as O;
const locales = (en: string, other = ''): O => Object.fromEntries(LOCALES.map((l) => [l, l === 'en' ? en : l === 'ja' ? other : '']));
const readOf = (d: O) => read(JSON.stringify(d));

/** Every text site of a proposal: where the contract has a text node, as a setter on a valid document, with that
 *  node's length cap. Group and entry labels take the {text: {locale: …}} branch of Label; `en` and one other locale. */
interface Site { name: string; max: number; plant(d: O, s: string): void }
/** Puts one tile on Home, with own data `own-1` when it reads some. */
function tiled(d: O, does: O, title = 'Mine', says = ''): void {
  d.layout.pages.home.views.main.dashboard.slots.cards.push({ block: 'home.tile-1', size: 'default', params: 'default' });
  d.tiles = [{ id: 'tile-1', title, ...does }];
  d.own = says ? [{ id: 'own-1', says, shape: 'values', every: 'default' }] : [];
}
const value = (field = 'sales') => ({ from: 'own-1', field });
const note = (text = 'Hello') => ({ note: { text } });
const table = (head: string) => ({ table: { rows: value('orders'), columns: [{ head, field: 'id', as: 'text', unit: '' }], show: 5 } });
const TILE_SITES: readonly Site[] = [
  { name: 'tile title', max: 40, plant: (d, s) => tiled(d, note(), s) },
  { name: 'tile note', max: 400, plant: (d, s) => tiled(d, note(s)) },
  { name: 'tile link name', max: 40, plant: (d, s) => tiled(d, { links: { links: [{ name: s, to: { open: 'mail' } }] } }) },
  { name: 'tile column head', max: 40, plant: (d, s) => tiled(d, table(s), 'Mine', 'Orders') },
  { name: 'tile series name', max: 40, plant: (d, s) => tiled(d, { chart: { form: 'line', series: [{ name: s, reads: value() }], labels: 'none', as: 'default', unit: '' } }, 'Mine', 'Sales') },
  { name: 'tile computer name', max: 40, plant: (d, s) => { tiled(d, { computers: { rows: [{ name: s, computer: 'own-1' }], reads: ['state'] } }, 'Mine', 'Sales'); d.own[0].shape = 'computer'; } },
  { name: 'own data', max: 80, plant: (d, s) => tiled(d, { state: { reads: value(), says: 'none' } }, 'Mine', s) },
];
/** The texts of a tile that are no words: a unit, the name of a field, an address. Each has a rule of its own beside. */
const NAME_SITES: readonly Site[] = [
  { name: 'unit', max: 12, plant: (d, s) => tiled(d, { number: { reads: value(), as: 'number', unit: s, before: 'none', better: 'none', line: 'none' } }, 'Mine', 'Sales') },
  { name: 'field', max: 60, plant: (d, s) => tiled(d, { state: { reads: value(s), says: 'none' } }, 'Mine', 'Sales') },
  { name: 'web address', max: 200, plant: (d, s) => tiled(d, { links: { links: [{ name: 'Shop', to: { web: s } }] } }) },
];
const SITES: readonly Site[] = [
  ...TILE_SITES,
  { name: 'name', max: 32, plant: (d, s) => { d.name = s; } },
  { name: 'reason', max: 200, plant: (d, s) => { d.reason = s; } },
  { name: 'group label (en)', max: 40, plant: (d, s) => { d.nav.groups[0].label = { text: locales(s) }; } },
  { name: 'group label (ja)', max: 40, plant: (d, s) => { d.nav.groups[0].label = { text: locales('Work', s) }; } },
  { name: 'entry label (en)', max: 40, plant: (d, s) => { d.nav.groups[0].entries[0].label = { text: locales(s) }; } },
];

describe('the text sites cover every text node of the real contract', () => {
  it('the contract has exactly these text nodes: name, reason, the label text of groups and entries, and those of the tiles', () => {
    const texts: string[] = [];
    walk(toDesignerNode(DOCUMENT_CONTRACT), (n, p) => { if (n.kind === 'text') texts.push(`${p}:${n.maxLen}`); });
    expect(texts.map((t) => t.replace(/\/\|\d+/g, ''))).toEqual([
      '/name:32',
      '/reason:200',
      '/nav/groups/[]/label/text/{}:40',
      '/nav/groups/[]/entries/[]/label/text/{}:40',
      // One title for each kind of tile, before that kind's own texts.
      ...Object.entries({
        number: ['reads/field:60', 'unit:12', 'before/field:60', 'line/field:60'],
        meter: ['reads/field:60', 'unit:12', 'most/field:60'],
        chart: ['series/[]/name:40', 'series/[]/reads/field:60', 'labels/field:60', 'unit:12'],
        table: ['rows/field:60', 'columns/[]/head:40', 'columns/[]/field:60', 'columns/[]/unit:12'],
        list: ['rows/field:60', 'rows/name:60', 'rows/small:60', 'rows/state:60', 'rows/link:60'],
        computers: ['rows/[]/name:40'],
        state: ['reads/field:60', 'says/field:60'],
        note: ['text:400'],
        links: ['links/[]/name:40', 'links/[]/to/web:200'],
        frame: [],
        actions: [],
      }).flatMap(([kind, its]) => ['/tiles/[]/title:40', ...its.map((t) => `/tiles/[]/${kind}/${t}`)]),
      '/own/[]/says:80',
    ]);
  });
  it('no refused vector passes as a unit, a field or a web address of a tile either; an ordinary one does', () => {
    for (const [site, good] of [[NAME_SITES[0]!, 'km'], [NAME_SITES[1]!, 'week.sales'], [NAME_SITES[2]!, 'shop.example.com/orders']] as const) {
      const ordinary = clone(FULL);
      site.plant(ordinary, good);
      expect(readOf(ordinary), site.name).toMatchObject({ ok: true });
      for (const v of TEXT_REFUSAL_CASES.refused) {
        const d = clone(FULL);
        site.plant(d, v);
        expect(readOf(d).ok, `${site.name}: ${JSON.stringify(v)}`).toBe(false);
      }
    }
  });
  it('every site is a valid document with an ordinary text', () => {
    for (const site of SITES) {
      const d = clone(FULL);
      site.plant(d, 'Calm');
      expect(readOf(d).ok, site.name).toBe(true);
    }
  });
});

describe('plants: every refused vector at every site, bare and in a sentence', () => {
  for (const site of SITES) {
    it(`${site.name}: refused (code:* when it is otherwise a valid text there)`, () => {
      for (const v of TEXT_REFUSAL_CASES.refused) {
        for (const s of [v, `Mine ${v} here`]) {
          const d = clone(FULL);
          site.plant(d, s);
          const r = readOf(d);
          expect(r.ok, `${site.name}: ${JSON.stringify(s)}`).toBe(false);
          if (r.ok) continue;
          if (themeText(s, site.max) !== null) expect(r.code, `${site.name}: ${JSON.stringify(s)}`).toMatch(/^code:(markup|scheme|css)$/);
          else expect(r.code, `${site.name}: ${JSON.stringify(s)}`).toBe('text');
        }
      }
    });
  }
  it('there are 38 refused and 36 accepted vectors', () => {
    expect(TEXT_REFUSAL_CASES.refused.length).toBe(38);
    expect(TEXT_REFUSAL_CASES.accepted.length).toBe(36);
  });
});

describe('positives: every accepted vector reads cleanly at every site where it is a valid text', () => {
  for (const site of SITES) {
    it(site.name, () => {
      let planted = 0;
      for (const s of TEXT_REFUSAL_CASES.accepted) {
        if (themeText(s, site.max) === null) continue;
        planted++;
        const d = clone(FULL);
        site.plant(d, s);
        const r = readOf(d);
        expect(r.ok, `${site.name}: ${JSON.stringify(s)} ${r.ok ? '' : `${r.code} at ${r.path}`}`).toBe(true);
      }
      expect(planted).toBeGreaterThan(30);
    });
  }
});

/** One plant per refusal code a proposal can get from the reader (and `word` from the gate). */
function plants(): Record<string, { doc: O | string; code: string }> {
  const shape = clone(FULL);
  shape.layout.extra = 1;
  const version = { ...clone(FULL), v: 2 };
  const en = clone(FULL);
  en.nav.more = 'sideways';
  const look = clone(FULL);
  look.look = { colours: { light: {}, dark: {} }, shape: { corner: 'round', radius: 6, lineWeight: 1.5 }, type: { scale: 1.1, head: 'oxanium', text: 'geist' }, spacing: 'roomy', motion: 'calm', depth: 'soft', chrome: { navPick: 'solid', headerGround: 'ground' } };
  for (const r of ['ground', 'sidebar', 'card', 'raised', 'fill', 'ink', 'muted', 'line', 'accent', 'onAccent', 'link', 'ok']) {
    look.look.colours.light[r] = '#f0f0f0';
    look.look.colours.dark[r] = '#101418';
  }
  const badColour = clone(look);
  badColour.look.colours.light.ink = 'red';
  const range = clone(look);
  range.look.shape.radius = 999;
  const text = { ...clone(FULL), name: '' };
  const count = clone(FULL);
  count.nav.tabs = CURRENT.destinationIds.slice(0, 6);
  const id = clone(FULL);
  id.nav.groups[0].entries[0].id = 'nope';
  const place = clone(FULL);
  place.layout.pages.programs.views.running.main.slots.list.push({ block: 'programs.apps-list', size: 'default', params: 'default' });
  const duplicate = clone(FULL);
  const c = duplicate.layout.pages.computers.views.computers.table.slots;
  c.stats.push(clone(c.stats[0]));
  const size = clone(FULL);
  const header = size.layout.pages.home.views.main.dashboard.slots.header;
  header[0].size = 'xs';
  const shell = clone(FULL);
  shell.layout.shell.tiers.desktop.areas = [['notice', 'notice', 'notice'], ['side', 'top', 'top'], ['side', 'line', 'line'], ['side', 'dock', 'dock']];
  const account = clone(FULL);
  account.nav.groups = account.nav.groups.map((g: O) => ({ ...g, entries: g.entries.filter((e: O) => e.id !== 'account') })).filter((g: O) => g.entries.length > 0);
  for (const t of ['phone', 'tablet', 'desktop', 'wide']) {
    const tier = account.layout.shell.tiers[t];
    if (tier && typeof tier === 'object') tier.topbar = tier.topbar.filter((z: string) => z !== 'account');
  }
  // A required Home state block (home.loading) left out of the dashboard it sits in.
  const required = clone(FULL);
  for (const view of Object.values(required.layout.pages.home.views as O))
    for (const tpl of Object.values(view as O))
      for (const [slot, list] of Object.entries((tpl as O).slots as O)) (tpl as O).slots[slot] = (list as O[]).filter((x) => x.block !== 'home.loading');
  return {
    shape: { doc: shape, code: 'shape' },
    version: { doc: version, code: 'version' },
    enum: { doc: en, code: 'enum' },
    colour: { doc: badColour, code: 'colour' },
    range: { doc: range, code: 'range' },
    text: { doc: text, code: 'text' },
    count: { doc: count, code: 'count' },
    id: { doc: id, code: 'id' },
    place: { doc: place, code: 'place' },
    duplicate: { doc: duplicate, code: 'duplicate' },
    size: { doc: size, code: 'size' },
    shell: { doc: shell, code: 'shell' },
    'account-reach': { doc: account, code: 'account-reach' },
    required: { doc: required, code: 'required' },
    'code:markup': { doc: { ...clone(FULL), name: '<b>x</b>' }, code: 'code:markup' },
    'code:scheme': { doc: { ...clone(FULL), name: 'see https://x' }, code: 'code:scheme' },
    'code:css': { doc: { ...clone(FULL), name: 'url(x)' }, code: 'code:css' },
    'text:syntax': { doc: '{"v":3,', code: 'text:syntax' },
    'text:too-big': { doc: JSON.stringify({ ...clone(FULL), reason: 'x', pad: 'y'.repeat(40000) }), code: 'text:too-big' },
  };
}

describe('every refusal code: planted, refused with that code, and given its own repair line', () => {
  for (const [name, p] of Object.entries(plants())) {
    it(name, () => {
      const r = read(typeof p.doc === 'string' ? p.doc : JSON.stringify(p.doc));
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.code).toBe(p.code);
      expect(Object.prototype.hasOwnProperty.call(REPAIR_HINTS, r.code)).toBe(true);
      const line = repairLine(r.code, r.path);
      expect(line).toContain(`refused: ${r.code} at `);
      expect(line).toContain(hintFor(r.code));
    });
  }
  it('account-word is a ready-made-document code: a proposal may follow the account, a ready-made document may not', () => {
    const follows = { ...clone(FULL), look: 'account' };
    expect(read(JSON.stringify(follows)).ok).toBe(true);
    expect(readReadyMade(JSON.stringify(follows))).toMatchObject({ ok: false, code: 'account-word', path: '/look' });
    expect(repairLine('account-word', '/look')).toContain(hintFor('account-word'));
  });
  it('required: Home’s states, every page header, and the program and computer notices', () => {
    expect(requiredBlocks(CURRENT).map((b) => b.id).sort()).toEqual([
      'computers.detail-header', 'computers.detail-notice', 'computers.header',
      'home.empty-realm', 'home.error', 'home.header', 'home.held-setup', 'home.loading', 'home.setup', 'home.setup-error',
      'programs.header', 'programs.program-header', 'programs.program-problem', 'programs.program-wait',
    ]);
  });
  it('required: the prompt marks exactly the required blocks', () => {
    const lines = renderContract(designerContract()).split('\n').filter((l) => /^ {2}[a-z-]+\.[a-z-]+: page /.test(l));
    const marked = lines.filter((l) => l.includes('REQUIRED')).map((l) => l.trim().split(':')[0]).sort();
    expect(marked).toEqual(requiredBlocks(CURRENT).map((b) => b.id).sort());
  });
  it('word: the gate after the reader', () => {
    const r = readGate(JSON.stringify({ ...clone(SIMPLE), name: 'Anthropic dusk' }));
    expect(r).toEqual({ ok: false, code: 'word', path: '/name' });
    expect(repairLine('word', '/name')).toContain(hintFor('word'));
  });
});

describe('ids: an unknown id of each catalogue list is refused with code id at its path', () => {
  it('destination, tab, label key, icon, block', () => {
    const dest = clone(FULL);
    dest.nav.groups[0].entries[0].id = 'nope';
    expect(readOf(dest)).toEqual({ ok: false, code: 'id', path: '/nav/groups/0/entries/0/id' });
    const tab = clone(FULL);
    tab.nav.tabs = ['nope'];
    expect(readOf(tab)).toMatchObject({ ok: false, code: 'id' });
    const key = clone(FULL);
    key.nav.groups[0].label = { key: 'nope.key' };
    expect(readOf(key)).toMatchObject({ ok: false, code: 'id' });
    const icon = clone(FULL);
    icon.nav.groups[0].entries[0].icon = 'nope-icon';
    expect(readOf(icon)).toMatchObject({ ok: false, code: 'id' });
    const block = clone(FULL);
    block.layout.pages.home.views.main.dashboard.slots.cards.push({ block: 'home.ghost', size: 'default', params: 'default' });
    expect(readOf(block)).toMatchObject({ ok: false, code: 'id' });
  });
});

describe('own keys only (walk.ts reads with Object.hasOwn)', () => {
  // A key that names an Object.prototype member is an extra key like any other: refused with `shape` at its own path,
  // at the root and in layout. The reserved names (__proto__, constructor, prototype) are refused earlier, on the reply
  // text itself (text:reserved-key), before any walk.
  for (const name of ['toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf']) {
    it(`"${name}" as an extra key is refused with shape at its path`, () => {
      const root = clone(FULL);
      root[name] = 'x';
      expect(readOf(root)).toEqual({ ok: false, code: 'shape', path: `/${name}` });
      const layout = clone(FULL);
      layout.layout[name] = 'default';
      expect(readOf(layout)).toEqual({ ok: false, code: 'shape', path: `/layout/${name}` });
    });
  }
  for (const name of ['__proto__', 'constructor', 'prototype']) {
    it(`a "${name}" key in the reply text is refused as reserved, with its own repair line, and never merged`, () => {
      const text = JSON.stringify(clone(FULL)).replace(/^\{/, `{"${name}":{"polluted":1},`);
      expect(read(text)).toMatchObject({ ok: false, code: 'text:reserved-key' });
      const deep = JSON.stringify(clone(FULL)).replace('"layout":{', `"layout":{"${name}":{"polluted":1},`);
      expect(read(deep)).toMatchObject({ ok: false, code: 'text:reserved-key' });
      expect(({} as O).polluted).toBeUndefined();
      expect(repairLine('text:reserved-key', '')).not.toBe(repairLine('nope-code', ''));
    });
  }
});
