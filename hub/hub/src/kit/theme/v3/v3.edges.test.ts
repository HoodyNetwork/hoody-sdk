// The reader's edges: own keys only, the way to the account under every nav and every rail state, state patches
// checked over every tier, sizes, skipped entries' texts, the shipped catalogue versions, FULL against the live
// Hub (tab bar, card order and sizes), and resolve's pages that draw as FULL.
import { describe, expect, it } from 'vitest';
import { BOTTOM_TABS } from '../../../shell/BottomNav';
import { blockIds, blockOf, CURRENT, LOCALES, SHIPPED } from './catalogue';
import { documentContract, DOCUMENT_CONTRACT } from './contract';
import { CV1, WITH_CV1 } from './cv1.fixture';
import { buildFull, buildSimple, fullPages } from './documents';
import { normalize, readProposal, readStored, resolve, type ReadV3, type Served } from './read';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const FULL = buildFull() as O;
const P = (o: O) => readProposal(JSON.stringify(o));
const S = (o: O) => readStored(JSON.stringify(o));
function ok(r: ReadV3) {
  if (!r.ok) throw new Error(`refused ${r.code} at ${r.path}`);
  return r as Extract<ReadV3, { ok: true }> & { value: O; canonical: O };
}
const allText = (s: string) => Object.fromEntries(LOCALES.map((l) => [l, s]));
const ALL_SERVED: Served = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: blockIds(CURRENT) };

/** Every object in a JSON value, by its JSON pointer. */
function objects(v: unknown, path = '', out: [string, O][] = []): [string, O][] {
  if (Array.isArray(v)) v.forEach((x, i) => objects(x, `${path}/${i}`, out));
  else if (typeof v === 'object' && v !== null) {
    out.push([path, v as O]);
    for (const [k, x] of Object.entries(v)) objects(x, `${path}/${k}`, out);
  }
  return out;
}
const at = (doc: O, path: string): O => path.split('/').slice(1).reduce((o: O, k) => o[k], doc);

describe('own keys only', () => {
  // FULL, plus a text label so the per-locale map is one of the levels.
  const base = clone(FULL);
  base.nav.groups[0].label = { text: allText('Mine') };
  const KEYS = ['toString', '__proto__', 'constructor', 'hasOwnProperty', 'valueOf', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString'];
  it('the base document reads in both modes', () => {
    expect(ok(P(base)).canonical).toEqual(base);
    expect(ok(S(base)).skipped).toEqual([]);
  });
  const levels = objects(base);
  it(`an Object.prototype name as an extra key is refused at every object level, in both modes (${levels.length} levels)`, () => {
    expect(levels.length).toBeGreaterThan(100);
    for (const [path] of levels)
      for (const key of KEYS) {
        const d = clone(base);
        // An own property even for __proto__ (an assignment would set the prototype instead).
        Object.defineProperty(at(d, path), key, { value: 1, enumerable: true, configurable: true, writable: true });
        const text = JSON.stringify(d);
        expect(text, `${path}/${key}`).toContain(`"${key}":1`);
        for (const r of [readProposal(text), readStored(text)]) {
          expect(r.ok, `${path}/${key}`).toBe(false);
          if (!r.ok) expect(['shape', 'text:reserved-key'], `${path}/${key}: ${r.code} at ${r.path}`).toContain(r.code);
        }
      }
  });
});

describe('the way to the account', () => {
  const phoneWithoutTop = (d: O) => {
    d.layout.shell.tiers.phone = { ...d.layout.shell.tiers.phone, areas: [['notice'], ['line'], ['main']], rows: ['auto', 'auto', 'fr'] };
    return d;
  };
  it('a phone without the top bar reaches the account through the drawer under FULL\'s nav', () => {
    expect(ok(P(phoneWithoutTop(clone(FULL))))).toBeTruthy();
  });
  it('nav "account" must give the way under every ready-made nav: SIMPLE\'s More is a menu, so the drawer-only phone is refused', () => {
    expect((buildSimple() as O).nav.more).toBe('menu');
    const d = phoneWithoutTop(clone(FULL));
    d.nav = 'account';
    expect(P(d)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/phone' });
    const s = ok(S(d));
    expect(s.canonical.layout.shell.tiers.phone).toBe('inherit');
    expect(s.skipped).toEqual([{ id: 'phone', path: '/layout/shell/tiers/phone', why: 'account-reach' }]);
    // With the top bar's account zone the tier reaches the account whatever the nav.
    const top = clone(FULL);
    top.nav = 'account';
    expect(ok(P(top))).toBeTruthy();
  });
  it('a rail patch that keeps neither the top bar nor the side is refused (proposal) or falls back to "inherit" (stored)', () => {
    const d = clone(FULL);
    d.layout.shell.states.rail = { areas: [['main']], cols: ['fr'], rows: ['fr'] };
    expect(P(d)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/states/rail' });
    const s = ok(S(d));
    expect(s.canonical.layout.shell.states.rail).toBe('inherit');
    expect(s.skipped).toEqual([{ id: 'rail', path: '/layout/shell/states/rail', why: 'account-reach' }]);
  });
  it('a rail patch that keeps the side is accepted; the focus states need no way to the account', () => {
    const d = clone(FULL);
    d.layout.shell.states.rail = { areas: [['side', 'main']], cols: [{ runtime: 'sidebar' }, 'fr'], rows: ['fr'] };
    expect(ok(P(d)).canonical.layout.shell.states.rail).toEqual(d.layout.shell.states.rail);
    expect(ok(P(FULL)).canonical.layout.shell.states.focus).toEqual(FULL.layout.shell.states.focus);
  });
});

describe('state patches are checked over every tier they apply to', () => {
  it('areas with "inherit" tracks that do not match the tier\'s are refused in both modes', () => {
    const d = clone(FULL);
    d.layout.shell.states.focus = { areas: [['main', 'main'], ['main', 'main']], cols: 'inherit', rows: 'inherit' };
    for (const r of [P(d), S(d)]) expect(r).toEqual({ ok: false, code: 'shell', path: '/layout/shell/states/focus/cols' });
  });
  it('a focusPinned patch is checked over focus too', () => {
    const d = clone(FULL);
    d.layout.shell.states.focusPinned = { areas: 'inherit', cols: 'inherit', rows: ['auto', 'auto', 'fr'] };
    expect(P(d)).toEqual({ ok: false, code: 'shell', path: '/layout/shell/states/focusPinned/cols' });
  });
  it('the rail patch is not drawn on the phone (drawer), so its grid is only checked on inline tiers', () => {
    const d = clone(FULL);
    // Three columns: the inline tiers have three; the phone has one.
    d.layout.shell.states.rail = { areas: [['side', 'main', 'dock']], cols: 'inherit', rows: ['fr'] };
    expect(ok(P(d))).toBeTruthy();
  });
});

describe('sizes', () => {
  it('every card takes xs, the compact form', () => {
    for (const b of CURRENT.blocksByPage.home!.filter((x) => x.slots.includes('cards') && !x.required)) expect(b.sizes, b.id).toContain('xs');
    const d = clone(FULL);
    d.layout.pages.home.views.main.dashboard.slots.cards[1].size = 'xs';
    expect(ok(P(d)).canonical.layout.pages.home.views.main.dashboard.slots.cards[1].size).toBe('xs');
  });
  it('a size the block does not take: proposal refuses; stored keeps the block at its own size and records it', () => {
    const d = clone(FULL);
    const lead = d.layout.pages.home.views.main.dashboard.slots.lead;
    const i = lead.findIndex((x: O) => x.block === 'home.welcome');
    lead[i].size = 'm';
    const path = `/layout/pages/home/views/main/dashboard/slots/lead/${i}/size`;
    expect(P(d)).toEqual({ ok: false, code: 'size', path });
    const s = ok(S(d));
    expect(s.canonical.layout.pages.home.views.main.dashboard.slots.lead[i]).toEqual({ block: 'home.welcome', size: 'default', params: 'default' });
    expect(s.skipped).toEqual([{ id: 'home.welcome', path, why: 'size' }]);
  });
});

describe('skipped entries', () => {
  it('an unknown stored entry is still refused for markup in its label', () => {
    const d = clone(FULL);
    d.nav.groups[0].entries[1] = { id: 'nope', label: { text: allText('<b>x</b>') }, icon: 'default' };
    expect(S(d)).toEqual({ ok: false, code: 'code:markup', path: expect.stringMatching(/^\/nav\/groups\/0\/entries\/1\/label\/text\//) });
    d.nav.groups[0].entries[1].label = { text: allText('Fine') };
    expect(ok(S(d)).skipped).toEqual([{ id: 'nope', path: '/nav/groups/0/entries/1/id', why: 'id' }]);
  });
  it('a duplicate skip names the id itself, without JSON quotes', () => {
    const d = clone(FULL);
    d.nav.groups[0].entries.push(clone(d.nav.groups[0].entries[0]));
    const id = d.nav.groups[0].entries[0].id;
    expect(ok(S(d)).skipped).toEqual([{ id, path: `/nav/groups/0/entries/${d.nav.groups[0].entries.length - 1}`, why: 'duplicate' }]);
  });
});

describe('only cv 2 ships', () => {
  it('the shipped set holds the current catalogue alone, with no migration', () => {
    expect(Object.keys(SHIPPED.catalogues)).toEqual(['2']);
    expect(SHIPPED.migrations).toEqual([]);
  });
  it('a cv 1 document is refused (version) by what ships, and read when the fixture is handed in', () => {
    const d = clone(FULL);
    d.cv = 1;
    d.layout.pages = fullPages(CV1);
    d.layout.pages.home.views.main.dashboard.slots.cards = d.layout.pages.home.views.main.dashboard.slots.cards.filter((x: O) => x.block !== 'home.legacy-tip');
    for (const r of [P(d), S(d)]) expect(r).toEqual({ ok: false, code: 'version', path: '/cv' });
    expect(ok(readStored(JSON.stringify(d), WITH_CV1)).value.cv).toBe(2);
  });
  it('each contract names its own catalogue version only', () => {
    const cvOf = (c: typeof DOCUMENT_CONTRACT) => (c as unknown as { keys: { cv: { values: unknown[] } } }).keys.cv.values;
    expect(cvOf(DOCUMENT_CONTRACT)).toEqual([2]);
    expect(cvOf(documentContract(CV1))).toEqual([1]);
  });
});

describe('FULL against the live Hub', () => {
  it('the phone tab bar is BottomNav\'s, and Bots\' mark is in its row', () => {
    expect(FULL.nav.tabs).toEqual(BOTTOM_TABS.map((t) => t.id));
    expect(FULL.nav.marks).toEqual({ bots: 'row', counts: 'number' });
  });
  it("a program's wait and problem lines open its detail body as today; a computer's lifecycle notice is the detail notice", () => {
    const ids = (l: O[]) => l.map((x) => x.block);
    expect(ids(FULL.layout.pages.programs.views.running.main.nested.detail.slots.main)).toEqual(['programs.program-wait', 'programs.program-problem', 'programs.program-main']);
    expect(ids(FULL.layout.pages.computers.views.computers.item.nested.detail.slots.notice)).toEqual(['computers.detail-notice']);
  });
  it('SIMPLE keeps AI in its menu and its tab bar', () => {
    const nav = (buildSimple() as O).nav;
    expect(nav.groups[0].entries.map((e: O) => e.id)).toContain('ai');
    expect(nav.tabs).toContain('ai');
  });
  it('Home\'s own cards take the size class their Widget draws (s), the install offer and How Hoody fits together the row', () => {
    for (const id of ['actions', 'realms', 'keys', 'url-widgets']) expect(blockOf(CURRENT, `home.${id}`)!.defaultSize, id).toBe('s');
    for (const id of ['install', 'fits']) expect(blockOf(CURRENT, `home.${id}`)!.defaultSize, id).toBe('full');
  });
});

describe('resolve: the pages that draw as FULL', () => {
  const res = (doc: O, served: Served = ALL_SERVED) => resolve(normalize(doc, 2), normalize(FULL, 2), served, CURRENT, 'desktop', {});
  it('FULL: every page; a theme that changes Home: every page but Home', () => {
    expect(res(FULL).asFull.sort()).toEqual([...CURRENT.pageIds].sort());
    const d = clone(FULL);
    d.layout.pages.home.views.main.dashboard.slots.cards.reverse();
    expect(res(d).asFull).not.toContain('home');
    expect(res(d).asFull).toContain('computers');
  });
  it('FULL with blocks this load does not serve still draws as FULL', () => {
    const blocks = new Set([...ALL_SERVED.blocks].filter((b) => b !== 'home.w-mail-mail'));
    expect(res(FULL, { ...ALL_SERVED, blocks }).asFull).toContain('home');
  });
  it('the result shares nothing with its inputs', () => {
    const n = normalize(FULL, 2);
    const r = resolve(n, n, ALL_SERVED, CURRENT, 'desktop', {});
    (r.shell as O).tiers.desktop.nav = 'none';
    (r.nav as O).more = 'none';
    expect(((n.layout as O).shell as O).tiers.desktop.nav).toBe('list');
    expect((n.nav as O).more).toBe('drawer');
  });
});
