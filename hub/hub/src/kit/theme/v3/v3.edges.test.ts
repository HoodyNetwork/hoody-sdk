// The reader's edges: own keys only, the way to the account under every nav and every rail state, state patches
// checked over every tier, sizes, skipped entries' texts, the shipped catalogue versions, FULL against the live
// Hub (tab bar, card order and sizes), and resolve's pages that draw as FULL.
import { describe, expect, it } from 'vitest';
import { BOTTOM_TABS } from '../../../shell/BottomNav';
import { TODAY_TABS } from '../../../shell/navDoc';
import { DOCK_MAX } from '../../ask.pure';
import { FRAME_FIXED, sidebarDrawn, sidebarRange } from '../../geometry/frame';
import { blockIds, blockOf, CURRENT, LOCALES, SHIPPED } from './catalogue';
import { documentContract, DOCUMENT_CONTRACT } from './contract';
import { CV1, WITH_CV1 } from './cv1.fixture';
import { buildFull, buildSimple } from './documents';
import { DOCK_WIDEST, normalize, PHONE_BAR, readProposal, readStored, resolve, sidebarWidest, type ReadV3, type Served } from './read';
import { completeDocument } from './short';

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

describe('the way to the account follows what the shell draws', () => {
  const both = (d: O, code: string, path: string) => expect(P(d)).toEqual({ ok: false, code, path });
  const NO_TOP = [['notice', 'notice', 'notice'], ['side', 'line', 'line'], ['side', 'main', 'dock']];
  const WIDER = ['tablet', 'desktop', 'wide'] as const;
  const wider = (d: O, tier: string) => (d.layout.shell.tiers[tier] = { ...clone(FULL.layout.shell.tiers[tier === 'tablet' ? 'tablet' : 'desktop']), areas: NO_TOP, rows: ['auto', 'auto', 'fr'] });
  it('a phone that says navAt "inline" still draws the drawer: with no top bar and no tab bar it is refused, stored it follows FULL', () => {
    const d = clone(FULL);
    d.layout.shell.tiers.phone = { ...d.layout.shell.tiers.phone, areas: [['side', 'main']], cols: [{ runtime: 'sidebar' }, 'fr'], rows: ['fr'], navAt: 'inline', tabbar: 'none' };
    both(d, 'account-reach', '/layout/shell/tiers/phone');
    const s = ok(S(d));
    expect(s.canonical.layout.shell.tiers.phone).toBe('inherit');
    expect(s.skipped).toEqual([{ id: 'phone', path: '/layout/shell/tiers/phone', why: 'account-reach' }]);
    d.layout.shell.tiers.phone.tabbar = 'tabs'; // its More opens the drawer
    expect(ok(P(d))).toBeTruthy();
  });
  it('nav "tabs" on a wider tier draws no sidebar: without the top bar it is refused at every wider tier', () => {
    for (const tier of WIDER) {
      const d = clone(FULL);
      wider(d, tier);
      expect(ok(P(d)), tier).toBeTruthy(); // the sidebar lists Account
      d.layout.shell.tiers[tier].nav = 'tabs';
      both(d, 'account-reach', `/layout/shell/tiers/${tier}`);
      // FULL's desktop pushes Ask, which leaves a tablet no room: the tablet is FULL's own then.
      expect(ok(S(d)).canonical.layout.shell.tiers[tier], tier).toEqual(tier === 'tablet' ? FULL.layout.shell.tiers.tablet : 'inherit');
    }
  });
  it('stored: a tier put back never costs the whole theme; the tablet follows desktop where that leaves it room', () => {
    const lost = { topbar: ['brand'], nav: 'none' };
    const d = clone(FULL);
    Object.assign(d.layout.shell.tiers.tablet, lost);
    d.layout.shell.tiers.desktop.ask = 'overlay';
    expect(ok(S(d)).canonical.layout.shell.tiers.tablet).toBe('inherit');
    // Desktop is put back to FULL's, which pushes, under a tablet that followed it.
    const e = clone(FULL);
    Object.assign(e.layout.shell.tiers.desktop, lost, { ask: 'overlay' });
    e.layout.shell.tiers.tablet = 'inherit';
    const s = ok(S(e));
    expect(s.canonical.layout.shell.tiers).toMatchObject({ tablet: FULL.layout.shell.tiers.tablet, desktop: 'inherit' });
    expect(s.skipped).toEqual([{ id: 'desktop', path: '/layout/shell/tiers/desktop', why: 'account-reach' }]);
    expect(ok(S(s.canonical)).canonical).toEqual(s.canonical); // reads back the same
  });
  it('stored: a state patch drawn for the grid of a tier that was put back goes back too, never the whole theme', () => {
    // Desktop is one column with no way to the account; its focus patch keeps that column.
    const d = clone(FULL);
    Object.assign(d.layout.shell.tiers, { phone: 'inherit', tablet: 'inherit', wide: 'inherit' });
    Object.assign(d.layout.shell.tiers.desktop, { areas: [['top'], ['main']], cols: ['fr'], rows: ['auto', 'fr'], nav: 'none', ask: 'overlay', topbar: ['brand'] });
    d.layout.shell.states.focus = { areas: [['main']], cols: 'inherit', rows: ['fr'] };
    expect(P(d)).toEqual({ ok: false, code: 'account-reach', path: '/layout/shell/tiers/desktop' });
    const s = ok(S(d));
    expect(s.canonical.layout.shell.tiers.desktop).toBe('inherit');
    expect(s.canonical.layout.shell.states.focus).toBe('inherit');
    expect(s.skipped).toEqual([
      { id: 'desktop', path: '/layout/shell/tiers/desktop', why: 'account-reach' },
      { id: 'focus', path: '/layout/shell/states/focus', why: 'shell' },
    ]);
    expect(s.canonical.look).toEqual(d.look); // the rest of the theme stays
    expect(ok(S(s.canonical)).canonical).toEqual(s.canonical);
    // The rail patch the same; focusPinned, drawn over focus, goes with a focus patch it needed and stays where it still fits.
    const ONE = { areas: [['top'], ['main']], cols: 'inherit', rows: ['auto', 'fr'] };
    const TWO_ROWS = { areas: [['main'], ['line']], cols: 'inherit', rows: ['fr', 'auto'] };
    const after = (states: O) => {
      const e = clone(d);
      Object.assign(e.layout.shell.states, { focus: 'inherit' }, states);
      const fine = clone(e);
      fine.layout.shell.tiers.desktop.topbar = FULL.layout.shell.tiers.desktop.topbar;
      expect(ok(P(fine))).toBeTruthy(); // nothing wrong but the way to the account
      return ok(S(e)).canonical.layout.shell.states;
    };
    expect(after({ rail: ONE }).rail).toBe('inherit');
    expect(after({ focus: TWO_ROWS, focusPinned: { areas: 'inherit', cols: ['fr'], rows: ['fr', '0'] } })).toMatchObject({ focus: 'inherit', focusPinned: 'inherit' });
    expect(after({ focus: TWO_ROWS, focusPinned: ONE })).toMatchObject({ focus: 'inherit', focusPinned: ONE });
    // A migration that puts the focus patch back (it names a removed region): the same.
    const m = clone(buildFull(CV1)) as O;
    m.layout.shell.states.focus = { areas: [['hero', 'main']], cols: ['fr', 'fr'], rows: ['fr'] };
    m.layout.shell.states.focusPinned = { areas: [['notice', 'notice'], ['main', 'main']], cols: 'inherit', rows: ['auto', 'fr'] };
    const old = ok(readStored(JSON.stringify(m), WITH_CV1));
    expect((old.canonical as O).layout.shell.states).toMatchObject({ focus: 'inherit', focusPinned: 'inherit' });
    expect(old.skipped).toContainEqual({ id: 'focusPinned', path: '/layout/shell/states/focusPinned', why: 'shell' });
  });
  it('a sidebar or a top bar without room is no way to the account', () => {
    for (const tier of WIDER) {
      const d = clone(FULL);
      wider(d, tier).cols = ['0', 'fr', { runtime: 'dock' }];
      both(d, 'account-reach', `/layout/shell/tiers/${tier}`);
    }
    for (const tier of ['phone', ...WIDER]) {
      const d = clone(FULL);
      d.layout.shell.tiers[tier] = { ...clone(FULL.layout.shell.tiers[tier === 'wide' ? 'desktop' : tier]), rows: ['auto', '0', 'auto', 'fr'], nav: 'none' };
      both(d, 'account-reach', `/layout/shell/tiers/${tier}`);
    }
  });
});

describe('the page (main) keeps its room', () => {
  const refused = (d: O, path: string) => {
    for (const r of [P(d), S(d)]) expect(r).toEqual({ ok: false, code: 'shell', path });
  };
  const TIERS = ['phone', 'tablet', 'desktop', 'wide'] as const;
  /** FULL with `tier` written out. */
  const withTier = (tier: string): O => {
    const d = clone(FULL);
    d.layout.shell.tiers[tier] = clone(FULL.layout.shell.tiers[tier === 'phone' ? 'phone' : tier === 'tablet' ? 'tablet' : 'desktop']);
    return d;
  };
  it('every tier: a main column or row that is 0, a runtime length, a fixed length or "auto" is refused in both modes', () => {
    for (const tier of TIERS)
      for (const track of ['0', 'auto', { runtime: 'dock' }, { runtime: 'sidebar' }, { token: 'topbar-h' }]) {
        const c = withTier(tier);
        c.layout.shell.tiers[tier].cols[tier === 'phone' ? 0 : 1] = track;
        refused(c, `/layout/shell/tiers/${tier}/cols`);
        const r = withTier(tier);
        r.layout.shell.tiers[tier].rows[3] = track;
        refused(r, `/layout/shell/tiers/${tier}/rows`);
      }
  });
  it('every state patch: the same', () => {
    const patches = { rail: { areas: 'inherit', cols: [{ runtime: 'sidebar' }, '0', { runtime: 'dock' }], rows: 'inherit' }, focus: { areas: [['main']], cols: ['0'], rows: ['fr'] }, focusPinned: { areas: [['notice'], ['main']], cols: ['0'], rows: ['auto', 'fr'] } };
    for (const [state, patch] of Object.entries(patches)) {
      const c = clone(FULL);
      c.layout.shell.states[state] = patch;
      refused(c, `/layout/shell/states/${state}/cols`);
      const r = clone(FULL);
      r.layout.shell.states[state] = { ...patch, cols: state === 'rail' ? 'inherit' : ['fr'], rows: state === 'rail' ? ['auto', 'auto', 'auto', '0'] : state === 'focus' ? ['0'] : ['auto', '0'] };
      refused(r, `/layout/shell/states/${state}/rows`);
    }
  });
  it('fixed lengths beside main that leave it nothing at the tier\'s smallest window are refused; the document\'s own token values count', () => {
    const phone = withTier('phone');
    phone.layout.shell.tiers.phone = { ...phone.layout.shell.tiers.phone, areas: [['top', 'top'], ['.', 'main']], cols: [{ token: 'sidebar-w-collapsed' }, 'fr'], rows: [{ token: 'topbar-h' }, 'fr'] };
    expect(ok(P(phone))).toBeTruthy(); // 320 - 56
    phone.layout.shell.tiers.phone.cols[0] = { token: 'sidebar-w' };
    refused(phone, '/layout/shell/tiers/phone/cols');
    const desktop = withTier('desktop');
    desktop.layout.shell.tiers.desktop.cols[2] = { token: 'content-max' };
    refused(desktop, '/layout/shell/tiers/desktop/cols');
    const tall = withTier('desktop');
    tall.layout.shell.tiers.desktop.rows[1] = { token: 'rail-w' };
    tall.layout.tokens = { ...tall.layout.tokens, 'rail-w': 240 };
    expect(ok(P(tall))).toBeTruthy(); // 360 - 240
    tall.layout.tokens = { ...tall.layout.tokens, 'rail-w': 360 };
    refused(tall, '/layout/shell/tiers/desktop/rows');
  });
  it('a track of the sidebar\'s length counts as wide as a person can drag it, not as the document says', () => {
    const d = withTier('tablet');
    d.layout.tokens = { ...d.layout.tokens, 'sidebar-w': 200 };
    Object.assign(d.layout.shell.tiers.tablet, { areas: [['top', 'top', 'top'], ['side', 'main', 'line']], cols: [{ token: 'sidebar-w' }, 'fr', WIDE], rows: [{ token: 'topbar-h' }, 'fr'] });
    refused(d, '/layout/shell/tiers/tablet/cols'); // 768 - 288 - 280, not 768 - 200 - 280
    d.layout.shell.tiers.tablet.cols[2] = SLIM;
    expect(ok(P(d))).toBeTruthy();
  });
  it('the rail counts as the rail: with nav "rail", or in the rail patch, the sidebar\'s widest is not taken off', () => {
    const d = withTier('tablet');
    d.layout.shell.tiers.tablet.cols[2] = WIDE;
    refused(d, '/layout/shell/tiers/tablet/cols'); // 768 - 288 - 280
    d.layout.shell.tiers.tablet.nav = 'rail';
    expect(ok(P(d))).toBeTruthy(); // 768 - 56 - 280
    const r = clone(FULL);
    r.layout.shell.states.rail = { areas: 'inherit', cols: [{ runtime: 'sidebar' }, 'fr', WIDE], rows: 'inherit' };
    r.layout.shell.tiers.desktop.ask = 'overlay';
    expect(ok(P(r))).toBeTruthy();
    // In focus the shell draws no rail: a focus patch that keeps the sidebar's track has it at its full width.
    const f = withTier('tablet');
    f.layout.tokens = { ...f.layout.tokens, 'rail-w': 360 };
    Object.assign(f.layout.shell.tiers.tablet, { nav: 'rail', areas: [['top', 'top', 'top'], ['side', 'main', 'line']], cols: [{ runtime: 'sidebar' }, 'fr', WIDE], rows: [{ token: 'topbar-h' }, 'fr'] });
    expect(ok(P(f))).toBeTruthy(); // 768 - 56 - 360
    f.layout.shell.states.focus = { areas: 'inherit', cols: 'inherit', rows: 'inherit' };
    refused(f, '/layout/shell/states/focus/cols'); // 768 - 288 - 360
    // So a rail patch is never under a focus patch either: one that adds a column does not refuse a focus patch that inherits.
    const both = clone(FULL);
    both.layout.shell.states.rail = { areas: [['side', '.', 'main', 'dock']], cols: [{ runtime: 'sidebar' }, SLIM, 'fr', { runtime: 'dock' }], rows: ['fr'] };
    both.layout.shell.states.focus = { areas: [['main', 'main', 'main']], cols: 'inherit', rows: ['fr'] };
    both.layout.shell.tiers.phone = { ...clone(both.layout.shell.tiers.phone), areas: [['top', 'top', 'top'], ['main', 'main', 'main']], cols: ['fr', '0', '0'], rows: ['auto', 'fr'] };
    expect(ok(P(both))).toBeTruthy();
  });
  it('a dock that pushes needs its own track, or columns as wide as it can be: on others it would lie over the page', () => {
    const at = (tier: string, areas: string[][], cols: unknown[], more: O = {}): O => {
      const d = withTier(tier);
      Object.assign(d.layout.shell.tiers[tier], { areas, cols, rows: ['auto', 'fr'], ask: 'push', nav: 'none', ...more });
      return d;
    };
    const BESIDE = [['top', 'top'], ['dock', 'main']];
    for (const tier of WIDER)
      for (const cols of [['0', 'fr'], [WIDE, 'fr'], ...(tier === 'tablet' ? [['fr', 'fr']] : [])]) {
        const d = at(tier, BESIDE, cols);
        refused(d, `/layout/shell/tiers/${tier}/cols`);
        d.layout.shell.tiers[tier].ask = 'overlay'; // drawn over the page on purpose, with its own Close
        expect(ok(P(d)), `${tier} ${JSON.stringify(cols)}`).toBeTruthy();
      }
    expect(ok(P(at('desktop', BESIDE, ['fr', 'fr'])))).toBeTruthy(); // 640 each
    // Fixed columns: 280 + 280 is as wide as the dock; the sidebar's length counts at its narrowest, 280 + 200 is not.
    const TWO = [['top', 'top', 'top'], ['main', 'dock', 'dock']];
    expect(ok(P(at('desktop', TWO, ['fr', WIDE, WIDE])))).toBeTruthy();
    refused(at('desktop', TWO, ['fr', WIDE, { token: 'sidebar-w' }]), '/layout/shell/tiers/desktop/cols');
    // The sidebar's own track folds to the rail: 360 + 200 is wide enough, 360 + 56 is not.
    const over = at('desktop', [['top', 'top', 'top'], ['side', '.', 'main'], ['dock', 'dock', 'main']], [{ runtime: 'sidebar' }, WIDE, 'fr'], { rows: ['auto', 'fr', SLIM], nav: 'list' });
    over.layout.tokens = { ...over.layout.tokens, 'rail-w': 360 };
    refused(over, '/layout/shell/tiers/desktop/cols');
    // A phone draws it as wide as its columns: in its own row it takes no width of the page.
    const rows = ['auto', 'fr', 'fr'];
    expect(ok(P(at('phone', [['top'], ['main'], ['dock']], ['fr'], { rows, nav: 'list' })))).toBeTruthy();
    // Without a width of its own nothing of it would show, its Back button neither.
    for (const col of ['0', SLIM, { runtime: 'sidebar' }]) refused(at('phone', [['top', 'top'], ['main', 'dock']], ['fr', col], { nav: 'list' }), '/layout/shell/tiers/phone/cols');
    // Under the page: its column beside a sidebar on a tablet is 480, the whole width is enough.
    refused(at('tablet', [['top', 'top'], ['side', 'main'], ['side', 'dock']], [{ runtime: 'sidebar' }, 'fr'], { rows, nav: 'list' }), '/layout/shell/tiers/tablet/cols');
    expect(ok(P(at('tablet', [['top', 'top'], ['side', 'main'], ['dock', 'dock']], [{ runtime: 'sidebar' }, 'fr'], { rows, nav: 'list' })))).toBeTruthy();
    const under = withTier('desktop'); // under the page it takes none of its width
    Object.assign(under.layout.shell.tiers.desktop, { areas: [['top'], ['main'], ['dock']], cols: ['fr'], rows: ['auto', 'fr', WIDE], ask: 'push', nav: 'none' });
    under.layout.tokens = { ...under.layout.tokens, 'rail-w': 240, 'topbar-h': 44 };
    refused(under, '/layout/shell/tiers/desktop/rows'); // 360 - 44 - 240
    under.layout.shell.tiers.desktop.rows[2] = 'fr';
    expect(ok(P(under))).toBeTruthy();
    // Without a height of its own nothing of it would show either, under the page or beside a part of it.
    for (const tier of ['phone', 'desktop'])
      for (const row of ['0', SLIM]) refused(at(tier, [['top'], ['main'], ['dock']], ['fr'], { rows: ['auto', 'fr', row], nav: 'list' }), `/layout/shell/tiers/${tier}/rows`);
    refused(at('desktop', [['top', 'top'], ['main', 'dock'], ['main', '.']], ['fr', { runtime: 'dock' }], { rows: ['auto', SLIM, 'fr'] }), '/layout/shell/tiers/desktop/rows');
  });
  it('an "auto" row of the top bar counts as the bar', () => {
    const d = withTier('phone');
    d.layout.tokens = { ...d.layout.tokens, 'rail-w': 240 };
    Object.assign(d.layout.shell.tiers.phone, { areas: [['top'], ['.'], ['main']], cols: ['fr'], rows: ['auto', WIDE, 'fr'] });
    refused(d, '/layout/shell/tiers/phone/rows'); // 360 - 48 - 240
    d.layout.shell.tiers.phone.areas[1] = ['top']; // the fixed row is the bar's own
    expect(ok(P(d))).toBeTruthy();
    expect(PHONE_BAR).toBe(FRAME_FIXED.phoneTopbarH);
    // A phone on its side (600 to 767 px) draws the document's own bar: 360 - 80 - 3 x 64 leaves 88.
    const e = withTier('phone');
    e.layout.tokens = { ...e.layout.tokens, 'topbar-h': 80, 'sidebar-w-collapsed': 64 };
    for (const bar of ['auto', { token: 'topbar-h' }]) {
      Object.assign(e.layout.shell.tiers.phone, { areas: [['top'], ['.'], ['.'], ['.'], ['main']], cols: ['fr'], rows: [bar, SLIM, SLIM, SLIM, 'fr'] });
      refused(e, '/layout/shell/tiers/phone/rows');
    }
    e.layout.tokens['topbar-h'] = 48; // 120
    expect(ok(P(e))).toBeTruthy();
    // A row of the sidebar's length: as high as the sidebar can be wide.
    e.layout.shell.tiers.phone = { ...e.layout.shell.tiers.phone, areas: [['.'], ['main']], rows: [{ token: 'sidebar-w' }, 'fr'] };
    refused(e, '/layout/shell/tiers/phone/rows');
  });
  it('a tablet that follows desktop is checked at its own width', () => {
    const d = clone(FULL);
    d.layout.tokens = { ...d.layout.tokens, 'sidebar-w': 360, 'rail-w': 360 };
    d.layout.shell.tiers.desktop.cols[2] = { token: 'rail-w' };
    d.layout.shell.tiers.desktop.ask = 'overlay';
    expect(ok(P(d))).toBeTruthy(); // 1280 - 720; the tablet has its own grid
    d.layout.shell.tiers.tablet = 'inherit'; // 768 - 720
    refused(d, '/layout/shell/tiers/desktop/cols');
  });
  /** Every row spans the whole width but the last one, which is main (over `own` columns) and `beside`. */
  const across = (own: number, beside: string[]) => ['notice', 'top', 'line'].map((r) => [...Array(own), ...beside].map(() => r)).concat([[...Array(own).fill('main'), ...beside]]);
  const ROWS = ['auto', 'auto', 'auto', 'fr'];
  const WIDER = ['tablet', 'desktop', 'wide'] as const;
  const WIDE = { token: 'rail-w' }, SLIM = { token: 'sidebar-w-collapsed' };
  const LARGE = { ...FULL.layout.tokens, 'rail-w': 360, 'sidebar-w-collapsed': 72 };
  it('a sidebar track of main\'s own is no room: without a nav it is drawn 0', () => {
    for (const tier of WIDER) {
      const d = withTier(tier);
      // The page over the sidebar track and an "fr" that an empty column shares: 0 + half of what the fixed ones leave.
      const beside = { tablet: ['fr', WIDE], desktop: ['fr', { token: 'content-max' }], wide: ['fr', 'fr', { token: 'content-max' }] }[tier];
      Object.assign(d.layout.shell.tiers[tier], { areas: across(2, beside.map(() => '.')), cols: [{ runtime: 'sidebar' }, 'fr', ...beside], rows: ROWS, nav: 'none', ask: 'overlay' });
      d.layout.tokens = { ...LARGE, 'content-max': 960 };
      refused(d, `/layout/shell/tiers/${tier}/cols`);
      d.layout.shell.tiers[tier].cols = d.layout.shell.tiers[tier].cols.map((x: unknown, i: number) => (i > 1 && x === 'fr' ? '0' : x)); // the whole rest is main's
      expect(ok(P(d)), tier).toBeTruthy();
    }
    const d = withTier('tablet');
    Object.assign(d.layout.shell.tiers.tablet, { areas: across(2, ['.']), cols: [{ runtime: 'sidebar' }, 'fr', { token: 'content-max' }], rows: ROWS, nav: 'none' });
    d.layout.tokens = { ...d.layout.tokens, 'content-max': 960 };
    refused(d, '/layout/shell/tiers/tablet/cols');
  });
  it('an open dock that pushes counts at its widest; overlaid, as a sheet, without Ask or in focus it takes nothing', () => {
    for (const tier of ['phone', 'tablet'] as const) {
      const d = withTier(tier);
      if (tier === 'phone') Object.assign(d.layout.shell.tiers.phone, { areas: across(1, ['dock']), cols: ['fr', { runtime: 'dock' }], rows: ROWS });
      expect(ok(P(d)), tier).toBeTruthy(); // FULL's sheet and overlay
      for (const ask of ['page', 'none', 'overlay']) {
        d.layout.shell.tiers[tier].ask = ask;
        expect(ok(P(d)), `${tier} ${ask}`).toBeTruthy();
      }
      d.layout.shell.tiers[tier].ask = 'push';
      refused(d, `/layout/shell/tiers/${tier}/cols`);
    }
    for (const tier of ['desktop', 'wide'] as const)
      for (const ask of ['push', 'page', 'overlay']) {
        const d = withTier(tier);
        Object.assign(d.layout.shell.tiers[tier], { areas: across(1, ['.', 'dock']), cols: ['fr', { token: 'content-max' }, { runtime: 'dock' }], rows: ROWS, ask });
        d.layout.tokens = { ...d.layout.tokens, 'content-max': tier === 'desktop' ? 960 : 1200 };
        if (ask === 'overlay') expect(ok(P(d)), tier).toBeTruthy();
        else refused(d, `/layout/shell/tiers/${tier}/cols`);
      }
    // A tablet that follows a desktop that pushes.
    const follows = clone(FULL);
    follows.layout.shell.tiers.tablet = 'inherit';
    refused(follows, '/layout/shell/tiers/desktop/cols');
    // The rail patch is drawn with the dock, the focus patches never are.
    const rail = clone(FULL);
    rail.layout.tokens = LARGE;
    const side = [WIDE, SLIM, SLIM]; // 504: a tablet's overlay leaves 264, a desktop's push 216
    rail.layout.shell.states.rail = { areas: [['top', 'top', 'top', 'top', 'top'], ['side', 'side', 'side', 'main', 'dock']], cols: [...side, 'fr', { runtime: 'dock' }], rows: ['auto', 'fr'] };
    refused(rail, '/layout/shell/states/rail/cols');
    rail.layout.shell.tiers.desktop.ask = 'overlay';
    expect(ok(P(rail))).toBeTruthy();
    const focus = clone(FULL);
    focus.layout.shell.states.focus = { areas: [['main', 'dock']], cols: ['fr', { runtime: 'dock' }], rows: ['fr'] };
    expect(ok(P(focus))).toBeTruthy();
  });
  it('a region that sizes an "auto" track beside main is refused; a few lines above it are fine', () => {
    for (const tier of WIDER)
      for (const region of ['top', 'notice', 'line', 'side', 'dock']) {
        const c = withTier(tier);
        const t = c.layout.shell.tiers[tier];
        Object.assign(t, { areas: [[region, 'main']], cols: ['auto', 'fr'], rows: ['fr'] });
        refused(c, `/layout/shell/tiers/${tier}/cols`);
        Object.assign(t, { areas: [[region, region, 'main']], cols: ['auto', { token: 'sidebar-w-collapsed' }, 'fr'] });
        refused(c, `/layout/shell/tiers/${tier}/cols`);
        const r = withTier(tier);
        Object.assign(r.layout.shell.tiers[tier], { areas: region === 'top' ? [['top'], ['main']] : [['top'], [region], ['main']], cols: ['fr'], rows: region === 'top' ? ['auto', 'fr'] : ['auto', 'auto', 'fr'] });
        if (region === 'side' || region === 'dock') refused(r, `/layout/shell/tiers/${tier}/rows`);
        else expect(ok(P(r)), `${tier} ${region}`).toBeTruthy();
      }
    const own = withTier('desktop'); // the "auto" row is main's own too: it only makes main taller
    Object.assign(own.layout.shell.tiers.desktop, { areas: [['top', 'top'], ['side', 'main'], ['.', 'main']], cols: [{ runtime: 'sidebar' }, 'fr'], rows: ['auto', 'auto', 'fr'] });
    expect(ok(P(own))).toBeTruthy();
  });
  it('a sidebar the person dragged as wide as the shell lets them counts, whatever the document says', () => {
    const d = withTier('tablet');
    d.layout.shell.tiers.tablet.cols[2] = { token: 'rail-w' };
    d.layout.tokens = { ...d.layout.tokens, 'rail-w': 240 };
    expect(ok(P(d))).toBeTruthy(); // 768 - 288 - 240 = 240
    d.layout.tokens['rail-w'] = 244;
    refused(d, '/layout/shell/tiers/tablet/cols');
  });
  it('the widest dock and the widest sidebar are the shell\'s', () => {
    expect(DOCK_WIDEST).toBe(DOCK_MAX);
    for (let w = 768; w <= 1600; w += 8) expect(sidebarWidest(w), String(w)).toBe(sidebarDrawn(sidebarRange().max, w));
  });
  it('FULL and SIMPLE keep it with every length at its largest', () => {
    for (const make of [buildFull, buildSimple]) {
      const d = clone(make()) as O;
      d.layout.tokens = { 'sidebar-w': 360, 'sidebar-w-collapsed': 72, 'topbar-h': 80, 'rail-w': 360, 'content-max': 2400, 'content-max-centered': 2400 };
      expect(ok(P(d))).toBeTruthy();
    }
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

describe('a saved theme and the pages of the Hub, which come and go without a new catalogue version', () => {
  it('a page the Hub got since is its own; the theme reads as if it had named it', () => {
    const d = clone(FULL);
    delete d.layout.pages.dashboards;
    const r = ok(S(d));
    expect((r.canonical as O).layout.pages.dashboards).toBe('default');
    expect(r.canonical).toEqual(ok(S(FULL)).canonical);
    expect(r.skipped).toEqual([]);
    expect(P(d), 'a new design names every page').toMatchObject({ ok: false, code: 'shape' });
  });
  it('a page that is gone is left out and noted; saved again, the note is gone too', () => {
    const d = clone(FULL);
    d.layout.pages.bygone = { view: 'default', views: {} };
    const r = ok(S(d));
    expect(r.canonical).toEqual(ok(S(FULL)).canonical);
    expect(r.skipped).toEqual([{ id: 'bygone', path: '/layout/pages/bygone', why: 'id' }]);
    expect(ok(S(r.canonical as O)).skipped).toEqual([]);
    expect(P(d).ok).toBe(false);
  });
  it('everything else is as strict as before', () => {
    const wrong = (change: (d: O) => void) => { const d = clone(FULL); change(d); return S(d); };
    expect(wrong((d) => { d.layout.pages.home = 'mine'; })).toMatchObject({ ok: false, path: expect.stringMatching(/^\/layout\/pages\/home/) });
    expect(wrong((d) => { delete d.layout.shell; })).toMatchObject({ ok: false, code: 'shape' });
    expect(wrong((d) => { d.layout.extra = 1; })).toMatchObject({ ok: false, code: 'shape' });
    expect(wrong((d) => { d.layout.pages = []; })).toMatchObject({ ok: false, code: 'shape' });
    expect(wrong((d) => { delete d.layout.pages; })).toMatchObject({ ok: false, code: 'shape' });
  });
});

describe('cv 2 and 3 ship', () => {
  it('the shipped set holds the current catalogue and the one before, with the step between them', () => {
    expect(Object.keys(SHIPPED.catalogues)).toEqual(['2', '3']);
    expect(CURRENT.cv).toBe(3);
    expect(SHIPPED.migrations.map((m) => m.from)).toEqual([2]);
  });
  it('a cv 1 document is refused (version) by what ships, and read when the fixture is handed in', () => {
    const d = clone(buildFull(CV1)) as O;
    d.layout.pages.home.views.main.dashboard.slots.cards = d.layout.pages.home.views.main.dashboard.slots.cards.filter((x: O) => x.block !== 'home.legacy-tip');
    for (const r of [P(d), S(d)]) expect(r).toEqual({ ok: false, code: 'version', path: '/cv' });
    expect(ok(readStored(JSON.stringify(d), WITH_CV1)).value.cv).toBe(3);
  });
  it('each contract names its own catalogue version only', () => {
    const cvOf = (c: typeof DOCUMENT_CONTRACT) => (c as unknown as { keys: { cv: { values: unknown[] } } }).keys.cv.values;
    expect(cvOf(DOCUMENT_CONTRACT)).toEqual([3]);
    expect(cvOf(documentContract(CV1))).toEqual([1]);
  });
});

describe('FULL against the live Hub', () => {
  it('the phone tab bar is BottomNav\'s, and Bots\' mark is in its row', () => {
    // The same four places. The document keeps the order a design inherits; the Hub's own bar has Bots second
    // (shell/navDoc.ts TODAY_TABS, the one difference it owes).
    expect(FULL.nav.tabs).toEqual(['home', 'ai', 'computers', 'bots']);
    expect(BOTTOM_TABS.map((t) => t.id)).toEqual(TODAY_TABS);
    expect([...TODAY_TABS].sort()).toEqual([...FULL.nav.tabs].sort());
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
  const res = (doc: O, served: Served = ALL_SERVED) => resolve(normalize(doc, CURRENT.cv), normalize(FULL, CURRENT.cv), served, CURRENT, 'desktop', {});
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
  describe('the bar at the top of a frame named by its word', () => {
    const bars = (doc: unknown) => (['tablet', 'desktop'] as const).map((t) => (doc as O).layout.shell.tiers[t].topbar);
    const all = ['brand', 'context', 'palette', 'actions', 'account'];
    const tiers = (doc: unknown) => (doc as O).layout.shell.tiers as O;
    const usual = FULL.layout.shell.tiers as O;
    const quiet = ['account'];
    it('simple, icons and no-menu keep the account menu alone (the bell is in every bar), on a phone too; menu-right keeps the usual bar', () => {
      for (const word of ['simple', 'icons', 'no-menu']) {
        const doc = completeDocument({ layout: { shell: word } });
        expect(bars(doc), word).toEqual([quiet, quiet]);
        expect(tiers(doc).phone, word).toEqual({ ...usual.phone, topbar: quiet });
      }
      expect(tiers(completeDocument({ layout: { shell: 'simple' } })).desktop).toEqual({ ...usual.desktop, topbar: quiet });
      const right = completeDocument({ layout: { shell: 'menu-right' } });
      expect(bars(right)).toEqual([all, all]);
      expect(tiers(right).phone).toBe('inherit');
    });
    it('a design that writes its own frame keeps the parts it names, and all of them where it names none', () => {
      const own = (desktop: O) => completeDocument({ layout: { shell: { tiers: { desktop } } } });
      expect(bars(own({ nav: 'none', topbar: ['context', 'account'] }))).toEqual([['context', 'account'], ['context', 'account']]);
      expect(bars(own({ nav: 'none' }))).toEqual([all, all]);
    });
    it('a design kept before, written out with the whole bar, is not changed by completing or reading it', () => {
      const kept = clone(FULL);
      for (const t of ['tablet', 'desktop']) kept.layout.shell.tiers[t].nav = 'none';
      expect(completeDocument(clone(kept) as never)).toEqual(kept);
      expect(bars(ok(S(kept)).canonical)).toEqual([all, all]);
    });
  });
  it('the result shares nothing with its inputs', () => {
    const n = normalize(FULL, CURRENT.cv);
    const r = resolve(n, n, ALL_SERVED, CURRENT, 'desktop', {});
    (r.shell as O).tiers.desktop.nav = 'none';
    (r.nav as O).more = 'none';
    expect(((n.layout as O).shell as O).tiers.desktop.nav).toBe('list');
    expect((n.nav as O).more).toBe('drawer');
  });
});
