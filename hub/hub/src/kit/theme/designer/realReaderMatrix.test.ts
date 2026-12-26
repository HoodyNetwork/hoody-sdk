// The real-reader matrix: what the prompt's blocks list offers is exactly what
// the real v3 reader takes. Every (block, address, slot, size) the list names is accepted; every size, slot and address
// it does not name, a second copy, and a REQUIRED block left out are refused with their own code and a JSON pointer to
// the very entry, and the repair line the model gets carries both. Built on the Full Hub document, one change at a time.
import { describe, expect, it } from 'vitest';
import { SIZE_CLASSES } from '../v3/catalogue';
import { buildFull } from '../v3/documents';
import { hintFor } from './codes';
import { repairLine } from './loop';
import { designerContract, read } from './v3adapter';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const FULL = buildFull() as O;
const dc = designerContract();
const copy = (): O => JSON.parse(JSON.stringify(FULL)) as O;

/** The screen object at "<view>/<screen>[/<nest>]" of a page. */
function screenAt(d: O, page: string, at: string): O {
  const [view, screen, nest] = at.split('/');
  let s = d.layout.pages[page].views[view!][screen!];
  if (nest) s = s.nested[nest];
  return s as O;
}
/** The value a JSON pointer names in `d` (undefined when it names nothing). */
function at(d: unknown, pointer: string): unknown {
  let x: unknown = d;
  for (const part of pointer.split('/').slice(1)) {
    if (typeof x !== 'object' || x === null) return undefined;
    x = (x as O)[part.replace(/~1/g, '/').replace(/~0/g, '~')];
  }
  return x;
}
const without = (s: O, block: string) => { for (const k of Object.keys(s.slots)) s.slots[k] = (s.slots[k] as O[]).filter((e) => e.block !== block); };
const placed = (block: string, size: string) => ({ block, size, params: 'default' });
/** The place of a tile (`home.tile-1`) is taken only when the document has that tile. */
const withItsTile = (d: O, block: string): void => {
  const id = /\.(tile-\d+)$/.exec(block)?.[1];
  if (id) d.tiles.push({ id, title: 'Mine', note: { text: 'Hello' } });
};

interface Refused { d: O; code: string; path: string }
function refused(d: O): Refused {
  const r = read(JSON.stringify(d));
  if (r.ok) throw new Error('accepted');
  return { d, code: r.code, path: r.path };
}
/** The repair line names the code, the exact path and the code's hint. */
function repairs(r: Refused): void {
  const line = repairLine(r.code, r.path);
  expect(line).toContain(`refused: ${r.code} at ${r.path} `);
  expect(line).toContain(hintFor(r.code));
}

const cases = dc.blocks.flatMap((b) => (b.at ?? []).map((a) => ({ b, a })));

describe('every place and size the blocks list offers is accepted', () => {
  it.each(cases.map(({ b, a }) => [`${b.id} at ${a}`, b, a] as const))('%s', (_n, b, a) => {
    const base = screenAt(FULL, b.page, a);
    const slots = b.slots.filter((s) => s in base.slots);
    expect(slots.length, 'at least one of its slots exists at each of its addresses').toBeGreaterThan(0);
    for (const slot of slots) {
      for (const size of ['default', ...b.sizes]) {
        const d = copy();
        const s = screenAt(d, b.page, a);
        without(s, b.id);
        s.slots[slot].push(placed(b.id, size));
        withItsTile(d, b.id);
        const r = read(JSON.stringify(d));
        expect(r.ok, `${slot}/${size}: ${JSON.stringify(r)}`).toBe(true);
      }
    }
  });
});

describe('everything else is refused with its own code, at the entry itself', () => {
  it.each(cases.map(({ b, a }) => [`${b.id} at ${a}`, b, a] as const))('%s', (_n, b, a) => {
    const base = screenAt(FULL, b.page, a);
    const slot0 = b.slots.find((s) => s in base.slots)!;
    // A size it does not take: size, at that placement's size.
    for (const size of SIZE_CLASSES.filter((s) => !b.sizes.includes(s))) {
      const d = copy();
      const s = screenAt(d, b.page, a);
      without(s, b.id);
      s.slots[slot0].push(placed(b.id, size));
      const r = refused(d);
      expect([r.code, r.path.endsWith('/size'), at(d, r.path)]).toEqual(['size', true, size]);
      repairs(r);
    }
    // A slot of this template that is not its own: place, at that placement's block.
    for (const slot of Object.keys(base.slots).filter((s) => !b.slots.includes(s))) {
      const d = copy();
      const s = screenAt(d, b.page, a);
      without(s, b.id);
      s.slots[slot].push(placed(b.id, 'default'));
      const r = refused(d);
      expect([r.code, r.path.endsWith('/block'), at(d, r.path)]).toEqual(['place', true, b.id]);
      repairs(r);
    }
    // Twice in one arrangement: duplicate, at the second copy.
    if (Object.values(base.slots).some((l) => (l as O[]).some((e) => e.block === b.id))) {
      const d = copy();
      screenAt(d, b.page, a).slots[slot0].push(placed(b.id, 'default'));
      const r = refused(d);
      expect(r.code).toBe('duplicate');
      expect((at(d, r.path) as O).block).toBe(b.id);
      repairs(r);
    }
    // A REQUIRED block left out: required, at the screen's slots.
    if (b.required) {
      const d = copy();
      without(screenAt(d, b.page, a), b.id);
      const r = refused(d);
      expect(r.code).toBe('required');
      expect(at(d, r.path)).toBe(screenAt(d, b.page, a).slots[r.path.split('/').pop()!]);
      repairs(r);
    }
  });

  it('a block at an address that is not its own (another screen or page with a slot of its name): place, at the block', () => {
    const addrs = [...new Set(dc.blocks.flatMap((b) => (b.at ?? []).map((a) => `${b.page}|${a}`)))];
    let n = 0;
    for (const b of dc.blocks) {
      for (const pa of addrs) {
        const [page, a] = pa.split('|') as [string, string];
        if (page === b.page && (b.at ?? []).includes(a)) continue;
        const slot = Object.keys(screenAt(FULL, page, a).slots).find((s) => b.slots.includes(s));
        if (!slot) continue;
        const d = copy();
        screenAt(d, page, a).slots[slot].push(placed(b.id, 'default'));
        const r = refused(d);
        expect([r.code, at(d, r.path)], `${b.id} -> ${page} ${a} ${slot}`).toEqual(['place', b.id]);
        n++;
      }
    }
    expect(n).toBeGreaterThan(100);
  });

  it('an id that is not in the catalogue: id', () => {
    const d = copy();
    screenAt(d, 'home', 'main/dashboard').slots.cards.push(placed('home.nope', 'default'));
    const r = refused(d);
    expect(r.code).toBe('id');
    expect(at(d, r.path)).toBe('home.nope');
    repairs(r);
  });
});
