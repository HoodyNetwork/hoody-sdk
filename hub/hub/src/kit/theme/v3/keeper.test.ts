// Keeping a person's own themes (kept.ts, keeper.ts, connections.ts) against a small vault that can be overtaken by
// another device, lose an answer, or be full.
import { describe, expect, it } from 'vitest';
import { connectionFromBinding, connectionsFor, connectionsFromBindings, connectionsOf, type OwnConnection } from './connections';
import { dashboardExamples } from './examples';
import { createKeeper, VaultTrouble, type Kept, type Opened, type VaultPort, type VaultWhy } from './keeper';
import { bytesOf, drawnOf, fileNameOf, freeName, GONE_MAX, idOfKey, isThemeId, KEPT_MAX, LIST_KEY, newThemeId, NO_LIST, readList, readTheme, readThemeFile, ROOM, themeFile, themeKey, type KeptList } from './kept';
import { canonicalText, readStored } from './read';
import type { Json } from './walk';

type O = Record<string, Json>;
const PC = 'a'.repeat(24);
const shop = (): O => {
  const r = readStored(canonicalText(dashboardExamples()[0]!.doc));
  if (!r.ok) throw new Error(`${r.code} at ${r.path}`);
  return r.canonical as O;
};
const named = (name: string): O => ({ ...shop(), name });
const script = (path: string, shape: 'values' | 'script' = 'values'): OwnConnection => ({ shape, computer: PC, folder: 1, path });

/** `before(op, key)` runs before each request: it may write (another device) or answer with what the request then does. */
function vaultOf(start: Record<string, string> = {}) {
  const kept = new Map(Object.entries(start).map(([k, value], i) => [k, { value, etag: `"s${i}"` }]));
  const log: string[] = [];
  let n = 0;
  let before: (op: string, key: string) => VaultWhy | 'lost' | 'landed' | void = () => undefined;
  const set = (key: string, value: string): void => void kept.set(key, { value, etag: `"e${++n}"` });
  const ask = (op: string, key: string): boolean => {
    log.push(`${op} ${key}`);
    const f = before(op, key);
    if (f === 'landed') return true;
    if (f) throw new VaultTrouble(f === 'lost' ? 'unknown' : f);
    return false;
  };
  const port: VaultPort = {
    read: async (key) => { ask('read', key); return kept.get(key) ?? null; },
    write: async (key, value, on) => {
      const lost = ask('write', key);
      if ((kept.get(key)?.etag ?? null) !== on) throw new VaultTrouble('changed');
      set(key, value);
      if (lost) throw new VaultTrouble('unknown');
    },
    remove: async (key) => { ask('remove', key); kept.delete(key); },
    names: async () => { ask('names', ''); return [...kept.keys()]; },
  };
  return { port, kept, log, set, on: (f: typeof before) => { before = f; }, list: (): O => JSON.parse(kept.get(LIST_KEY)!.value) as O, record: (id: string): O => JSON.parse(kept.get(themeKey(id))!.value) as O };
}
type Vault = ReturnType<typeof vaultOf>;
function keeperOn(v: Vault, first = 0) {
  let id = first;
  let t = 1000;
  return createKeeper({ vault: v.port, now: () => ++t, newId: () => `t${String(++id).padStart(7, '0')}` });
}
const idAt = (n: number): string => `t${String(n).padStart(7, '0')}`;
const yes = (r: Kept): { id: string; list: KeptList; undo: boolean } => { if (!r.ok) throw new Error(r.why); return { id: r.id, list: r.list ?? NO_LIST, undo: r.undo }; };
const opened = (r: Opened): Extract<Opened, { ok: true }> => { if (!r.ok) throw new Error(r.why); return r; };
const entry = (l: KeptList, id: string) => l.entries.find((e) => e.id === id);
const theme = (name: string, o: { place?: 'beside' | 'screen' | 'home'; draft?: boolean } = {}) => ({ name, place: o.place ?? ('beside' as const), draft: o.draft ?? false, document: named(name), connections: {} });

describe('a theme is kept', () => {
  it('its key first, then the list; read back it is the same document', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const r = yes(await k.create({ ...theme('My shop'), connections: { 'own-1': script('/shop/orders') } }));
    expect(v.log.filter((x) => x.startsWith('write'))).toEqual([`write ${themeKey(r.id)}`, `write ${LIST_KEY}`]);
    const o = opened(await k.open(r.id));
    expect(canonicalText(o.theme.document)).toBe(canonicalText(named('My shop')));
    expect(o.theme.connections).toEqual({ 'own-1': script('/shop/orders') });
    expect(entry(r.list, r.id)).toMatchObject({ name: 'My shop', place: 'beside', draft: false, gone: null, bytes: bytesOf(v.kept.get(themeKey(r.id))!.value) });
  });
  it('a second one of the same name gets a number, a rename to a taken name is refused', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    yes(await k.create(theme('My shop')));
    const two = yes(await k.create(theme('my SHOP')));
    expect(entry(two.list, two.id)?.name).toBe('my SHOP 2');
    expect(await k.rename(two.id, 'MY shop')).toMatchObject({ ok: false, why: 'name' });
    expect(await k.rename(two.id, '  ')).toMatchObject({ ok: false, why: 'name' });
    expect(await k.rename(two.id, 'Wall')).toMatchObject({ ok: true });
  });
  it('a change keeps the version before, undo brings it back, undo again the change', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    expect(yes(await k.change(opened(await k.open(id)), { document: named('Two'), connections: {} })).undo).toBe(true);
    yes(await k.undo(id));
    expect((opened(await k.open(id)).theme.document as O).name).toBe('One');
    yes(await k.undo(id));
    expect((opened(await k.open(id)).theme.document as O).name).toBe('Two');
  });
  it('keys a later version adds are written back', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    v.set(LIST_KEY, JSON.stringify({ ...v.list(), colour: 'red', themes: (v.list().themes as O[]).map((x) => ({ ...x, star: 1 })) }));
    v.set(themeKey(id), JSON.stringify({ ...v.record(id), from: 'x' }));
    yes(await k.change(opened(await k.open(id)), { document: named('Two'), connections: {} }));
    expect(v.list()).toMatchObject({ colour: 'red', themes: [{ star: 1 }] });
    expect(v.record(id)).toMatchObject({ from: 'x' });
  });
});

describe('which one is on', () => {
  it('only a kept `home` theme; `beside` never touches it; a deleted one gives Full', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const home = yes(await k.create(theme('Calm', { place: 'home', draft: true })));
    expect(drawnOf(`own:${home.id}`, home.list)).toEqual({ k: 'full', why: 'draft' });
    const on = await k.use(home.id);
    expect(on.ok && drawnOf(on.list.active, on.list)).toEqual({ k: 'own', id: home.id });
    const beside = yes(await k.create(theme('Shop', { draft: true })));
    const both = await k.use(beside.id);
    expect(both.ok && both.list.active).toBe(`own:${home.id}`);
    expect(both.ok && entry(both.list, beside.id)?.draft).toBe(false);
    const off = await k.remove(home.id);
    expect(off.ok && off.list.active).toBe('full');
  });
  it.each([
    [null, { k: 'full' }], ['full', { k: 'full' }], ['simple', { k: 'simple' }],
    ['own:zzzzzzzz', { k: 'full', why: 'missing' }], ['own:', { k: 'full', why: 'unknown' }], ['later', { k: 'full', why: 'unknown' }],
  ])('the word %s', (word, is) => {
    expect(drawnOf(word, { entries: [], active: word, raw: {} })).toEqual(is);
  });
});

describe('deleting', () => {
  it('only marks it: brought back, everything is there', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    await k.remove(id);
    expect(v.kept.has(themeKey(id))).toBe(true);
    const back = await k.bringBack(id);
    expect(back.ok && entry(back.list, id)?.gone).toBe(null);
  });
  it('for good: the list first, then the key; brought back elsewhere meanwhile, nothing is removed', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    await k.remove(id);
    let once = true;
    v.on((op, key) => {
      if (op !== 'write' || key !== LIST_KEY || !once) return;
      once = false;
      v.set(LIST_KEY, JSON.stringify({ ...v.list(), themes: (v.list().themes as O[]).map(({ gone: _gone, ...x }) => x) }));
    });
    await k.removeForGood(id);
    expect(v.kept.has(themeKey(id))).toBe(true);
    v.on(() => undefined);
    await k.remove(id);
    v.log.length = 0;
    await k.removeForGood(id);
    expect(v.log.filter((x) => !x.startsWith('read'))).toEqual([`write ${LIST_KEY}`, `remove ${themeKey(id)}`]);
    expect(v.list().themes).toEqual([]);
  });
  it(`the longest deleted goes when more than ${GONE_MAX} are`, async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    for (let i = 0; i <= GONE_MAX; i++) {
      const { id } = yes(await k.create(theme(`T${i}`)));
      expect(await k.remove(id)).toMatchObject({ ok: true });
    }
    expect((v.list().themes as O[]).map((x) => x.id)).toEqual(Array.from({ length: GONE_MAX }, (_, i) => idAt(i + 2)));
    expect(v.kept.has(themeKey(idAt(1)))).toBe(false);
  });
});

describe('two devices', () => {
  it('each keeps a theme at the same moment: both are on the list', async () => {
    const v = vaultOf();
    const [a, b] = [keeperOn(v), keeperOn(v, 50)];
    yes(await a.create(theme('First')));
    let once = true;
    let other: Promise<Kept> | null = null;
    const write = v.port.write;
    v.port.write = async (key, value, on) => {
      if (key === LIST_KEY && once) {
        once = false;
        other = b.create(theme('Theirs'));
        await other;
      }
      return write(key, value, on);
    };
    yes(await a.create(theme('Mine')));
    yes(await other!);
    expect((v.list().themes as O[]).map((x) => x.name)).toEqual(['First', 'Theirs', 'Mine']);
  });
  it('the same document: the second is told, and nothing of the first is lost', async () => {
    const v = vaultOf();
    const [a, b] = [keeperOn(v), keeperOn(v)];
    const { id } = yes(await a.create(theme('One')));
    const [seenA, seenB] = [opened(await a.open(id)), opened(await b.open(id))];
    yes(await a.change(seenA, { document: named('A'), connections: {} }));
    expect(await b.change(seenB, { document: named('B'), connections: {} })).toMatchObject({ ok: false, why: 'changed', id });
    expect((v.record(id).document as O).name).toBe('A');
  });
  it('a theme deleted elsewhere is not changed', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    const seen = opened(await k.open(id));
    await k.remove(id);
    expect(await k.change(seen, { document: named('B'), connections: {} })).toMatchObject({ ok: false, why: 'gone' });
    expect((v.record(id).document as O).name).toBe('One');
  });
  it('a choice behind an entry is laid on their change, never on an entry of another shape', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const doc = shop();
    const own = (doc.own as O[])[0]!;
    const { id } = yes(await k.create({ ...theme('Shop'), document: doc }));
    let once = true;
    v.on((op, key) => {
      if (op !== 'write' || key !== themeKey(id) || !once) return;
      once = false;
      v.set(key, JSON.stringify({ ...v.record(id), connections: { 'own-8': script('/theirs') } }));
    });
    yes(await k.connect(id, own.id as string, script('/mine', own.shape as 'values')));
    expect(v.record(id).connections).toEqual({ 'own-8': script('/theirs'), [own.id as string]: script('/mine', own.shape as 'values') });
    expect(await k.connect(id, own.id as string, script('/deploy', 'script'))).toMatchObject({ ok: false, why: 'changed' });
  });
});

describe('what was ever connected', () => {
  /** A kept theme whose document has the entry `own` of the shape `values`. */
  const kept = async (connections: Record<string, OwnConnection> = {}) => {
    const v = vaultOf();
    const k = keeperOn(v);
    const document = shop();
    const own = (document.own as O[]).find((e) => e.shape === 'values')!.id as string;
    const { id } = yes(await k.create({ ...theme('Shop'), document, connections }));
    const ever = async () => opened(await k.open(id)).theme.everConnected;
    const writes = () => v.log.filter((x) => x === `write ${themeKey(id)}`).length;
    return { v, k, id, own, document, ever, writes };
  };
  it('stays after a disconnect, and is written with the choice itself, once', async () => {
    const { v, k, id, own, ever, writes } = await kept();
    expect(await ever()).toEqual([]);
    const had = writes();
    yes(await k.connect(id, own, script('/a')));
    expect(writes()).toBe(had + 1);
    expect(v.record(id).everConnected).toEqual([own]);
    yes(await k.connect(id, own, null));
    yes(await k.connect(id, own, script('/b')));
    yes(await k.connect(id, own, null));
    expect(v.record(id)).toMatchObject({ connections: {}, everConnected: [own] });
    expect(await ever()).toEqual([own]);
  });
  it('a disconnect of what was never connected adds nothing', async () => {
    const { k, id, own, ever } = await kept();
    yes(await k.connect(id, own, null));
    expect(await ever()).toEqual([]);
  });
  it('what a new theme or a change brings is on it; an entry that leaves the document stays', async () => {
    const { v, k, id, ever } = await kept({ 'own-1': script('/a') });
    expect(v.record(id).everConnected).toEqual(['own-1']);
    yes(await k.change(opened(await k.open(id)), { document: { ...shop(), own: [], tiles: [] }, connections: {} }));
    expect(await ever()).toEqual(['own-1']);
    yes(await k.change(opened(await k.open(id)), { document: shop(), connections: { 'own-2': script('/b') } }));
    expect(await ever()).toEqual(['own-1', 'own-2']);
  });
  it('the version before, brought back, shortens nothing', async () => {
    const { v, k, id, own, ever } = await kept();
    yes(await k.change(opened(await k.open(id)), { document: named('Two'), connections: {} }));
    yes(await k.connect(id, own, script('/a')));
    yes(await k.undo(id));
    expect(v.record(id).connections).toEqual({});
    expect(await ever()).toEqual([own]);
    expect(v.record(id).before).not.toHaveProperty('everConnected');
  });
  it('a stored connection that does not read counts, and still does once the theme was written again', async () => {
    const { v, k, id, ever } = await kept();
    v.set(themeKey(id), JSON.stringify({ ...v.record(id), connections: { 'own-3': { shape: 'later' } } }));
    expect(opened(await k.open(id)).theme.connections).toEqual({});
    expect(await ever()).toEqual(['own-3']);
    yes(await k.change(opened(await k.open(id)), { document: named('Two'), connections: {} }));
    expect(v.record(id)).toMatchObject({ connections: {}, everConnected: ['own-3'] });
  });
  it('a record without the list says it by both its versions; a list keeps only ids, each once', () => {
    const read = (o: O) => {
      const r = readTheme(JSON.stringify({ v: 1, id: 'aaaaaaaa', document: {}, ...o }), 'aaaaaaaa');
      return r.k === 'broken' ? null : r.theme.everConnected;
    };
    const both = { connections: { 'own-1': null }, before: { at: 1, document: {}, connections: { 'own-2': {}, 'own-1': {} } } };
    expect([...read(both)!].sort()).toEqual(['own-1', 'own-2']);
    expect([...read({ ...both, everConnected: 'own-4' })!].sort()).toEqual(['own-1', 'own-2']);
    expect(read({ ...both, everConnected: ['own-4', 7, 'x', 'own-4'] })).toEqual(['own-4', 'own-1']);
    expect(read({})).toEqual([]);
  });
  it('a file does not carry it', () => {
    expect(themeFile('Shop', 'home', shop())).not.toContain('everConnected');
  });
});

describe('an answer that never came', () => {
  it('the theme landed: found by reading, listed, sent once', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    v.on((op, key) => (op === 'write' && key !== LIST_KEY ? 'landed' : undefined));
    const r = yes(await k.create(theme('One')));
    expect(v.log.filter((x) => x === `write ${themeKey(r.id)}`)).toHaveLength(1);
    expect(v.list().themes).toHaveLength(1);
  });
  it('it did not land: unknown, and "again" reads, never sends it again', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    v.on((op) => (op === 'write' ? 'lost' : undefined));
    const r = await k.create(theme('One'));
    expect(r).toMatchObject({ ok: false, why: 'unknown' });
    v.on(() => undefined);
    v.log.length = 0;
    expect(await (r as { again: () => Promise<Kept> }).again()).toMatchObject({ ok: false, why: 'unknown' });
    expect(v.log).toEqual([`read ${themeKey(idAt(1))}`]);
  });
  it('the list landed: done', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    v.on((op, key) => (op === 'write' && key === LIST_KEY && v.kept.has(LIST_KEY) ? 'landed' : undefined));
    const { id } = yes(await k.create(theme('One')));
    expect(await k.rename(id, 'Two')).toMatchObject({ ok: true });
    expect((v.list().themes as O[])[0]!.name).toBe('Two');
  });
  it('stored but not listed: said so, and "again" lists it', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    v.on((op, key) => (op === 'write' && key === LIST_KEY ? 'failed' : undefined));
    const r = await k.create(theme('One'));
    expect(r).toMatchObject({ ok: false, why: 'unlisted', id: idAt(1) });
    v.on(() => undefined);
    expect(yes(await (r as { again: () => Promise<Kept> }).again()).list.entries).toHaveLength(1);
  });
});

describe('room', () => {
  const filler = (id: string, bytes: number, o: O = {}): O => ({ id, name: id, place: 'beside', at: 1, bytes, ...o });
  const full = (themes: O[]): Vault => vaultOf({ [LIST_KEY]: JSON.stringify({ v: 1, themes }), ...Object.fromEntries(themes.map((x) => [themeKey(x.id as string), '{}'])) });
  it('full: nothing is written, and no kept theme or draft goes', async () => {
    const v = full([filler('aaaaaaaa', ROOM - 3000), filler('bbbbbbbb', 10, { draft: true })]);
    expect(await keeperOn(v).create(theme('One'))).toMatchObject({ ok: false, why: 'full' });
    expect(v.log).toEqual([`read ${LIST_KEY}`]);
  });
  it('the longest deleted make room, and only as many as needed', async () => {
    const v = full([filler('aaaaaaaa', ROOM - 20_000, { gone: 2 }), filler('bbbbbbbb', 8000, { gone: 1 }), filler('cccccccc', 9000)]);
    const r = yes(await keeperOn(v).create(theme('One')));
    expect(r.list.entries.map((e) => e.id)).toEqual(['aaaaaaaa', 'cccccccc', idAt(1)]);
    expect([v.kept.has(themeKey('aaaaaaaa')), v.kept.has(themeKey('bbbbbbbb'))]).toEqual([true, false]);
  });
  it('a change without room for the version before is stored without it, and says so', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    const bytes = (v.list().themes as O[])[0]!.bytes as number;
    v.set(LIST_KEY, JSON.stringify({ ...v.list(), themes: [...(v.list().themes as O[]), filler('aaaaaaaa', ROOM - bytes - 800)] }));
    expect(yes(await k.change(opened(await k.open(id)), { document: named('Two'), connections: {} })).undo).toBe(false);
    expect(v.record(id).before).toBeUndefined();
  });
  it('the vault itself is full: its own word, nothing listed', async () => {
    const v = vaultOf();
    v.on((op) => (op === 'write' ? 'room' : undefined));
    expect(await keeperOn(v).create(theme('One'))).toMatchObject({ ok: false, why: 'room' });
    expect(v.kept.size).toBe(0);
  });
  it(`at most ${KEPT_MAX}`, async () => {
    const v = full(Array.from({ length: KEPT_MAX }, (_, i) => filler(`aaaaaa${String(i).padStart(2, '0')}`, 10)));
    expect(await keeperOn(v).create(theme('One'))).toMatchObject({ ok: false, why: 'many' });
  });
});

describe('broken, missing, newer', () => {
  it.each([['no JSON', '{'], ['no list', '{"v":1}'], ['no version', '{"themes":[]}'], ['a text', '"x"']])('a list that is %s is not written over; repair finds the themes', async (_what, text) => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    v.set(LIST_KEY, text);
    expect(await k.rename(id, 'Two')).toMatchObject({ ok: false, why: 'broken' });
    expect(await k.create(theme('Three'))).toMatchObject({ ok: false, why: 'broken' });
    expect(v.kept.get(LIST_KEY)!.value).toBe(text);
    const r = await k.repair();
    expect(r.ok && r.list.entries.map((e) => e.name)).toEqual(['One']);
  });
  it('a list somebody deleted: the next theme brings the others back', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    yes(await k.create(theme('One')));
    v.kept.delete(LIST_KEY);
    expect(yes(await k.create(theme('Two'))).list.entries.map((e) => e.name)).toEqual(['One', 'Two']);
  });
  it('a list somebody deleted: a pick of Simple brings the themes back too; without its mark none is taken out for good', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    yes(await k.create(theme('One')));
    const two = yes(await k.create(theme('Two')));
    v.kept.delete(LIST_KEY);
    const r = await k.switchTo('simple');
    expect(r.ok && [r.list.active, r.list.entries.map((e) => e.name)]).toEqual(['simple', ['One', 'Two']]);
    v.kept.delete(LIST_KEY);
    await k.removeForGood(two.id);
    expect((v.list().themes as O[]).map((x) => x.name)).toEqual(['One', 'Two']);
    expect(v.kept.has(themeKey(two.id))).toBe(true);
  });
  it('a newer list or theme is read and never written over', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    v.set(themeKey(id), JSON.stringify({ ...v.record(id), v: 2 }));
    const o = opened(await k.open(id));
    expect(o.newer).toBe(true);
    expect(await k.change(o, { document: named('Two'), connections: {} })).toMatchObject({ ok: false, why: 'newer' });
    expect(await k.connect(id, 'own-1', null)).toMatchObject({ ok: false, why: 'newer' });
    v.set(LIST_KEY, JSON.stringify({ ...v.list(), v: 2 }));
    expect(await k.remove(id)).toMatchObject({ ok: false, why: 'newer' });
    expect(readList(v.kept.get(LIST_KEY)!.value)).toMatchObject({ k: 'newer', list: { entries: [{ id }] } });
  });
  it('one wrong entry hides itself only, and is written back', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    const odd = { id: 'x', what: true };
    v.set(LIST_KEY, JSON.stringify({ ...v.list(), themes: [odd, ...(v.list().themes as O[])] }));
    expect(await k.rename(id, 'Two')).toMatchObject({ ok: true });
    expect((v.list().themes as Json[])[0]).toEqual(odd);
  });
  it('a value without a version tag is not written over', async () => {
    const v = vaultOf();
    const k = keeperOn(v);
    const { id } = yes(await k.create(theme('One')));
    const read = v.port.read;
    v.port.read = async (key) => { const s = await read(key); return s && { ...s, etag: null }; };
    expect(await k.rename(id, 'Two')).toMatchObject({ ok: false, why: 'failed' });
    expect(await k.change(opened(await k.open(id)), { document: named('Two'), connections: {} })).toMatchObject({ ok: false, why: 'failed' });
  });
  it('a broken theme keeps its text', async () => {
    const v = vaultOf({ [themeKey('aaaaaaaa')]: '{oh' });
    expect(await keeperOn(v).open('aaaaaaaa')).toEqual({ ok: false, why: 'broken', text: '{oh' });
    expect(readTheme('{"v":1,"id":"bbbbbbbb","document":{}}', 'aaaaaaaa')).toEqual({ k: 'broken' });
  });
});

describe('a file', () => {
  it('names no computer and comes back as the same dashboard', () => {
    const text = themeFile('My shop', 'screen', named('Old name'));
    expect(text).not.toContain(PC);
    const r = readThemeFile(text);
    expect(r).toMatchObject({ ok: true, name: 'My shop', place: 'screen' });
    expect(r.ok && canonicalText(r.read.canonical)).toBe(canonicalText(named('My shop')));
  });
  it('a bare document too; anything else says why', () => {
    expect(readThemeFile(canonicalText(named('Bare')))).toMatchObject({ ok: true, name: 'Bare', place: 'beside' });
    expect(readThemeFile('{"a":1}')).toEqual({ ok: false, why: 'kind' });
    expect(readThemeFile('x'.repeat(70_000))).toEqual({ ok: false, why: 'size' });
    expect(readThemeFile(JSON.stringify({ kind: 'hoody-theme', v: 2, document: {} }))).toEqual({ ok: false, why: 'newer' });
    expect(readThemeFile(canonicalText({ ...named('N'), cv: 99 }))).toEqual({ ok: false, why: 'newer' });
    expect(readThemeFile(canonicalText({ ...named('N'), look: 'pink' }))).toMatchObject({ ok: false, why: 'refused' });
  });
  it.each([['My shop!', 'My-shop'], ['../../x', 'x'], ['متجري', 'متجري'], ['***', 'theme']])('the file of %s', (name, file) => {
    expect(fileNameOf(name)).toBe(`${file}.hoody-theme.json`);
  });
});

describe('connections', () => {
  const realm = 'b'.repeat(24);
  it('hold for the shape they were chosen for', () => {
    const all = { 'own-1': script('/deploy', 'script') };
    expect(connectionsFor([{ id: 'own-1', shape: 'script' }], all)).toEqual(all);
    expect(connectionsFor([{ id: 'own-1', shape: 'values' }], all)).toEqual({});
  });
  it.each<[Json, OwnConnection | null]>([
    [{ own: 'own-1', shape: 'values', computer: PC, path: '/a' }, script('/a')],
    [{ own: 'own-1', shape: 'page', computer: PC, path: '/a', port: 3000 }, { shape: 'page', computer: PC, at: { http: 3000 }, path: '/a' }],
    [{ own: 'own-1', shape: 'page', computer: PC, path: '/a' }, { shape: 'page', computer: PC, at: { exec: 1 }, path: '/a' }],
    [{ own: 'own-1', shape: 'program', computer: PC, program: 'web' }, null],
    [{ own: 'own-1', shape: 'program', computer: PC, program: '12' }, { shape: 'program', computer: PC, program: '12' }],
    [{ own: 'own-1', shape: 'bot', computer: PC, bot: 'ada' }, null],
    [{ own: 'own-1', shape: 'bot', computer: PC, realm, bot: 'ada' }, { shape: 'bot', computer: PC, realm, bot: 'ada' }],
    [{ own: 'own-1', shape: 'values', computer: PC, path: '/api/v1/x' }, null],
  ])('a binding %#', (binding, is) => {
    expect(connectionFromBinding(binding)).toEqual(is);
    const { shape } = binding as { shape: 'values' };
    expect(connectionsFromBindings([{ id: 'own-1', shape }], [binding])).toEqual(is ? { 'own-1': is } : {});
  });
  it('one that does not read is left out', () => {
    expect(connectionsOf({ 'own-1': script('/a'), 'own-2': { shape: 'values' }, other: script('/b') })).toEqual({ 'own-1': script('/a') });
  });
});

it('ids and names', () => {
  expect(isThemeId(newThemeId())).toBe(true);
  expect(newThemeId((n) => new Uint8Array(n).map((_, i) => (i % 2 ? 255 : i)))).toBe('acegikmo');
  expect([idOfKey(themeKey('aaaaaaaa')), idOfKey(LIST_KEY), idOfKey('hoody.hub-theme.A')]).toEqual(['aaaaaaaa', null, null]);
  expect([...freeName('x'.repeat(32), ['X'.repeat(32)])]).toHaveLength(32);
});
