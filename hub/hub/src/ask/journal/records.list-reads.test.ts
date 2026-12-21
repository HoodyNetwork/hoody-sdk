// What one read of the stored chats costs. The dock reads them (dockRead) on every paint while a reply streams, from
// each place that shows a waiting count, so its storage reads must not grow with the number of chats:
//   - records.list() reads the request entries once per computer, however many of its chats it lists;
//   - dockRead reads no entries at all when no chat waits for its session (the only rows it adds);
//   - an engine's view of one chat reads the entries for that chat only once.
// Each listed chat carries its evidence all the same (attach over its computer's entries).
import { afterEach, describe, expect, it } from 'vitest';
import { readStore } from '../data';
import type { AskRecord } from '../logic';
import { ACCOUNT, HANDLE, REALM, slot, world, type World } from '../accept/env';
import { recordsForTests, seedEntryForTests } from './testing';
import { REQ_KEY } from './storage';

let w: World | null = null;
afterEach(() => { w?.dispose(); w = null; });

const hex = (n: number) => 'hx-' + n.toString(16).padStart(32, '0');
const mk = (n: number, o: Partial<AskRecord> = {}): AskRecord =>
  ({ p: slot.project, c: slot.computer, r: REALM, s: 'sess-' + n, t: 'turn-' + n, k1: hex(n), k2: hex(n + 1000), rc: 'custom', n: null, at: 1000 - n, i: null, q: 0, ph: 'completed', l: 'en', ...o }) as AskRecord;
const CHATS = 12;

async function seeded(): Promise<World> {
  const x = world();
  for (let i = 1; i <= CHATS; i++) expect(await x.j.put(HANDLE, mk(i))).toBe('ok');
  // Chat 3 has a turn in flight: its pending key is the record's k2.
  expect(seedEntryForTests(x.j, { k: hex(3 + 1000), kind: 'turn', h: HANDLE, r: REALM, s: 'sess-3', c: hex(3), ct: slot.computer, at: 1 })).toBe('ok');
  return x;
}
const reqReads = (fn: () => void): number => { const before = w!.fs.readsOf(REQ_KEY); fn(); return w!.fs.readsOf(REQ_KEY) - before; };

describe('reading the stored chats', () => {
  it('list() reads the entries once for one computer, and still attaches each chat\'s evidence', async () => {
    w = await seeded();
    let all: ReturnType<ReturnType<typeof recordsForTests>['list']> = [];
    expect(reqReads(() => { all = recordsForTests(w!.j).list(); })).toBe(1);
    expect(all).toHaveLength(CHATS);
    expect(all.find((r) => r.k1 === hex(3))?.w).toBe(true);
    expect(all.filter((r) => r.w).map((r) => r.k1)).toEqual([hex(3)]);
  });

  it('dockRead with no chat waiting for its session reads no entries', async () => {
    w = await seeded();
    let shown: AskRecord[] = [];
    expect(reqReads(() => { shown = (w!.j.dockRead(ACCOUNT, readStore(ACCOUNT)).a[ACCOUNT] ?? []) as AskRecord[]; })).toBe(0);
    // Every chat here has a session: none is a journal-only row of the dock.
    expect(shown).toEqual([]);
  });

  it('dockRead still adds a create that has no session yet, with its evidence', async () => {
    w = await seeded();
    expect(await w.j.put(HANDLE, mk(40, { s: null, t: null }))).toBe('ok');
    let shown: AskRecord[] = [];
    expect(reqReads(() => { shown = (w!.j.dockRead(ACCOUNT, readStore(ACCOUNT)).a[ACCOUNT] ?? []) as AskRecord[]; })).toBe(1);
    expect(shown.map((r) => r.k1)).toEqual([hex(40)]);
  });

  it('an engine\'s view of one chat reads the entries once and returns that chat only', async () => {
    w = await seeded();
    const view = w.j.view(HANDLE, REALM, 'sess-3');
    let recs: AskRecord[] = [];
    expect(reqReads(() => { recs = (view.read(ACCOUNT).a[ACCOUNT] ?? []) as AskRecord[]; })).toBe(1);
    expect(recs.map((r) => r.k1)).toEqual([hex(3)]);
    expect(recs[0]?.w).toBe(true);
  });
});
