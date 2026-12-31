// The v3 reader, pipeline, arrangement shape, route precedence, FULL/SIMPLE, conform and sizes. Test names say what
// each test checks.
//
// Two paths, so the tests also run in a read-only vendored copy:
//   default             reads only: imports the COMMITTED catalogue.gen.json (through catalogue.ts) and reads
//                       ../corpus/documents.json; sizes are computed in memory and asserted; nothing is written.
//   U0_WRITE_OUT=1      also WRITES the size record sizes.out.json beside this file (informational, nothing reads it
//                       back). Regenerating catalogue.gen.json is measure.test.ts's U0_WRITE_OUT=1 path.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readSeeds } from '../schema';
import { blockIds, blockOf, CURRENT, knownBlocksAsCurrent, LOCALES, PAGE_SPECS, requiredBlocks, SHIPPED, TEMPLATES } from './catalogue';
import { CV1, WITH_CV1 } from './cv1.fixture';
import { contractDefs, DOCUMENT_CONTRACT, documentContract, nodeKinds, SENTINELS, TEXT_LIMITS_V3, type ContractNode } from './contract';
import { buildFull, buildSimple } from './documents';
import { everyNode, promptSizes } from './prompt';
import { canonicalSize, canonicalText, conform, CONFORM_CODES, normalize, preview, readProposal, readReadyMade, readStored, resolve, shellFor, type Normalized, type ReadV3, type Served } from './read';
import { applyChange, consumeKey, shownScreen, shownView, writeView, type RouteIn } from './route';
import { documentFromV1 } from './seeds';
import { V3_CODES, walkRoot, type Skipped } from './walk';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T; // no shared subtrees (FULL shares its ROWS array)
const bytes = (v: unknown) => Buffer.byteLength(typeof v === 'string' ? v : JSON.stringify(v), 'utf8');
const FULL = buildFull() as O;
const SIMPLE = buildSimple() as O;
const OUT: Record<string, unknown> = {};
function ok(r: ReadV3) {
  if (!r.ok) throw new Error(`refused ${r.code} at ${r.path}`);
  return r as Extract<ReadV3, { ok: true }> & { value: O; canonical: O };
}
const ALL_SERVED: Served = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: blockIds(CURRENT) };
const NF = normalize(FULL, CURRENT.cv) as O;
// A cv 1 document is read with the cv 1 fixture handed in (what ships knows cv 2 and 3: see "cv 2 and 3 ship").
const setFor = (o: O) => (o.cv === 1 ? WITH_CV1 : SHIPPED);
const P = (o: O) => readProposal(JSON.stringify(o), setFor(o));
const S = (o: O) => readStored(JSON.stringify(o), setFor(o));
const accountGroup = (d: O) => d.nav.groups.findIndex((g: O) => g.entries.some((e: O) => e.id === 'account'));
const cv1Doc = (): O => clone(buildFull(CV1)) as O;
const withoutLegacyTip = (d: O): O => {
  const dash = d.layout.pages.home.views.main.dashboard.slots;
  dash.cards = dash.cards.filter((x: O) => x.block !== 'home.legacy-tip');
  return d;
};

describe('contract', () => {
  it('uses exactly the 11 node kinds', () => {
    expect([...nodeKinds(DOCUMENT_CONTRACT)].sort()).toEqual(['choice', 'colour', 'const', 'enum', 'idlist', 'json', 'list', 'map', 'object', 'range', 'text']);
  });
  it('node attributes: enum/idlist id, enum place, text allowEmpty, list unique', () => {
    const all = everyNode(DOCUMENT_CONTRACT);
    const blockEnums = all.filter((n): n is Extract<ContractNode, { kind: 'enum' }> => n.kind === 'enum' && n.id === 'block');
    expect(new Set(blockEnums.map((n) => n.place))).toEqual(new Set(Object.keys(PAGE_SPECS)));
    for (const n of blockEnums) expect(n.values).toEqual(CURRENT.blocksByPage[n.place!]!.map((b) => b.id));
    expect(all.some((n) => n.kind === 'idlist' && n.id === 'destination')).toBe(true);
    expect(new Set(all.filter((n) => n.kind === 'enum' && n.id).map((n) => (n as { id: string }).id))).toEqual(new Set(['destination', 'labelKey', 'icon', 'block', 'source']));
    const texts = all.filter((n): n is Extract<ContractNode, { kind: 'text' }> => n.kind === 'text');
    expect([...new Set(texts.map((t) => `${t.max}:${t.allowEmpty}`))].sort()).toEqual(['12:true', '200:false', '32:false', '400:false', '40:false', '40:true', '60:false', '80:false']);
    expect(new Set(all.filter((n) => n.kind === 'list' && n.unique).map((n) => (n as { unique: string }).unique))).toEqual(new Set(['id', 'block', '=']));
  });
  it('named shared subtrees: one node per name, the names stable', () => {
    const defs = contractDefs(DOCUMENT_CONTRACT);
    expect([...defs.keys()].sort()).toEqual(
      [
        'Colours', 'Label', 'LabelOrDefault', 'Track', 'Areas', 'Tracks', 'Tier', 'StatePatch',
        'OwnField', 'OwnFieldOrNone', 'FieldOrNone', 'PercentOrNone', 'NumberSource', 'StateSource',
        ...Object.keys(PAGE_SPECS).flatMap((p) => [`Placement.${p}`, `Slot.${p}`]),
        'Template.home.dashboard', 'Template.programs.list-detail+detail:detail', 'Template.programs.list-detail+detail:hand', 'Template.programs.detail',
        'Template.computers.table', 'Template.computers.list-detail+detail:detail', 'Template.computers.detail',
      ].sort(),
    );
    const uses = new Map<string, number>();
    for (const n of everyNode(DOCUMENT_CONTRACT)) if (n.def) uses.set(n.def, (uses.get(n.def) ?? 0) + 1);
    expect(uses.get('Tier')).toBe(3);
    expect(uses.get('Template.home.dashboard')).toBe(2);
    expect(uses.get('Template.computers.table')).toBe(3);
  });
  it('the sentinels are a closed set: "default", "account", "inherit"; "none" and [] are ordinary values', () => {
    expect(SENTINELS).toEqual(['default', 'account', 'inherit']);
    const consts = new Set(everyNode(DOCUMENT_CONTRACT).filter((n) => n.kind === 'choice').flatMap((n) => (n as { options: readonly ContractNode[] }).options.filter((o) => o.kind === 'const').map((o) => (o as { value: unknown }).value)));
    for (const v of consts) expect(['default', 'account', 'inherit', 'fr', '0', 'auto', 'none']).toContain(v);
    const d = clone(FULL);
    d.nav.more = 'none';
    d.nav.marks = { bots: 'none', counts: 'none' };
    d.layout.pages.computers.views.computers.table.slots.stats = [];
    expect(ok(P(d)).canonical.nav.more).toBe('none');
  });
});

describe('FULL and SIMPLE are v3 documents', () => {
  for (const [name, doc] of [['FULL', FULL], ['SIMPLE', SIMPLE]] as const) {
    it(`${name} reads in every entry and normalizes to the same value`, () => {
      const p = ok(P(doc));
      const s = ok(S(doc));
      const r = ok(readReadyMade(JSON.stringify(doc)));
      expect(p.value).toEqual(normalize(doc, CURRENT.cv));
      expect(s.value).toEqual(p.value);
      expect(r.value).toEqual(p.value);
      expect(s.skipped).toEqual([]);
      expect(p.canonical).toEqual(doc);
      OUT[`${name}.bytes`] = bytes(doc);
    });
  }
  it('FULL normalizes to itself but for its inherited tier', () => {
    const want = clone(FULL);
    want.layout.shell.tiers.wide = clone(FULL.layout.shell.tiers.desktop);
    expect(NF).toEqual(want);
  });
  it('SIMPLE: shell id -> grid, pages "default" -> FULL', () => {
    const n = normalize(SIMPLE, CURRENT.cv) as O;
    // Folded on a tablet as in Full: open, the sidebar leaves the AI panel under its own minimum there.
    expect(n.layout.shell.tiers.tablet.railDefault).toBe('collapsed');
    expect(n.layout.shell).toEqual(NF.layout.shell);
    expect(n.layout.pages.home.views.main.dashboard.slots.cards.map((c: O) => c.block)).toEqual([
      'home.install', 'home.w-computers-your-computer', 'home.w-bots-bots', 'home.w-mail-mail', 'home.url-widgets',
    ]);
    expect(n.layout.pages.computers).toEqual(FULL.layout.pages.computers);
    expect(n.layout.pages.home.views.main.setup).toEqual(FULL.layout.pages.home.views.main.setup);
  });
  it('a ready-made document never says "account" (code account-word)', () => {
    for (const key of ['look', 'nav', 'layout']) expect(readReadyMade(JSON.stringify({ ...SIMPLE, [key]: 'account' }))).toEqual({ ok: false, code: 'account-word', path: `/${key}` });
    expect(S({ ...SIMPLE, nav: 'account' }).ok).toBe(true);
  });
});

describe('unknown ids: proposal refuses, stored skips', () => {
  it('nav entry id', () => {
    const d = clone(FULL);
    d.nav.groups[0].entries[1].id = 'nope';
    expect(P(d)).toEqual({ ok: false, code: 'id', path: '/nav/groups/0/entries/1/id' });
    const s = ok(S(d));
    expect(s.skipped).toEqual([{ id: 'nope', path: '/nav/groups/0/entries/1/id', why: 'id' }]);
    expect(s.value.nav.groups[0].entries.length).toBe(FULL.nav.groups[0].entries.length - 1);
  });
  it('nav icon falls back to "default" in stored mode', () => {
    const d = clone(FULL);
    d.nav.groups[0].entries[0].icon = 'no-such-icon';
    expect(P(d)).toMatchObject({ ok: false, code: 'id', path: '/nav/groups/0/entries/0/icon' });
    expect(ok(S(d)).value.nav.groups[0].entries[0].icon).toBe('default');
  });
  it('an unknown group label key drops only the label; the group keeps its entries and draws NO heading', () => {
    const d = clone(FULL);
    d.nav.groups[1].label = { key: 'shell:no-such-key' };
    expect(P(d)).toEqual({ ok: false, code: 'id', path: '/nav/groups/1/label/key' });
    const s = ok(S(d));
    expect(s.value.nav.groups[1].label).toBe('default');
    expect(s.value.nav.groups[1].entries).toEqual(FULL.nav.groups[1].entries);
    expect(s.skipped).toEqual([{ id: 'shell:no-such-key', path: '/nav/groups/1/label/key', why: 'id' }]);
    const r = resolve(s.value, NF, ALL_SERVED, CURRENT, 'desktop', {});
    expect((r.nav.groups as O[])[1]!.heading).toBeNull();
    expect((r.nav.groups as O[])[1]!.entries.length).toBe(FULL.nav.groups[1].entries.length);
    expect((r.nav.groups as O[])[0]!.heading).toEqual(FULL.nav.groups[0].label);
  });
  it('block: unknown -> id; known elsewhere -> place; twice -> duplicate', () => {
    const d = clone(FULL);
    d.layout.pages.home.views.main.dashboard.slots.cards.push({ block: 'home.ghost', size: 'default', params: 'default' });
    expect(P(d)).toMatchObject({ ok: false, code: 'id' });
    const d2 = clone(FULL);
    d2.layout.pages.programs.views.running.main.slots.list.push({ block: 'programs.apps-list', size: 'default', params: 'default' });
    expect(P(d2)).toEqual({ ok: false, code: 'place', path: '/layout/pages/programs/views/running/main/slots/list/1/block' });
    expect(ok(S(d2)).skipped[0]).toMatchObject({ id: 'programs.apps-list', why: 'place' });
    const d3 = clone(FULL);
    d3.layout.pages.programs.views.running.main.nested.detail.slots.main.push({ block: 'programs.program-header', size: 'default', params: 'default' });
    expect(P(d3)).toMatchObject({ ok: false, code: 'place' });
    const d4 = clone(FULL);
    const c = d4.layout.pages.computers.views.computers.table.slots;
    c.stats.push(clone(c.stats[0]));
    expect(P(d4)).toMatchObject({ ok: false, code: 'duplicate' });
  });
});

describe('data, not code, in every text node (both modes)', () => {
  it('label text per locale', () => {
    const d = clone(FULL);
    d.nav.groups[0].label = { text: Object.fromEntries(LOCALES.map((l) => [l, ''])) };
    expect(ok(P(d))).toBeTruthy();
    d.nav.groups[0].label.text.ja = 'ｊａｖａｓｃｒｉｐｔ：x';
    expect(P(d)).toEqual({ ok: false, code: 'code:scheme', path: '/nav/groups/0/label/text/ja' });
    expect(S(d)).toEqual({ ok: false, code: 'code:scheme', path: '/nav/groups/0/label/text/ja' });
  });
  it('name and reason', () => {
    expect(P({ ...FULL, name: '<b>x' })).toEqual({ ok: false, code: 'code:markup', path: '/name' });
    expect(P({ ...FULL, reason: 'see https://x' })).toEqual({ ok: false, code: 'code:scheme', path: '/reason' });
    expect(ok(P({ ...FULL, reason: 'Data: usage and/or a{b}' }))).toBeTruthy();
  });
});

describe('pipeline order: source walk, migrate, strict read', () => {
  it('the cv1 fixture uses the old id, the removed block and knows the hero region', () => {
    expect(JSON.stringify(cv1Doc())).toContain('"programs.list"');
    expect(JSON.stringify(cv1Doc())).toContain('"home.legacy-tip"');
    expect(CV1.regionIds).toContain('hero');
  });
  it('stored: the renamed id survives, the removed one is skipped as removed, the new view is FULL', () => {
    const s = ok(S(cv1Doc()));
    expect(s.value.cv).toBe(3);
    expect(s.value.layout.pages.programs.views.running.main.slots.list).toEqual([{ block: 'programs.running-list', size: 'default', params: 'default' }]);
    expect(s.skipped).toEqual([expect.objectContaining({ id: 'home.legacy-tip', why: 'removed' })]);
    expect(s.value.layout.pages.programs.views.ports).toEqual({ main: 'default' });
  });
  it('proposal: the renamed id survives; a removed id is refused', () => {
    expect(ok(P(withoutLegacyTip(cv1Doc()))).value.layout.pages.programs.views.running.main.slots.list[0].block).toBe('programs.running-list');
    expect(P(cv1Doc())).toMatchObject({ ok: false, code: 'id' });
  });
  it('the wrong order (current catalogue first) loses the document or the id', () => {
    const ctx = { mode: 'stored' as const, skipped: [] as Skipped[], knownBlocks: blockIds(CURRENT) };
    expect(() => walkRoot(documentContract(CURRENT), { ...cv1Doc(), cv: 3 }, ctx)).toThrow('shape at /layout/pages/programs/views/ports');
    const d: O = { ...cv1Doc(), cv: 3, tiles: [], own: [] };
    d.layout.pages.programs.views.ports = 'default';
    const ctx2 = { mode: 'stored' as const, skipped: [] as Skipped[], knownBlocks: blockIds(CURRENT) };
    walkRoot(documentContract(CURRENT), d, ctx2);
    expect(ctx2.skipped.map((x) => x.id)).toContain('programs.list');
  });
  it('a block the cv did not know gets its FULL place; a known block left out stays hidden', () => {
    const tabsOf = (v: O) => v.layout.pages.computers.views.computers.item.nested.detail.slots.tabs.map((x: O) => x.block);
    expect(tabsOf(ok(S(cv1Doc())).value)).toEqual(tabsOf(FULL));
    const d = clone(FULL);
    const det = d.layout.pages.computers.views.computers.item.nested.detail.slots;
    det.tabs = det.tabs.filter((x: O) => x.block !== 'computers.tab-run');
    expect(tabsOf(ok(S(d)).value)).not.toContain('computers.tab-run');
  });
  it('a cv1 document that left out programs.list keeps programs.running-list hidden after the rename (both modes)', () => {
    expect(knownBlocksAsCurrent(1, WITH_CV1).has('programs.running-list')).toBe(true);
    expect(knownBlocksAsCurrent(1, WITH_CV1).has('programs.list')).toBe(false);
    expect(knownBlocksAsCurrent(1, WITH_CV1).has('computers.tab-run')).toBe(false);
    const d = withoutLegacyTip(cv1Doc());
    d.layout.pages.programs.views.running.main.slots.list = [];
    for (const r of [P(d), S(d)]) {
      const v = ok(r).value;
      expect(v.layout.pages.programs.views.running.main.slots.list).toEqual([]);
      expect(JSON.stringify(v.layout.pages.programs)).not.toContain('running-list');
    }
  });
  it('"account" is expanded at resolve only, never by normalize', () => {
    const d = { ...clone(SIMPLE), look: 'account', nav: 'account', layout: 'account' };
    const n = ok(S(d)).value;
    expect([n.look, n.nav, n.layout]).toEqual(['account', 'account', 'account']);
    const r = resolve(n, NF, ALL_SERVED, CURRENT, 'phone', {});
    expect(r.look).toEqual(NF.look);
    expect(r.shell).toEqual(NF.layout.shell);
  });
});

describe('reader budget: bounded parse, canonical save size in both modes', () => {
  const bigLabels = (n: number): O => {
    const d = clone(FULL);
    const text = Object.fromEntries(LOCALES.map((l) => [l, 'x'.repeat(40)]));
    let left = n;
    for (const g of d.nav.groups) if (left-- > 0) g.label = { text };
    for (const g of d.nav.groups) for (const e of g.entries) if (left-- > 0) e.label = { text };
    return d;
  };
  it('a proposal whose canonical save would be over 24 KiB is refused in proposal mode too (a 25,570 B save)', () => {
    let n = 0;
    while (bytes(bigLabels(n)) <= TEXT_LIMITS_V3.document + 900 && n < 40) n++;
    expect(n).toBeLessThan(40);
    const d = bigLabels(n);
    const size = bytes(d);
    OUT['budget.overCap.bytes'] = size;
    expect(size).toBeGreaterThan(TEXT_LIMITS_V3.document);
    expect(size).toBeLessThanOrEqual(TEXT_LIMITS_V3.proposal);
    expect(P(d)).toEqual({ ok: false, code: 'text:too-big', path: '' });
    expect(S(d)).toEqual({ ok: false, code: 'text:too-big', path: '' });
    let m = n;
    while (bytes(bigLabels(m)) > TEXT_LIMITS_V3.document) m--;
    const fits = ok(P(bigLabels(m)));
    expect(canonicalSize(fits.canonical)).toBeLessThanOrEqual(TEXT_LIMITS_V3.document);
    OUT['budget.largestFitting.bytes'] = canonicalSize(fits.canonical);
  });
  it('a padded proposal over 24 KiB whose canonical save fits is accepted, and its save reads back in stored mode unchanged', () => {
    const text = JSON.stringify(FULL) + ' '.repeat(TEXT_LIMITS_V3.document + 1000 - bytes(FULL));
    expect(bytes(text)).toBeGreaterThan(TEXT_LIMITS_V3.document);
    expect(bytes(text)).toBeLessThanOrEqual(TEXT_LIMITS_V3.proposal);
    const p = ok(readProposal(text));
    expect(readStored(text)).toEqual({ ok: false, code: 'text:too-big', path: '' });
    const back = ok(readStored(canonicalText(p.canonical)));
    expect(back.canonical).toEqual(p.canonical);
    expect(back.value).toEqual(p.value);
    expect(back.skipped).toEqual([]);
  });
  it('whatever readProposal accepts, readStored reads back from its canonical save (FULL, SIMPLE, cv1, edited)', () => {
    const edited = clone(FULL);
    edited.layout.pages.programs.view = 'apps';
    edited.layout.shell.tiers.tablet.topbar = ['brand', 'palette'];
    for (const d of [FULL, SIMPLE, withoutLegacyTip(cv1Doc()), edited, bigLabels(10)]) {
      const p = ok(P(d));
      const s = ok(readStored(canonicalText(p.canonical)));
      expect(s.canonical).toEqual(p.canonical);
      expect(s.value).toEqual(p.value);
      expect(canonicalSize(p.canonical)).toBe(bytes(canonicalText(p.canonical)));
    }
  });
  it('parse is json.ts scanBounded: reserved and repeated keys, exponents and depth are refused before any walk', () => {
    const t = JSON.stringify(FULL);
    expect(readProposal(t.replace('"name":', '"__proto__":1,"name":'))).toEqual({ ok: false, code: 'text:reserved-key', path: '' });
    expect(readProposal(t.replace('"name":', '"name":"x","name":'))).toEqual({ ok: false, code: 'text:duplicate-key', path: '' });
    expect(readProposal(t.replace('"sidebar-w":240', '"sidebar-w":2.4e2'))).toEqual({ ok: false, code: 'text:exponent', path: '' });
    expect(readProposal(`${'['.repeat(13)}${']'.repeat(13)}`)).toEqual({ ok: false, code: 'text:too-deep', path: '' });
    expect(readProposal(1)).toEqual({ ok: false, code: 'text:not-text', path: '' });
    expect(readStored('x'.repeat(TEXT_LIMITS_V3.document + 1))).toEqual({ ok: false, code: 'text:too-big', path: '' });
  });
});

describe('arrangement: view, detail replace, per-view arrangements, nested addressing', () => {
  it('Programs: Apps default view; Running detail replaces the list and its detail is rearranged; Apps on its own', () => {
    const d = clone(FULL);
    const p = d.layout.pages.programs;
    p.view = 'apps';
    p.views.running.main.detail = 'replace';
    const det = p.views.running.main.nested.detail.slots;
    det.main = det.main.filter((x: O) => x.block === 'programs.program-main');
    det.banner = [{ block: 'programs.program-problem', size: 'default', params: 'default' }];
    det.notice = [{ block: 'programs.program-problem', size: 'default', params: 'default' }];
    expect(P(d)).toMatchObject({ ok: false, code: 'place' }); // program-problem takes main or banner only
    det.notice = [{ block: 'programs.program-wait', size: 'default', params: 'default' }];
    p.views.apps.main.variant = 'fill';
    p.views.ports = 'default';
    const n = ok(P(d)).value;
    expect(n.layout.pages.programs.views.ports).toEqual(FULL.layout.pages.programs.views.ports);
    expect(n.layout.pages.programs.view).toBe('apps');
  });
  it('Programs ports is hand-written: only "default"', () => {
    const d = clone(FULL);
    d.layout.pages.programs.views.ports.main = FULL.layout.pages.programs.views.running.main;
    expect(P(d)).toMatchObject({ ok: false, code: 'enum', path: '/layout/pages/programs/views/ports/main' });
  });
  it('Computers: table and item screens apart; detail tabs reordered with one hidden', () => {
    const d = clone(FULL);
    const c = d.layout.pages.computers.views.computers;
    c.table.slots.stats = [];
    const tabs = c.item.nested.detail.slots.tabs;
    c.item.nested.detail.slots.tabs = [tabs[4], ...tabs.slice(0, 4), ...tabs.slice(5, 9)];
    c.item.detail = 'replace';
    expect(ok(P(d)).value.layout.pages.computers.views.computers.item.nested.detail.slots.tabs[0].block).toBe('computers.tab-desktop');
  });
  it('detail and columns are const "default" where the template has no such switch', () => {
    const d = clone(FULL);
    d.layout.pages.computers.views.computers.table.detail = 'replace';
    expect(P(d)).toMatchObject({ ok: false, code: 'enum', path: '/layout/pages/computers/views/computers/table/detail' });
  });
  it('Home setup and dashboard are separate screens; setup leads with Setup BEFORE Needs you', () => {
    const home = FULL.layout.pages.home.views.main;
    const ids = (l: O[]) => l.map((x) => x.block.replace('home.', ''));
    expect(Object.keys(home)).toEqual(['dashboard', 'setup']);
    expect(ids(home.setup.slots.lead)).toEqual(['setup', 'needs-you', 'welcome']);
    expect(ids(home.setup.slots.cards)).toEqual(['fits']);
  });
  it('the dashboard lead covers the state branches, the setup-error band, both availability bands and EmptyRealm in today\'s order', () => {
    const ids = (l: O[]) => l.map((x) => x.block.replace('home.', ''));
    expect(ids(FULL.layout.pages.home.views.main.dashboard.slots.lead)).toEqual([
      'loading', 'error', 'shared-empty', 'chooser', 'held-setup', 'needs-you', 'setup-error', 'availability-replacing', 'availability-reserved', 'empty-realm', 'start', 'welcome', 'ask',
    ]);
    const d = clone(FULL);
    d.layout.pages.home.views.main.dashboard.slots.lead.unshift({ block: 'home.setup', size: 'default', params: 'default' });
    expect(P(d)).toEqual({ ok: false, code: 'place', path: '/layout/pages/home/views/main/dashboard/slots/lead/0/block' });
  });
  it('item 9: ListDetail\'s pane footer is `detailFooter`; the Apps Inspector is hand-written (const "default")', () => {
    expect(TEMPLATES['list-detail'].slots).toEqual(['header', 'banner', 'list', 'detailFooter', 'faq']);
    const p = FULL.layout.pages.programs.views;
    expect(p.running.main.slots.detailFooter.map((x: O) => x.block)).toEqual(['programs.program-footer']);
    expect(p.apps.main.slots.detailFooter.map((x: O) => x.block)).toEqual(['programs.apps-footer']);
    expect(p.apps.main.nested.detail).toBe('default');
    const d = clone(FULL);
    d.layout.pages.programs.views.apps.main.nested.detail = clone(p.running.main.nested.detail);
    expect(P(d)).toMatchObject({ ok: false, code: 'enum', path: '/layout/pages/programs/views/apps/main/nested/detail' });
  });
});

describe('required Home state blocks (error visibility): moved or resized, never left out', () => {
  const REQ = ['home.loading', 'home.error', 'home.setup-error', 'home.empty-realm'];
  const LEAD = '/layout/pages/home/views/main/dashboard/slots/lead';
  const dash = (d: O) => d.layout.pages.home.views.main.dashboard.slots;
  const without = (id: string): O => {
    const d = clone(FULL);
    dash(d).lead = dash(d).lead.filter((x: O) => x.block !== id);
    return d;
  };
  it('BlockSpec.required marks exactly the headers, the four states, the held setup, the setup panel and the detail notices; it is exported', () => {
    expect(requiredBlocks(CURRENT).map((b) => b.id)).toEqual([
      'home.header', 'home.loading', 'home.error', 'home.held-setup', 'home.setup', 'home.setup-error', 'home.empty-realm',
      'programs.header', 'programs.program-header', 'programs.program-wait', 'programs.program-problem',
      'computers.header', 'computers.detail-header', 'computers.detail-notice',
    ]);
    for (const b of Object.values(CURRENT.blocksByPage).flat().filter((x) => x.slots.includes('header'))) expect(b.required, b.id).toBe(true);
    for (const b of requiredBlocks(CURRENT).filter((x) => REQ.includes(x.id))) expect([b.required, b.slots, b.sizes, b.defaultSlot]).toEqual([true, ['lead', 'cards'], ['m', 'l', 'xl', 'full'], 'lead']);
    for (const id of ['home.held-setup', 'home.setup']) expect([blockOf(CURRENT, id)!.slots, blockOf(CURRENT, id)!.sizes]).toEqual([['lead'], ['full']]);
    expect(blockOf(CURRENT, 'home.chooser')!.required).toBe(false);
  });
  it('the held setup (its Stop tracking) and the setup panel are never left out: proposal refuses, stored puts them back', () => {
    for (const [screen, id] of [['dashboard', 'home.held-setup'], ['setup', 'home.setup']] as const) {
      const d = clone(FULL);
      const lead = d.layout.pages.home.views.main[screen].slots.lead;
      const at = lead.findIndex((x: O) => x.block === id);
      d.layout.pages.home.views.main[screen].slots.lead = lead.filter((x: O) => x.block !== id);
      const path = `/layout/pages/home/views/main/${screen}/slots/lead`;
      expect(P(d)).toEqual({ ok: false, code: 'required', path });
      const s = ok(S(d));
      expect(s.skipped).toEqual([{ id, path, why: 'required' }]);
      expect(s.value.layout.pages.home.views.main[screen].slots.lead[at].block).toBe(id);
    }
  });
  it('proposal: leaving one out is refused (code required, the template slot FULL has it in)', () => {
    for (const id of REQ) expect(P(without(id)), id).toEqual({ ok: false, code: 'required', path: LEAD });
  });
  it('stored: one left out is put back at FULL\'s place and the skip is recorded', () => {
    for (const id of REQ) {
      const s = ok(S(without(id)));
      expect(s.skipped, id).toEqual([{ id, path: LEAD, why: 'required' }]);
      expect(dash(s.canonical).lead, id).toEqual(dash(FULL).lead);
    }
    const all = clone(FULL);
    dash(all).lead = dash(all).lead.filter((x: O) => !REQ.includes(x.block));
    const s = ok(S(all));
    expect(dash(s.canonical).lead).toEqual(dash(FULL).lead);
    expect(s.skipped.map((x) => x.id)).toEqual(REQ);
    expect(ok(readStored(canonicalText(s.canonical))).skipped).toEqual([]);
  });
  it('moving (another order, or into cards) and resizing (m up) are accepted', () => {
    const d = clone(FULL);
    const lead = dash(d).lead as O[];
    const take = (id: string) => lead.splice(lead.findIndex((x) => x.block === id), 1)[0]!;
    const err = take('home.error');
    const loading = take('home.loading');
    lead.push({ ...loading, size: 'l' });
    dash(d).cards.unshift({ ...err, size: 'm' });
    const v = ok(P(d)).value;
    expect(dash(v).cards[0]).toEqual({ block: 'home.error', size: 'm', params: 'default' });
    expect(dash(v).lead.at(-1)).toEqual({ block: 'home.loading', size: 'l', params: 'default' });
  });
  it('a size under m or a slot it does not take is still refused; stored mode drops the misplaced one and puts it back', () => {
    const small = clone(FULL);
    dash(small).lead.find((x: O) => x.block === 'home.error').size = 's';
    expect(P(small)).toMatchObject({ ok: false, code: 'size' });
    const misplaced = without('home.error');
    dash(misplaced).notice.push({ block: 'home.error', size: 'default', params: 'default' });
    expect(P(misplaced)).toEqual({ ok: false, code: 'place', path: '/layout/pages/home/views/main/dashboard/slots/notice/1/block' });
    const s = ok(S(misplaced));
    expect(s.skipped.map((x) => x.why)).toEqual(['place', 'required']);
    expect(dash(s.canonical).lead).toEqual(dash(FULL).lead);
  });
  it('a "default" Home or dashboard screen is FULL\'s, which holds them', () => {
    const d = clone(FULL);
    d.layout.pages.home.views.main.dashboard = 'default';
    expect(ok(P(d)).skipped).toEqual([]);
  });
});

describe('refusal codes are closed; account-word and account-reach are apart', () => {
  it('V3_CODES is closed and holds the two account codes and required, never a bare "account"; conform codes are a separate set', () => {
    expect(V3_CODES).toEqual(expect.arrayContaining(['account-word', 'account-reach', 'required']));
    expect(V3_CODES).not.toContain('account');
    expect(new Set(V3_CODES).size).toBe(V3_CODES.length);
    for (const c of CONFORM_CODES) expect(V3_CODES).not.toContain(c);
  });
});

describe('shell: reader checks and state precedence', () => {
  it('a non-rectangular area is refused; a tier without main is refused in both modes (no fallback repairs a grid)', () => {
    const d = clone(FULL);
    d.layout.shell.tiers.desktop.areas = [['notice', 'notice', 'notice'], ['side', 'top', 'side'], ['side', 'line', 'line'], ['side', 'main', 'dock']];
    expect(P(d)).toEqual({ ok: false, code: 'shell', path: '/layout/shell/tiers/desktop/areas' });
    const m = clone(FULL);
    m.layout.shell.tiers.desktop.areas = [['notice', 'notice', 'notice'], ['side', 'top', 'top'], ['side', 'line', 'line'], ['side', 'dock', 'dock']];
    for (const r of [P(m), S(m)]) expect(r).toEqual({ ok: false, code: 'shell', path: '/layout/shell/tiers/desktop/areas' });
  });
  it('edges are fixed at FULL\'s 768/1280/1560', () => {
    expect(FULL.layout.shell.edges).toEqual({ tablet: 768, desktop: 1280, wide: 1560 });
    for (const [tier, px] of [['tablet', 776], ['desktop', 1024], ['wide', 1600]] as const) {
      const d = clone(FULL);
      d.layout.shell.edges[tier] = px;
      expect(P(d)).toEqual({ ok: false, code: 'enum', path: `/layout/shell/edges/${tier}` });
      expect(S(d)).toEqual({ ok: false, code: 'enum', path: `/layout/shell/edges/${tier}` });
    }
  });
  it('the drawer, the sheet and the tab bar are phone-only', () => {
    const cases: [string, string, string][] = [['desktop', 'navAt', 'drawer'], ['tablet', 'ask', 'sheet'], ['desktop', 'tabbar', 'tabs']];
    for (const [tier, key, value] of cases) {
      const d = clone(FULL);
      d.layout.shell.tiers[tier][key] = value;
      expect(P(d)).toEqual({ ok: false, code: 'enum', path: `/layout/shell/tiers/${tier}/${key}` });
    }
    const w = clone(FULL);
    w.layout.shell.tiers.wide = { ...clone(FULL.layout.shell.tiers.desktop), tabbar: 'tabs' };
    expect(P(w)).toEqual({ ok: false, code: 'enum', path: '/layout/shell/tiers/wide/tabbar' });
    const p = clone(FULL);
    p.layout.shell.tiers.phone = { ...p.layout.shell.tiers.phone, ask: 'overlay', navAt: 'inline', tabbar: 'none' };
    expect(ok(P(p))).toBeTruthy(); // phone may also go without them
  });
  it('the account is reached through top + its zone, or a nav listing Account with a working opener', () => {
    const noTop = (): O => {
      const p = clone(FULL);
      p.layout.shell.tiers.phone.areas = [['notice'], ['line'], ['main']];
      p.layout.shell.tiers.phone.rows = ['auto', 'auto', 'fr'];
      return p;
    };
    expect(ok(P(noTop()))).toBeTruthy(); // drawer + tab bar More (nav.more drawer) + Account listed
    const menu = noTop();
    menu.nav.more = 'menu';
    expect(P(menu)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/phone' });
    const noBar = noTop();
    noBar.layout.shell.tiers.phone.tabbar = 'none';
    expect(P(noBar)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/phone' });
    const unlisted = noTop();
    unlisted.nav.groups = unlisted.nav.groups.map((g: O) => ({ ...g, entries: g.entries.filter((e: O) => e.id !== 'account') }));
    expect(P(unlisted)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/phone' });
    const navNone = noTop();
    navNone.layout.shell.tiers.phone.nav = 'none';
    expect(P(navNone)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/phone' });
    const t = clone(FULL);
    t.layout.shell.tiers.tablet.topbar = ['brand', 'palette'];
    expect(ok(P(t))).toBeTruthy(); // the inline nav (side placed, Account listed)
    t.layout.shell.tiers.tablet.nav = 'none';
    expect(P(t)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/tablet' });
    const top = clone(FULL);
    top.layout.shell.tiers.tablet.nav = 'none';
    expect(ok(P(top))).toBeTruthy(); // top + account zone alone is enough
  });
  it('stored: a tier with no way to the account falls back to "inherit" (default) and is recorded', () => {
    const p = clone(FULL);
    p.layout.shell.tiers.phone.areas = [['notice'], ['line'], ['main']];
    p.layout.shell.tiers.phone.rows = ['auto', 'auto', 'fr'];
    p.layout.shell.tiers.phone.tabbar = 'none';
    const t = clone(FULL);
    t.layout.shell.tiers.tablet = { ...clone(FULL.layout.shell.tiers.tablet), topbar: ['brand'], nav: 'none' };
    // The tablet is FULL's own: following FULL's desktop, which pushes Ask, would leave it no room.
    for (const [d, tier, canonical] of [[p, 'phone', 'inherit'], [t, 'tablet', FULL.layout.shell.tiers.tablet]] as const) {
      const s = ok(S(d));
      expect(s.canonical.layout.shell.tiers[tier]).toEqual(canonical);
      expect(s.value.layout.shell.tiers[tier]).toEqual(FULL.layout.shell.tiers[tier]);
      expect(s.skipped).toEqual([{ id: tier, path: `/layout/shell/tiers/${tier}`, why: 'account-reach' }]);
    }
  });
  it('a region a migration removed falls back (stored) or is refused (proposal); an unknown region never falls back', () => {
    const d = withoutLegacyTip(cv1Doc());
    d.layout.shell.tiers.desktop.areas = [['hero', 'hero', 'hero'], ['side', 'top', 'top'], ['side', 'line', 'line'], ['side', 'main', 'dock']];
    expect(P(d)).toEqual({ ok: false, code: 'id', path: '/layout/shell/tiers/desktop/areas/0/0' });
    const s = ok(S(d));
    expect(s.canonical.layout.shell.tiers.desktop).toBe('inherit');
    expect(s.value.layout.shell.tiers.desktop).toEqual(FULL.layout.shell.tiers.desktop);
    expect(s.skipped).toContainEqual({ id: 'hero', path: '/layout/shell/tiers/desktop', why: 'removed' });
    const cur = clone(FULL);
    cur.layout.shell.tiers.desktop.areas = d.layout.shell.tiers.desktop.areas;
    for (const r of [P(cur), S(cur)]) expect(r).toEqual({ ok: false, code: 'enum', path: '/layout/shell/tiers/desktop/areas/0/0' });
  });
  it('precedence: tier, rail (inline only; FULL has no patch), focus, focusPinned over focus', () => {
    const shell = NF.layout.shell;
    expect(shellFor(shell, 'phone', { rail: true, focus: false, pinned: false }).cols).toEqual(['fr']);
    expect(shellFor(shell, 'desktop', { rail: true, focus: false, pinned: false }).cols).toEqual(FULL.layout.shell.tiers.desktop.cols);
    const withPatch = clone(shell);
    withPatch.states.rail = { areas: 'inherit', cols: [{ token: 'sidebar-w-collapsed' }, 'fr', { runtime: 'dock' }], rows: 'inherit' };
    expect(shellFor(withPatch, 'phone', { rail: true, focus: false, pinned: false }).cols).toEqual(['fr']);
    expect((shellFor(withPatch, 'desktop', { rail: true, focus: false, pinned: false }).cols as O[])[0]).toEqual({ token: 'sidebar-w-collapsed' });
    expect(shellFor(shell, 'desktop', { rail: true, focus: true, pinned: true })).toMatchObject({ areas: [['notice'], ['main']], cols: ['fr'], rows: ['auto', 'fr'] });
    expect(shellFor(shell, 'desktop', { rail: false, focus: false, pinned: true }).areas).toEqual(FULL.layout.shell.tiers.desktop.areas);
  });
  it('FULL tiers as AppShell draws them: tabbar, nav modes, railDefault', () => {
    const t = FULL.layout.shell.tiers;
    expect([t.phone.tabbar, t.tablet.tabbar, t.desktop.tabbar]).toEqual(['tabs', 'none', 'none']);
    expect([t.phone.nav, t.tablet.railDefault, t.desktop.railDefault]).toEqual(['list', 'collapsed', 'expanded']);
    const d = clone(FULL);
    d.layout.shell.tiers.desktop.nav = 'bar';
    expect(P(d)).toMatchObject({ ok: false, code: 'enum' });
    d.layout.shell.tiers.desktop.nav = 'strip';
    expect(ok(P(d))).toBeTruthy();
  });
});

describe('route precedence: the route wins, consumed keys keep their view', () => {
  const PR = CURRENT.pages.programs!.route!;
  const CR = CURRENT.pages.computers!.route!;
  const u = (q: string, sub: string[] = []): RouteIn => ({ search: new URLSearchParams(q), sub });
  it('Full (theme view = page default): today exactly', () => {
    expect(shownView(PR, 'running', u(''), 'running')).toEqual({ view: 'running', source: 'page' });
    expect(shownView(PR, 'running', u('tab=apps'), 'running').view).toBe('apps');
    expect(writeView(PR, 'running', 'running', 'running')).toEqual({ param: ['tab', undefined] });
    expect(writeView(PR, 'running', 'apps', 'running')).toEqual({ param: ['tab', 'apps'] });
  });
  it('Apps-default theme: bare /programs opens Apps; choosing Running writes tab=running and stays', () => {
    expect(shownView(PR, 'running', u(''), 'apps')).toEqual({ view: 'apps', source: 'theme' });
    expect(writeView(PR, 'running', 'running', 'apps')).toEqual({ param: ['tab', 'running'] });
    expect(shownView(PR, 'running', u('tab=running'), 'apps')).toEqual({ view: 'running', source: 'route' });
  });
  it('under FULL, Apps -> Running never reopens Apps (a leftover appsel or launch implies no view)', () => {
    expect(PR.implicit.map((x) => x.key)).toEqual(['sel', 'new']);
    for (const theme of ['running', 'apps']) {
      const on = u('tab=apps&appsel=app%3A1&launch=1');
      expect(shownView(PR, 'running', on, theme).view).toBe('apps');
      const after = applyChange(on, writeView(PR, 'running', 'running', theme));
      expect(shownView(PR, 'running', after, theme).view, theme).toBe('running');
    }
  });
  it('consuming ?new= keeps Running; under an Apps-default theme the change writes tab=running', () => {
    expect(consumeKey(PR, 'running', u('new=1'), 'new', 'running')).toEqual({ remove: ['new'] });
    const c = consumeKey(PR, 'running', u('new=1'), 'new', 'apps');
    expect(c).toEqual({ remove: ['new'], param: ['tab', 'running'] });
    expect(shownView(PR, 'running', applyChange(u('new=1'), c), 'apps')).toEqual({ view: 'running', source: 'route' });
  });
  it('Computers views go by sub-path; consuming ?get= under a Servers-default theme writes view=computers', () => {
    expect(shownView(CR, 'computers', u(''), 'servers')).toEqual({ view: 'servers', source: 'theme' });
    expect(shownView(CR, 'computers', u('', ['projects']), 'servers').view).toBe('projects');
    expect(shownView(CR, 'computers', u('get=1'), 'servers')).toEqual({ view: 'computers', source: 'implicit' });
    const c = consumeKey(CR, 'computers', u('get=1'), 'get', 'servers');
    expect(c).toEqual({ remove: ['get'], param: ['view', 'computers'] });
    expect(shownView(CR, 'computers', applyChange(u('get=1'), c), 'servers')).toEqual({ view: 'computers', source: 'route' });
    expect(writeView(CR, 'computers', 'computers', 'servers')).toEqual({ clear: true, sub: null, param: ['view', 'computers'] });
    expect(writeView(CR, 'computers', 'servers', 'servers')).toEqual({ clear: true, sub: 'servers' });
    expect(writeView(CR, 'computers', 'computers', 'computers')).toEqual({ clear: true, sub: null });
    expect(consumeKey(CR, 'computers', u('get=1'), 'get', 'computers')).toEqual({ remove: ['get'] });
  });
  it('a Computers view switch is a new address as today: the selection, the tab and an old marker go', () => {
    const open = u('sel=c1&tab=ports');
    const servers = applyChange(open, writeView(CR, 'computers', 'servers', 'computers'));
    expect([servers.sub, [...servers.search.keys()]]).toEqual([['servers'], []]);
    const back = applyChange(servers, writeView(CR, 'computers', 'computers', 'computers'));
    expect([back.sub, [...back.search.keys()]]).toEqual([[], []]);
    expect(shownScreen(PAGE_SPECS.computers!, shownView(CR, 'computers', back, 'computers').view, new Set())).toBe('table');
    // Under a Servers-default theme the marker is the only parameter left; leaving for Servers drops it again.
    const marked = applyChange(open, writeView(CR, 'computers', 'computers', 'servers'));
    expect(marked.search.toString()).toBe('view=computers');
    expect(applyChange(marked, writeView(CR, 'computers', 'servers', 'servers')).search.toString()).toBe('');
  });
  it('an unknown Computers sub-path (the legacy /computers/<id>) is the route, never the theme view', () => {
    expect(shownView(CR, 'computers', u('', ['c1']), 'servers')).toEqual({ view: 'computers', source: 'route' });
  });
  it('for every page, implicit key, theme view and URL, consuming the key keeps the view on screen', () => {
    let n = 0;
    for (const [id, spec] of Object.entries(PAGE_SPECS)) {
      const route = spec.route;
      if (!route) continue;
      const views = Object.keys(spec.views);
      const urls = (key: string): RouteIn[] => [
        u(`${key}=1`),
        u(`${key}=1&x=2`),
        ...views.filter((v) => route.values[v]).map((v) => ('param' in route.by ? u(`${route.by.param}=${route.values[v]}&${key}=1`) : u(`${key}=1`, [route.values[v]!]))),
        u(`${route.explicitDefault.param}=${route.explicitDefault.value}&${key}=1`),
      ];
      for (const imp of route.implicit)
        for (const theme of views)
          for (const url of urls(imp.key)) {
            const before = shownView(route, spec.defaultView, url, theme).view;
            const after = applyChange(url, consumeKey(route, spec.defaultView, url, imp.key, theme));
            expect(after.search.has(imp.key)).toBe(false);
            expect(shownView(route, spec.defaultView, after, theme).view, `${id} ${imp.key} ${theme} ${url.search}`).toBe(before);
            n++;
          }
    }
    expect(n).toBeGreaterThan(40);
  });
  it('an unknown tab draws Running as today', () => {
    expect(shownView(PR, 'running', u('tab=zzz'), 'apps')).toEqual({ view: 'running', source: 'route' });
  });
  it('screens: Computers with no computers draws the table screen even with ?sel= (view.tsx:493); Home setup mode draws its setup screen', () => {
    const c = PAGE_SPECS.computers!;
    expect(shownScreen(c, 'computers', new Set(['empty', 'sel']))).toBe('table');
    expect(shownScreen(c, 'computers', new Set(['sel']))).toBe('item');
    expect(shownScreen(c, 'computers', new Set())).toBe('table');
    expect(shownScreen(c, 'servers', new Set(['sel']))).toBe('main');
    const h = PAGE_SPECS.home!;
    expect(shownScreen(h, 'main', new Set(['setup']))).toBe('setup');
    expect(shownScreen(h, 'main', new Set())).toBe('dashboard');
    expect(shownScreen(PAGE_SPECS.programs!, 'running', new Set(['sel']))).toBe('main');
  });
});

describe('v1 seeds', () => {
  it('regular|roomy becomes look.spacing; layout untouched; accepted', () => {
    const corpus = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'corpus', 'documents.json'), 'utf8')) as { bases: Record<string, object> };
    for (const density of ['regular', 'roomy'] as const) {
      const r = readSeeds(JSON.stringify({ ...corpus.bases.seeds, density }));
      if (!r.ok) throw new Error('corpus seeds refused');
      const doc = documentFromV1('Old one', r.value) as O;
      expect(doc.look.spacing).toBe(density);
      expect(doc.layout).toBe('account');
      expect(ok(S(doc))).toBeTruthy();
    }
  });
});

describe('resolve and the designer preview', () => {
  it('"account" comes from the ready-made document at resolve time; unserved entries and blocks drop', () => {
    const d = { ...clone(SIMPLE), nav: 'account', layout: 'account' };
    const ready = normalize(SIMPLE, CURRENT.cv);
    const served: Served = { pages: new Set(['home']), destinations: new Set(['home', 'computers', 'billing']), blocks: new Set(['home.header']) };
    const r = resolve(ok(S(d)).value, ready, served, CURRENT, 'desktop', { sidebarW: 300 });
    expect((r.nav.groups as O[]).map((g) => g.entries.map((e: O) => e.id))).toEqual([['home', 'computers'], ['billing']]);
    expect(r.tokens['sidebar-w']).toBe(300);
    expect((r.pages as O).home.views.main.dashboard.slots.cards).toEqual([]);
  });
  it('preview = readProposal + resolve', () => {
    expect(preview(JSON.stringify(SIMPLE), NF as Normalized, ALL_SERVED, 'phone', {}).ok).toBe(true);
    expect(preview(JSON.stringify({ ...SIMPLE, name: '<i>' }), NF as Normalized, ALL_SERVED, 'phone', {})).toEqual({ ok: false, code: 'code:markup', path: '/name' });
  });
});

describe('conform(doc, served): notes with the closed codes, never a refusal', () => {
  it('FULL with everything served: no notes; the codes are closed', () => {
    expect(conform(ok(P(FULL)).canonical, ALL_SERVED)).toEqual([]);
    expect(CONFORM_CODES).toEqual(['unserved-page', 'unserved-entry', 'unserved-block', 'empty-nav', 'empty-page']);
  });
  it('each code at its path', () => {
    const d = clone(FULL);
    const g = d.nav.groups[0];
    const served: Served = {
      pages: new Set(CURRENT.pageIds.filter((p) => p !== 'programs')),
      destinations: new Set(CURRENT.destinationIds.filter((x) => x !== g.entries[0].id && x !== 'home')),
      blocks: new Set([...blockIds(CURRENT)].filter((b) => !b.startsWith('computers.') && b !== 'home.faq')),
    };
    const notes = conform(ok(P(d)).canonical, served);
    expect(notes).toContainEqual({ code: 'unserved-page', path: '/layout/pages/programs' });
    expect(notes).toContainEqual({ code: 'unserved-entry', path: '/nav/groups/0/entries/0' });
    expect(notes).toContainEqual({ code: 'unserved-entry', path: '/nav/tabs/0' });
    expect(notes).toContainEqual({ code: 'unserved-block', path: '/layout/pages/home/views/main/dashboard/slots/faq/0' });
    expect(notes).toContainEqual({ code: 'empty-page', path: '/layout/pages/computers' });
    expect(notes.every((x) => CONFORM_CODES.includes(x.code))).toBe(true);
    const none: Served = { ...ALL_SERVED, destinations: new Set() };
    expect(conform(ok(P(d)).canonical, none)).toContainEqual({ code: 'empty-nav', path: '/nav' });
  });
  it('a sentinel says nothing: "default" pages and nav get no note', () => {
    const served: Served = { pages: new Set(), destinations: new Set(), blocks: new Set() };
    expect(conform(ok(P({ ...clone(SIMPLE), nav: 'default', layout: 'default' })).canonical, served)).toEqual([]);
  });
});

describe('sizes (the designer prompt budget, 48 KiB)', () => {
  it('the contract as the designer sends it stays under 48 KiB (JSON Schema with full recursive $defs); the other renderings are recorded', () => {
    const text = Object.fromEntries(LOCALES.map((l) => [l, '漢'.repeat(40)]));
    const max = clone(FULL);
    max.name = '漢'.repeat(32);
    max.reason = '漢'.repeat(200);
    max.nav.groups = Array.from({ length: 8 }, (_, g) => ({ label: { text }, entries: CURRENT.destinationIds.slice(g * 8, g * 8 + 16).map((id) => ({ id, label: { text }, icon: 'default' })) }));
    OUT['structuralMax.bytes'] = bytes(max);
    const rm = readStored(JSON.stringify(max));
    OUT['structuralMax.readStored'] = rm.ok ? 'ok' : rm.code;
    const sz = promptSizes(DOCUMENT_CONTRACT, CURRENT);
    OUT.prompt = sz;
    OUT['prompt.blocks.count'] = blockIds(CURRENT).size;
    OUT.catalogueVersions = Object.keys(SHIPPED.catalogues);
    OUT['accountGroup.index'] = accountGroup(FULL);
    if (process.env.U0_WRITE_OUT === '1') writeFileSync(join(import.meta.dirname, 'sizes.out.json'), JSON.stringify(OUT, null, 1));
    expect(sz.schemaDefs.bytes).toBeLessThanOrEqual(48 * 1024);
    // The designer pins the defs rendering byte for byte: a contract change moves this number on purpose.
    expect(sz.schemaDefs.bytes).toBe(37344);
    expect(sz.schemaDefs.defs).toBe(27);
    expect(sz.compact.bytes).toBeLessThanOrEqual(48 * 1024);
    expect(sz.schemaDefs.defs).toBe(sz.namedDefs);
  });
});
