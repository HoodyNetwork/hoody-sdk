// agentDrafts.ts: what a turn says to the dashboard agent, and which designs its session's record holds. The records here have
// the shape of the agent's transcript route.
import { describe, expect, it } from 'vitest';
import { draftsOf, HUB_DESIGNER, THEME_TOOL, turnText, wishOf } from './agentDrafts';
import { CURRENT } from '../v3/catalogue';
import { fullPages } from '../v3/documents';
import { dashboardExamples } from '../v3/examples';
import { completeDocument } from '../v3/short';
import type { Json } from '../v3/walk';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const SHOP = dashboardExamples()[0]!.doc as O;
const NOTE: Json = {
  name: 'Note', reason: 'One note.', tiles: [{ id: 'tile-1', title: 'Note', note: { text: 'Open at nine.' } }],
  layout: { pages: { home: { views: { main: { dashboard: { slots: { cards: [{ block: 'tile-1', size: 'm' }] } } } } } } },
};
const C1 = 'a'.repeat(24);
const orders = { own: 'own-1', computer: C1, path: '/shop/orders' };

let n = 0;
const say = (text: string) => ({ role: 'user', blocks: [{ kind: 'text', text }] });
const call = (input: O, output: O | string = { ok: true }, more: O = {}) => {
  const id = `t${++n}`;
  return [
    { role: 'assistant', blocks: [{ kind: 'text', text: 'One moment.' }, { kind: 'tool_use', tool_id: id, tool_name: THEME_TOOL, input: { action: 'draft', ...input }, ...more }] },
    { role: 'user', blocks: [{ kind: 'tool_result', tool_id: id, output: typeof output === 'string' ? output : JSON.stringify(output) }] },
  ];
};
const of = (...messages: O[]) => draftsOf({ messages })!;
const first = turnText({ wish: ' my shop ', turn: 1, language: 'en', computer: C1, open: null });

describe('a turn', () => {
  it('is one line of data and the person\'s own words', () => {
    const [line, empty, words] = first.split('\n');
    expect(JSON.parse(line!.slice(4))).toMatchObject({ turn: 1, language: 'en', computer: C1, current: null, place: null, bindings: [] });
    expect([empty, words]).toEqual(['', 'my shop']);
    expect(wishOf(first)).toBe('my shop');
    expect(wishOf('no data line')).toBe('no data line');
  });
  it('carries the open design in short, meaning the same, and every turn differs', () => {
    const open = { document: SHOP, place: 'home' as const, bindings: [orders] };
    const t = (turn: number) => turnText({ wish: 'bigger', turn, language: 'en', computer: C1, open });
    const data = JSON.parse(t(2).split('\n')[0]!.slice(4)) as O;
    expect(completeDocument(data.current)).toEqual(SHOP);
    expect(data).toMatchObject({ place: 'home', bindings: [orders] });
    expect(t(2)).not.toBe(t(3));
  });
  it('names the agent as the session reports it', () => expect(HUB_DESIGNER).toBe('hub-designer'));
});

describe('the designs of a session', () => {
  it('is the last accepted draft, changes laid on the one before', () => {
    const r = of(say(first), ...call({ document: SHOP, bindings: [orders], cannot: ['No map.'] }), ...call({ document: NOTE }, { ok: false, faults: [] }), ...call({ changes: [{ place: 'tile-5', at: 0 }] }));
    expect(r.gap).toBe(false);
    expect(r.drafts).toHaveLength(1);
    expect(r.drafts[0]).toMatchObject({ nr: 1, place: 'beside', bindings: [{ ...orders, shape: 'values' }], cannot: [], unconnected: ['own-2'] });
    const cards = (d: O) => d.layout.pages.home.views.main.dashboard.slots.cards.map((c: O) => c.block);
    expect(cards(r.drafts[0]!.document)[0]).toBe('home.tile-5');
    expect(cards(r.drafts[0]!.document)).toHaveLength(cards(SHOP).length);
  });
  it('takes up an open design that is as deep as a document can be', () => {
    // A program's page with a card moved inside one of its nests: the document alone has the reader's whole depth.
    const deep = structuredClone(SHOP) as O;
    deep.layout.pages.programs = structuredClone(fullPages(CURRENT).programs) as O;
    const nests = (v: unknown): O[] => (typeof v !== 'object' || v === null ? [] : [...Object.values((v as O).nested ?? {}), ...Object.values(v).flatMap(nests)] as O[]);
    const slot = nests(deep.layout.pages.programs).flatMap((x) => Object.values((x.slots ?? {}) as O)).find((l) => Array.isArray(l) && l.length > 1) as Json[];
    slot.reverse();
    const open = turnText({ wish: 'shorter', turn: 2, language: 'en', computer: C1, open: { document: deep, place: 'home', bindings: [orders] } });
    const r = of(say(open), ...call({ changes: [{ path: 'name', value: 'Short' }] }));
    expect(r).toMatchObject({ gap: false, drafts: [{ place: 'home', document: { name: 'Short' } }] });
    expect(r.drafts[0]!.document).toEqual({ ...deep, name: 'Short' });
  });
  it('begins again from the design a turn opens, and shows none until the agent made one', () => {
    const open = turnText({ wish: 'shorter', turn: 2, language: 'en', computer: C1, open: { document: SHOP, place: 'home', bindings: [orders] } });
    const before = [say(first), ...call({ document: NOTE }), say(open)];
    expect(of(...before)).toEqual({ drafts: [], gap: false });
    const r = of(...before, ...call({ changes: [{ path: 'name', value: 'Shop' }] }));
    expect(r.drafts[0]).toMatchObject({ place: 'home', bindings: [{ own: 'own-1' }], document: { name: 'Shop' } });
  });
  it('begins with none for a wish without an open design, so an older draft is neither shown nor changed', () => {
    const next = turnText({ wish: 'something else', turn: 2, language: 'en', computer: C1, open: null });
    const before = [say(first), ...call({ document: SHOP }), ...call({ document: NOTE, nr: 2 }), say(next)];
    expect(of(...before)).toEqual({ drafts: [], gap: false });
    expect(of(...before, ...call({ document: NOTE })).drafts.map((d) => [d.nr, d.document.name])).toEqual([[1, 'Note']]);
    expect(of(...before, ...call({ changes: [{ path: 'name', value: 'x' }] }))).toEqual({ drafts: [], gap: true });
  });
  it('keeps two dashboards apart by their number', () => {
    const r = of(say(first), ...call({ document: SHOP, nr: 1 }), ...call({ document: NOTE, nr: 2, place: 'screen' }), ...call({ changes: [{ path: 'name', value: 'Wall' }], nr: 2 }));
    expect(r.drafts.map((d) => [d.nr, d.place, d.document.name])).toEqual([[1, 'beside', 'My shop'], [2, 'screen', 'Wall']]);
  });
  it('takes no word for it: a call without an accepted answer, of another tool, or that this Hub refuses, shows nothing', () => {
    expect(of(say(first), call({ document: NOTE })[0]!).drafts).toEqual([]);
    expect(of(say(first), ...call({ document: NOTE }, 'Error: cancelled')).drafts).toEqual([]);
    expect(of(say(first), ...call({ document: NOTE }, { ok: true }, { tool_name: 'other' })).drafts).toEqual([]);
    expect(of(say(first), ...call({ document: { name: 'x' , tiles: 7 } }))).toEqual({ drafts: [], gap: true });
  });
  it('reads an object or a list that was sent as a JSON text, as the tool does', () => {
    const r = of(say(first), ...call({ document: JSON.stringify(SHOP), bindings: JSON.stringify([orders]), place: 'screen' }), ...call({ changes: JSON.stringify([{ path: 'name', value: 'Shop' }]) }));
    expect(r).toMatchObject({ gap: false, drafts: [{ place: 'screen', document: { name: 'Shop' }, bindings: [{ own: 'own-1' }] }] });
  });
  describe('stored with the value of every key named "token" blacked out, as the agent does', () => {
    const stored = (v: Json): Json => JSON.parse(JSON.stringify(v), (k, x: Json) => (k === 'token' ? '[REDACTED]' : x)) as Json;
    const own = { areas: [['side', 'top', 'top'], ['side', 'line', 'line'], ['side', 'main', 'dock']], rows: [{ token: 'topbar-h' }, 'auto', 'fr'] };
    const framed = (desktop: O): O => {
      const d = completeDocument({ ...SHOP, layout: { ...SHOP.layout, shell: 'icons' } } as Json) as O;
      Object.assign(d.layout.shell.tiers.desktop, desktop);
      return d;
    };
    const rows = (d: O) => d.layout.shell.tiers.desktop.rows as Json;
    const design = framed(own);

    it('gives a row of the frame its height back: in a whole design, as an object or a JSON text', () => {
      expect(JSON.stringify(stored(design))).toContain('[REDACTED]');
      for (const document of [stored(design), JSON.stringify(stored(design))]) {
        const r = of(say(first), ...call({ document, place: 'home' }));
        expect(r).toMatchObject({ gap: false, drafts: [{ place: 'home' }] });
        expect(r.drafts[0]!.document).toEqual(design);
      }
    });
    it('and in the open design of a turn, which itself says no such key', () => {
      const line = turnText({ wish: 'green', turn: 2, language: 'en', computer: C1, open: { document: design, place: 'home', bindings: [orders] } });
      expect(line).not.toContain('"token"');
      const older = `HUB ${JSON.stringify(stored({ current: design, place: 'home', bindings: [orders] }))}\n\ngreen`;
      expect(older).toContain('[REDACTED]');
      for (const text of [line, older]) {
        const r = of(say(text), ...call({ changes: [{ path: 'name', value: 'Green' }] }));
        expect(r.gap).toBe(false);
        expect(r.drafts[0]!.document).toEqual({ ...design, name: 'Green' });
      }
    });
    it('and in a change, of the whole list or of one row', () => {
      const start = [say(first), ...call({ document: stored(design), place: 'home' })];
      const at = 'layout.shell.tiers.desktop.rows';
      for (const [path, value] of [[at, own.rows], [`/${at.replaceAll('.', '/')}`, own.rows], [`${at}.0`, own.rows[0]], ['layout.shell.tiers.desktop', design.layout.shell.tiers.desktop]] as [string, Json][]) {
        const r = of(...start, ...call({ changes: stored([{ path, value }, { path: 'name', value: 'New' }]) }));
        expect(r.gap, path).toBe(false);
        expect(r.drafts[0]!.document.name, path).toBe('New');
        expect(rows(r.drafts[0]!.document), path).toEqual(own.rows);
      }
    });
    it('but guesses no width: such a design is a gap', () => {
      const wide = framed({ cols: [{ token: 'sidebar-w' }, 'fr', { runtime: 'dock' }] });
      expect(of(say(first), ...call({ document: wide, place: 'home' }))).toMatchObject({ gap: false, drafts: [{ nr: 1 }] });
      expect(of(say(first), ...call({ document: stored(wide), place: 'home' }))).toEqual({ drafts: [], gap: true });
    });
  });
  it('says when changes have nothing to stand on, until a whole design comes', () => {
    const lost = call({ changes: [{ path: 'name', value: 'x' }] });
    expect(of(...lost)).toEqual({ drafts: [], gap: true });
    expect(of(...lost, ...call({ document: NOTE })).gap).toBe(false);
  });
  it('is null for what is no record', () => {
    for (const x of [null, 7, {}, { messages: 'x' }, { messages: [{ role: 'user' }] }]) expect(draftsOf(x)).toBeNull();
  });
});
