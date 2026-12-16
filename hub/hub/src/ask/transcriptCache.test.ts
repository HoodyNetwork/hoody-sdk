// transcriptCache.test.ts: the saved copy of a chat, over the real crypt store (memory vault, real WebCrypto)
// and a map for the rows: sealed per account and chat, only finished blocks, capped, purged, and never opened by another
// account's key.
import { beforeEach, describe, expect, it } from 'vitest';
import { setIdentity } from '@core/ctx';
import { memoryVault } from '@core/crypt/memory-vault';
import { cryptIdleForTests, cryptReady, forgetThisBrowser, openBlob, resetCryptForTests, sealBlob } from '@core/cryptStore';
import { runAuthPurge } from '@core/realm';
import { boot, OTHER, UID } from '@core/test/env';
import type { ConvBlock, ConvRef } from '@kit/agent/source';
import { addrOf, CACHE_BYTES, CACHE_MAX, CACHE_SLOT, cacheStamp, forgetCached, GONE, idbCacheStore, keepsNewer, readCached, setCacheStoreForTests, setSealForTests, storeDocument, cacheAccount, type CacheRow, type CacheStore } from './transcriptCache';

function cacheBlocks(blocks: readonly ConvBlock[]): ConvBlock[] {
  const out: ConvBlock[] = [];
  for (const b of blocks) {
    // A message keeps its note (Not sent, did not take, not delivered: the copy never shows an undelivered message as
    // delivered) and its files' facts (kind, name, size line), never their address or any request or action.
    if (b.k === 'user') out.push({ k: 'user', key: b.key, text: b.text, at: b.at,
      ...(b.files?.length ? { files: b.files.map((x) => ({ id: x.id, kind: x.kind, name: x.name, ...(x.meta !== undefined ? { meta: x.meta } : {}) })) } : {}),
      ...(b.note ? { note: { text: b.note.text, ...(b.note.bad ? { bad: true } : {}) } } : {}) });
    // Every finished reply, an earlier part of a turn (final false) too: the chat is settled, so none is still streaming.
    else if (b.k === 'reply') { if (!b.streaming) out.push({ k: 'reply', key: b.key, text: b.text, streaming: false, final: b.final, cost: b.cost, at: b.at, ...(b.cut ? { cut: b.cut } : {}) }); }
    else if (b.k === 'steps') { if (b.state !== 'running' && b.rows.every((r) => r.state !== 'running')) out.push({ k: 'steps', key: b.key, label: b.label, state: b.state, rows: b.rows.map((r) => ({ ...r })) }); }
    else if (b.k === 'decided') out.push({ k: 'decided', key: b.key, d: { ...b.d } });
    else if (b.k === 'summary') out.push({ k: 'summary', key: b.key, text: b.text });
    else if (b.k === 'line' && b.key !== 'reach' && b.key !== 'dormant') out.push({ k: 'line', key: b.key, text: b.text, tone: b.tone });
  }
  return out;
}

// Construct an earlier browser document to exercise migration and encryption.
function writeCached(ref: ConvRef, blocks: readonly ConvBlock[], at = Date.now(), uid = cacheAccount(), stamp = cacheStamp(ref)): Promise<boolean> {
  const kept = cacheBlocks(blocks);
  return storeDocument(ref, kept.length ? JSON.stringify({ v: 1, at, blocks: kept }) : '', at, uid, stamp);
}

function mapStore(): CacheStore & { rows: Map<string, CacheRow> } {
  const rows = new Map<string, CacheRow>();
  return {
    rows,
    get: async (id) => rows.get(id) ?? null,
    // The store's contract (what IndexedDB's one read-write transaction does): a row never replaces a newer one or a deletion.
    put: async (row) => { if (!keepsNewer(rows.get(row.id) ?? null, row)) return false; rows.set(row.id, row); return true; },
    list: async () => [...rows.values()].map(addrOf),
    del: async (ids) => { for (const id of ids) rows.delete(id); },
    clear: async () => { rows.clear(); },
  };
}

const REF: ConvRef = { computer: 'atlas.1234', realm: 'global', sid: 's-1' };
const BLOCKS: ConvBlock[] = [
  { k: 'user', key: 'u1', text: 'Fix the checkout tests', at: 1, req: { id: 'r1' } as never, actions: [], files: [{ id: 'f1', kind: 'text', name: 'a.txt', url: 'blob:x' }] },
  { k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 's1', state: 'ok', verb: 'Run', summary: 'npm test' }] },
  { k: 'reply', key: 'r1', text: 'All green.', streaming: false, final: true, cost: null, at: 2 },
];
let store = mapStore();
const show = async (id: string | null) => { setIdentity(id === null ? null : { id, banned: false }); await cryptReady(); await cryptIdleForTests(); };

beforeEach(async () => {
  boot();
  resetCryptForTests(memoryVault(), { newPage: true });
  await cryptReady();
  await cryptIdleForTests();
  store = mapStore();
  setCacheStoreForTests(store);
});

describe('a copy written before the source hid keys in step words', () => {
  it('reads back with a key in a step\'s words or in why it failed hidden, the rest as written', async () => {
    const KEY = 'sk-live0123456789abcdef';
    await writeCached(REF, [
      { k: 'steps', key: 't1', label: '1 step', state: 'failed', rows: [{ id: 's1', state: 'failed', verb: 'Run', summary: `$ curl -H "x: ${KEY}" https://example.com`, note: `Error: key ${KEY} was refused` }] },
      { k: 'reply', key: 'r1', text: 'Checked.', streaming: false, final: true, cost: null, at: 2 },
    ], 1000);
    const got = await readCached(REF);
    const steps = got?.blocks.find((b) => b.k === 'steps') as Extract<ConvBlock, { k: 'steps' }> | undefined;
    expect(JSON.stringify(got?.blocks ?? null)).not.toContain(KEY);
    // What is around the key is shown as written.
    expect(steps?.rows[0]?.summary).toContain('https://example.com');
    expect(steps?.rows[0]?.summary).toContain('[hidden]');
    expect(steps?.rows[0]?.note).toContain('was refused');
    expect(steps?.rows[0]?.note).toContain('[hidden]');
    expect(steps?.label).toBe('1 step');
  });
});

describe('a saved copy', () => {
  it('reads back for the same account and chat, sealed: the row holds no transcript text', async () => {
    await writeCached(REF, BLOCKS, 1000);
    expect(store.rows.size).toBe(1);
    expect(JSON.stringify([...store.rows.values()])).not.toContain('checkout');
    const got = await readCached(REF);
    expect(got?.at).toBe(1000);
    expect(got?.blocks.map((b) => b.k)).toEqual(['user', 'steps', 'reply']);
    expect(await readCached({ ...REF, sid: 's-2' })).toBeNull();
  });

  it('keeps nothing that names a request, an action or a file\'s address, and no block still running or streaming', () => {
    const kept = cacheBlocks([
      ...BLOCKS,
      { k: 'reply', key: 'r2', text: 'Working', streaming: true, final: false, cost: null, at: null },
      { k: 'steps', key: 't2', label: '1 step', state: 'running', rows: [{ id: 's2', state: 'running', verb: 'Run' }] },
      { k: 'line', key: 'reach', text: "Can't reach", tone: 'bad' },
    ]);
    expect(kept.map((b) => b.key)).toEqual(['u1', 't1', 'r1']);
    expect(kept[0], 'no request, actions or file url').toEqual({ k: 'user', key: 'u1', text: 'Fix the checkout tests', at: 1, files: [{ id: 'f1', kind: 'text', name: 'a.txt' }] });
  });

  it('another account\'s key never opens it: the envelope reads null for OTHER, and OTHER sees no copy (the row goes)', async () => {
    const sealed = await sealBlob(CACHE_SLOT, 'chat', 'secret transcript');
    expect(sealed?.uid).toBe(UID);
    expect(await openBlob(UID, CACHE_SLOT, 'chat', sealed!.env)).toBe('secret transcript');
    expect(await openBlob(UID, CACHE_SLOT, 'another chat', sealed!.env), 'another chat\'s slot').toBeNull();
    await writeCached(REF, BLOCKS);
    await show(OTHER);
    expect(await openBlob(OTHER, CACHE_SLOT, 'chat', sealed!.env)).toBeNull();
    expect(await openBlob(UID, CACHE_SLOT, 'chat', sealed!.env), 'not the shown account').toBeNull();
    expect(await readCached(REF)).toBeNull();
    expect(store.rows.size, 'an account switch removes the other account\'s rows').toBe(0);
  });

  it('a copy over CACHE_BYTES is not kept, and the chat\'s earlier copy goes (never a cut one)', async () => {
    await writeCached(REF, BLOCKS);
    expect(store.rows.size).toBe(1);
    await writeCached(REF, [{ k: 'reply', key: 'big', text: 'x'.repeat(CACHE_BYTES), streaming: false, final: true, cost: null, at: 3 }]);
    // The chat's row is an empty one now (no copy as of that view): nothing reads back, nothing of the transcript is kept.
    expect(await readCached(REF)).toBeNull();
    expect([...store.rows.values()].map((r) => r.env)).toEqual([null]);
  });

  it('a message\'s note (Not sent, refused, not delivered) and its files\' facts read back with it; an image-only message is no empty bubble', async () => {
    const notes: ConvBlock[] = [
      { k: 'user', key: 'n1', text: 'Deploy it', at: 1, note: { text: 'Not sent', bad: true }, req: { id: 'r1' } as never, actions: [] },
      { k: 'user', key: 'n2', text: 'Stop that', at: 2, note: { text: 'Your agent did not take this message.' } },
      { k: 'user', key: 'n3', text: '', at: 3, note: { text: 'Reached your agent.' }, files: [{ id: 'f1', kind: 'image', name: 'shot.png', url: 'blob:x', meta: '12 KB' }] },
    ];
    expect(cacheBlocks(notes)).toEqual([
      { k: 'user', key: 'n1', text: 'Deploy it', at: 1, note: { text: 'Not sent', bad: true } },
      { k: 'user', key: 'n2', text: 'Stop that', at: 2, note: { text: 'Your agent did not take this message.' } },
      { k: 'user', key: 'n3', text: '', at: 3, note: { text: 'Reached your agent.' }, files: [{ id: 'f1', kind: 'image', name: 'shot.png', meta: '12 KB' }] },
    ]);
    await writeCached(REF, notes);
    const back = (await readCached(REF))?.blocks;
    expect(back).toEqual(cacheBlocks(notes));
  });
  it('a stored note or file of the wrong shape: the copy is not shown at all', async () => {
    const row = (await (async () => { await writeCached(REF, BLOCKS); return [...store.rows.values()][0]!; })());
    const bad = [{ k: 'user', key: 'u', text: 'x', at: 1, note: { text: 5 } }];
    const sealed = await sealBlob(CACHE_SLOT, JSON.stringify([REF.computer, REF.realm, REF.sid]), JSON.stringify({ v: 1, at: 1, blocks: bad }));
    store.rows.set(row.id, { ...row, env: sealed!.env });
    expect(await readCached(REF)).toBeNull();
    const badFile = [{ k: 'user', key: 'u', text: 'x', at: 1, files: [{ id: 'f', kind: 'exe', name: 'a' }] }];
    const sealed2 = await sealBlob(CACHE_SLOT, JSON.stringify([REF.computer, REF.realm, REF.sid]), JSON.stringify({ v: 1, at: 1, blocks: badFile }));
    store.rows.set(row.id, { ...row, env: sealed2!.env });
    expect(await readCached(REF)).toBeNull();
  });
  it('the byte cap is on UTF-8 bytes: a copy under CACHE_BYTES in UTF-16 units but over it in bytes is not kept', async () => {
    await writeCached(REF, BLOCKS);
    expect(store.rows.size).toBe(1);
    // '€' is 1 UTF-16 unit and 3 UTF-8 bytes: a third of the cap in units, the whole cap in bytes.
    await writeCached(REF, [{ k: 'reply', key: 'big', text: '€'.repeat(Math.ceil(CACHE_BYTES / 3)), streaming: false, final: true, cost: null, at: 3 }]);
    expect(await readCached(REF)).toBeNull();
    expect([...store.rows.values()].map((r) => r.env)).toEqual([null]);
  });
  it('an earlier finished part of a turn (final false, not streaming) is kept with the rest', async () => {
    const parts: ConvBlock[] = [...BLOCKS.slice(0, 2), { k: 'reply', key: 'r0', text: 'First part.', streaming: false, final: false, cost: null, at: 2 }, BLOCKS[2]!];
    expect(cacheBlocks(parts).map((b) => b.key)).toEqual(['u1', 't1', 'r0', 'r1']);
    await writeCached(REF, parts);
    expect((await readCached(REF))?.blocks.map((b) => b.key)).toEqual(['u1', 't1', 'r0', 'r1']);
  });
  it('a write meant for one account keeps nothing once another is shown (a pending write never seals for the next account)', async () => {
    await show(OTHER);
    await writeCached(REF, BLOCKS, 5, UID);
    expect(store.rows.size).toBe(0);
    expect(await readCached(REF)).toBeNull();
  });
  it('writes started together still keep at most CACHE_MAX chats (one write at a time, the cap on the store as it is)', async () => {
    for (let i = 0; i < CACHE_MAX - 1; i++) await writeCached({ ...REF, sid: `s-${i}` }, BLOCKS, 1000 + i);
    await Promise.all([writeCached({ ...REF, sid: 'x-1' }, BLOCKS, 2000), writeCached({ ...REF, sid: 'x-2' }, BLOCKS, 2001), writeCached({ ...REF, sid: 'x-3' }, BLOCKS, 2002)]);
    expect(store.rows.size).toBe(CACHE_MAX);
    expect(await readCached({ ...REF, sid: 'x-3' })).not.toBeNull();
  });
  it('a write says whether it kept the copy: false for another account, true when stored', async () => {
    expect(await writeCached(REF, BLOCKS)).toBe(true);
    expect(await writeCached(REF, BLOCKS, 9, OTHER)).toBe(false);
  });
  it('a clock that went back: the store still holds CACHE_MAX, and the oldest-stamped (the new one) is the one that goes', async () => {
    for (let i = 0; i < CACHE_MAX; i++) await writeCached({ ...REF, sid: `s-${i}` }, BLOCKS, 1000 + i);
    expect(await writeCached({ ...REF, sid: 'late' }, BLOCKS, 10)).toBe(false);
    expect(store.rows.size).toBe(CACHE_MAX);
    expect(await readCached({ ...REF, sid: 'late' })).toBeNull();
  });
  it('a seal that waits on a lock held elsewhere stores nothing, the next write goes on, and a late answer never writes', async () => {
    let late!: (v: Awaited<ReturnType<typeof sealBlob>>) => void;
    const real = sealBlob;
    let calls = 0;
    setSealForTests(50, (k, part, text) => (++calls === 1 ? new Promise((res) => { late = res; }) : real(k, part, text)));
    try {
      const older = [{ ...BLOCKS[0]!, key: 'old' } as ConvBlock];
      expect(await writeCached(REF, older, 1)).toBe(false);
      expect(store.rows.size).toBe(0);
      expect(await writeCached(REF, BLOCKS, 2)).toBe(true);
      // The first seal answers now: it stores nothing, and the newer copy stays.
      late(await real(CACHE_SLOT, 'x', 'old'));
      await new Promise((r) => setTimeout(r, 0));
      expect((await readCached(REF))?.blocks.map((b) => b.key)).toEqual(['u1', 't1', 'r1']);
    } finally { setSealForTests(10_000); }
  });
  it('a store call that never answers (another tab\'s transaction) ends that write; the next write goes on', async () => {
    setSealForTests(50);
    try {
      let stuck = true;
      const slow: CacheStore = { ...store, list: () => (stuck ? new Promise<never>(() => {}) : store.list()) };
      setCacheStoreForTests(slow);
      expect(await writeCached(REF, BLOCKS, 1)).toBe(false);
      stuck = false;
      expect(await writeCached({ ...REF, sid: 's-next' }, BLOCKS, 2)).toBe(true);
      expect(store.rows.size).toBe(1);
    } finally { setSealForTests(10_000); }
  });
  it('the cap holds even when the store answers the eviction late: the delete is issued, never skipped', async () => {
    for (let i = 0; i < CACHE_MAX; i++) await writeCached({ ...REF, sid: `s-${i}` }, BLOCKS, 1000 + i);
    setSealForTests(50);
    try {
      let release!: () => void;
      const gate = new Promise<void>((r) => { release = r; });
      const slow: CacheStore = { ...store, del: async (ids) => { await gate; await store.del(ids); } };
      setCacheStoreForTests(slow);
      await writeCached({ ...REF, sid: 'new' }, BLOCKS, 5000);
      release();
      await new Promise((r) => setTimeout(r, 0));
      expect(store.rows.size).toBe(CACHE_MAX);
      setCacheStoreForTests(store);
      expect(await readCached({ ...REF, sid: 's-0' }), 'the oldest went').toBeNull();
      expect(await readCached({ ...REF, sid: 'new' })).not.toBeNull();
    } finally { setSealForTests(10_000); }
  });
  it('a listing after the put that answers late: the eviction still runs, on the opening listing', async () => {
    for (let i = 0; i < CACHE_MAX; i++) await writeCached({ ...REF, sid: `s-${i}` }, BLOCKS, 1000 + i);
    setSealForTests(50);
    try {
      let lists = 0;
      const slow: CacheStore = { ...store, list: () => (++lists === 2 ? new Promise<never>(() => {}) : store.list()) };
      setCacheStoreForTests(slow);
      expect(await writeCached({ ...REF, sid: 'new' }, BLOCKS, 5000)).toBe(true);
      setCacheStoreForTests(store);
      expect(store.rows.size).toBe(CACHE_MAX);
      expect(await readCached({ ...REF, sid: 's-0' })).toBeNull();
    } finally { setSealForTests(10_000); }
  });
  it('a listing after the put that fails: the eviction still runs, on the opening listing', async () => {
    for (let i = 0; i < CACHE_MAX; i++) await writeCached({ ...REF, sid: `s-${i}` }, BLOCKS, 1000 + i);
    let lists = 0;
    const failing: CacheStore = { ...store, list: () => (++lists === 2 ? Promise.reject(new Error('aborted')) : store.list()) };
    setCacheStoreForTests(failing);
    expect(await writeCached({ ...REF, sid: 'new' }, BLOCKS, 5000)).toBe(true);
    setCacheStoreForTests(store);
    expect(store.rows.size).toBe(CACHE_MAX);
  });
  it('another tab\'s write between this write\'s listing and its put counts: the copy it refreshed stays', async () => {
    for (let i = 0; i < CACHE_MAX; i++) await writeCached({ ...REF, sid: `s-${i}` }, BLOCKS, 1000 + i);
    const s0 = [...store.rows.values()].find((r) => r.at === 1000)!;
    let lists = 0;
    const racing: CacheStore = { ...store, list: async () => { const r = await store.list(); if (++lists === 1) store.rows.set(s0.id, { ...s0, at: 9000 }); return r; } };
    setCacheStoreForTests(racing);
    await writeCached({ ...REF, sid: 'new' }, BLOCKS, 5000);
    expect(store.rows.size).toBe(CACHE_MAX);
    expect(store.rows.has(s0.id), 'refreshed by the other tab').toBe(true);
  });
  it('keeps at most CACHE_MAX chats: the oldest written goes', async () => {
    for (let i = 0; i <= CACHE_MAX; i++) await writeCached({ ...REF, sid: `s-${i}` }, BLOCKS, 1000 + i);
    expect(store.rows.size).toBe(CACHE_MAX);
    expect(await readCached({ ...REF, sid: 's-0' })).toBeNull();
    expect(await readCached({ ...REF, sid: `s-${CACHE_MAX}` })).not.toBeNull();
  });

  it('a sign-out purge removes every row; Forget on this browser removes the account\'s', async () => {
    await writeCached(REF, BLOCKS);
    runAuthPurge();
    await Promise.resolve();
    expect(store.rows.size).toBe(0);
    boot();
    resetCryptForTests(memoryVault(), { newPage: true });
    await show(UID);
    setCacheStoreForTests(store);
    await writeCached(REF, BLOCKS);
    expect(store.rows.size).toBe(1);
    await forgetThisBrowser();
    await new Promise((r) => setTimeout(r, 0));
    expect(store.rows.size).toBe(0);
  });

  it('a copy this browser cannot open (other keys here now) reads as none and stays until the chat is written again', async () => {
    await writeCached(REF, BLOCKS, 1000);
    resetCryptForTests(memoryVault(), { newPage: true });
    await cryptReady();
    await cryptIdleForTests();
    setCacheStoreForTests(store);
    expect(await readCached(REF)).toBeNull();
    expect(store.rows.size, 'not removed: it may be one whose account is still opening').toBe(1);
    await writeCached(REF, BLOCKS, 2000);
    expect(store.rows.size).toBe(1);
    expect((await readCached(REF))?.at).toBe(2000);
  });

  it('signed out (no account shown here) nothing is kept or read', async () => {
    await writeCached(REF, BLOCKS);
    expect(store.rows.size).toBe(1);
    boot({ signedIn: false });
    resetCryptForTests(memoryVault(), { newPage: true });
    await cryptReady();
    await cryptIdleForTests();
    setCacheStoreForTests(store);
    expect(await readCached(REF)).toBeNull();
    await writeCached({ ...REF, sid: 's-2' }, BLOCKS);
    expect([...store.rows.keys()].some((k) => k.includes('s-2')), 'nothing written without an account').toBe(false);
  });
});

/** A seal that waits for `go()` before it seals (a write held in its seal), then seals as the real one does. */
function heldSeal(): { go: () => void } {
  let open!: () => void;
  const gate = new Promise<void>((r) => { open = r; });
  let first = true;
  setSealForTests(10_000, (k, part, text) => { if (!first) return sealBlob(k, part, text); first = false; return gate.then(() => sealBlob(k, part, text)); });
  return { go: () => open() };
}

describe('a write queued behind another is bound to the moment it was asked', () => {
  it('a purge and a sign-in again while it waits: the pre-purge transcript is never stored', async () => {
    const h = heldSeal();
    try {
      const first = writeCached(REF, BLOCKS, 1000);
      const queued = writeCached({ ...REF, sid: 's-queued' }, BLOCKS, 1001);
      await new Promise((r) => setTimeout(r, 0));
      runAuthPurge();
      boot();
      resetCryptForTests(memoryVault(), { newPage: true });
      await show(UID);
      h.go();
      await first;
      expect(await queued, 'a write asked before the purge was stored after it').toBe(false);
      expect([...store.rows.keys()].some((k) => k.includes('s-queued'))).toBe(false);
    } finally { setSealForTests(10_000); }
  });
});

describe('a deleted chat keeps no saved copy', () => {
  it('forgetCached removes the copy at once: reopening it shows none', async () => {
    expect(await writeCached(REF, BLOCKS, 1000)).toBe(true);
    expect(await writeCached({ ...REF, sid: 's-other' }, BLOCKS, 1001)).toBe(true);
    expect(await forgetCached(REF)).toBe(true);
    expect(await readCached(REF)).toBeNull();
    expect(await readCached({ ...REF, sid: 's-other' }), 'another chat\'s copy stays').not.toBeNull();
  });
  it('a chat of the same realm and id on another computer keeps its copy; the same computer under an earlier name loses it', async () => {
    const other: ConvRef = { ...REF, computer: 'orion.9876' };
    const renamed: ConvRef = { ...REF, computer: 'atlas-old.1234' };
    expect(await writeCached(REF, BLOCKS, 1000)).toBe(true);
    expect(await writeCached(other, BLOCKS, 1001)).toBe(true);
    expect(await writeCached(renamed, BLOCKS, 1002)).toBe(true);
    expect(await forgetCached(REF)).toBe(true);
    expect(await readCached(REF)).toBeNull();
    expect(await readCached(renamed), 'the computer\'s copy under its earlier name was kept').toBeNull();
    expect(await readCached(other), 'deleting one computer\'s chat removed another computer\'s copy').not.toBeNull();
    // And a write of the other computer's chat accepted before the delete is still kept (its generation did not move).
    const before = cacheStamp(other);
    expect(await forgetCached(REF)).toBe(true);
    expect(await writeCached(other, BLOCKS, 1003, UID, before)).toBe(true);
  });
  it('a view accepted before the delete and written after it (the source\'s wait) stores nothing', async () => {
    const stamp = cacheStamp(REF);
    expect(await forgetCached(REF, 2000)).toBe(true);
    expect(await writeCached(REF, BLOCKS, 1500, UID, stamp), 'a view accepted before the delete was stored after it').toBe(false);
    expect(await readCached(REF)).toBeNull();
  });
  it('another tab\'s write of the deleted chat (its own generation never moved) lands nothing: the deleted row refuses it', async () => {
    expect(await forgetCached(REF, 2000)).toBe(true);
    // A tab that never saw this delete: its generation is the current one, its view is later than the delete.
    expect(await writeCached(REF, BLOCKS, 3000, UID, cacheStamp(REF))).toBe(false);
    expect(store.rows.get(UID + '\n' + JSON.stringify([REF.computer, REF.realm, REF.sid]))?.env).toBe(GONE);
    expect(await readCached(REF)).toBeNull();
  });
  it('a write of the chat asked before the delete (still sealing) is never stored after it', async () => {
    const h = heldSeal();
    try {
      const w1 = writeCached(REF, BLOCKS, 1000);
      await new Promise((r) => setTimeout(r, 0));
      const f = forgetCached(REF);
      h.go();
      expect(await w1).toBe(false);
      await f;
      expect(await readCached(REF)).toBeNull();
      // A deleted chat keeps no copy again: a later view of it (another tab still showing it) is refused too.
      expect(await writeCached(REF, BLOCKS, 2000)).toBe(false);
      expect(await readCached(REF)).toBeNull();
    } finally { setSealForTests(10_000); }
  });
});

describe('a delete and a sign-out leave nothing behind them', () => {
  it('a delete confirmed after another account is shown forgets the copy of the account that sent it', async () => {
    await show(UID);
    expect(await writeCached(REF, BLOCKS, 1000)).toBe(true);
    await show(OTHER);
    expect(await forgetCached(REF, 2000, UID)).toBe(true);
    const ID = UID + '\n' + JSON.stringify([REF.computer, REF.realm, REF.sid]);
    expect(store.rows.get(ID)?.env, 'the sending account\'s copy of the deleted chat was kept').toBe(GONE);
    await show(UID);
    expect(await readCached(REF)).toBeNull();
  });
  it('a copy stamped after the delete\'s time is still the deleted chat\'s: the delete replaces it', async () => {
    expect(await writeCached(REF, BLOCKS, 3000)).toBe(true);
    expect(await forgetCached(REF, 2000)).toBe(true);
    expect(await readCached(REF), 'a copy newer than the delete survived it').toBeNull();
    expect(store.rows.get(UID + '\n' + JSON.stringify([REF.computer, REF.realm, REF.sid]))?.env).toBe(GONE);
  });
  it('a delete that lands while a copy is being stored is never undone: until its second pass, another tab\'s copy is refused', async () => {
    const put = store.put;
    const ID = UID + '\n' + JSON.stringify([REF.computer, REF.realm, REF.sid]);
    let f: Promise<boolean> | null = null;
    let goneOne!: () => void;
    const firstGone = new Promise<void>((r) => { goneOne = r; });
    let gones = 0;
    let atSecondPass: unknown = 'not reached';
    store.put = async (row) => {
      if (row.id === ID && row.env === GONE && ++gones === 2) {
        // The delete's second pass runs only after the write ended (it waits for the writes queued before it). Right before it,
        // another tab that never saw the delete stores its copy: the delete's row must still be there to refuse it.
        await put({ id: ID, uid: UID, at: 2000, env: 'other-tab-copy' });
        atSecondPass = store.rows.get(ID)?.env;
      }
      const ok = await put(row);
      if (row.id === ID && row.env === GONE && gones === 1) goneOne();
      // The copy (seen at 1000) is stored; the chat's delete (at 1500) runs its first pass right then, before the write checks.
      if (row.id === ID && row.env !== null && row.env !== GONE && f === null) { f = forgetCached(REF, 1500); await firstGone; }
      return ok;
    };
    expect(await writeCached(REF, BLOCKS, 1000)).toBe(false);
    expect(await f).toBe(true);
    expect(gones).toBe(2);
    expect(atSecondPass, 'the write removed the delete\'s row, so a copy of the deleted chat was stored again').toBe(GONE);
    expect(store.rows.get(ID)?.env).toBe(GONE);
    expect(await readCached(REF)).toBeNull();
  });
  it('a delete whose second pass runs after a sign-out purge writes no row into the cleared store', async () => {
    const h = heldSeal();
    try {
      const w1 = writeCached({ ...REF, sid: 's-queued' }, BLOCKS, 1000);
      await new Promise((r) => setTimeout(r, 0));
      const f = forgetCached(REF);
      await new Promise((r) => setTimeout(r, 0));
      runAuthPurge();
      h.go();
      await w1;
      await f;
      expect([...store.rows.keys()], 'a row was written after the purge').toEqual([]);
    } finally { setSealForTests(10_000); }
  });
  it('a purge while a too-large view is being written leaves no empty row', async () => {
    const list = store.list;
    let once = true;
    store.list = async () => { const r = await list(); if (once) { once = false; runAuthPurge(); } return r; };
    const huge = [{ k: 'reply', key: 'r9', text: 'x'.repeat(CACHE_BYTES + 10), streaming: false, final: true, cost: null, at: 1 }] as ConvBlock[];
    expect(await writeCached(REF, huge, 1000)).toBe(false);
    expect([...store.rows.keys()], 'the empty row was stored after the purge').toEqual([]);
  });
});

describe('a copy is as new as the view it holds', () => {
  it('a view seen before the stored one (a timer that fired late) never replaces it', async () => {
    expect(await writeCached(REF, BLOCKS, 2000)).toBe(true);
    const older = [{ k: 'reply', key: 'r0', text: 'Older.', streaming: false, final: true, cost: null, at: 1 }] as ConvBlock[];
    expect(await writeCached(REF, older, 1000)).toBe(false);
    expect((await readCached(REF))?.blocks.map((b) => b.key)).toEqual(['u1', 't1', 'r1']);
  });
  it('an older view too large to keep leaves the newer copy in place', async () => {
    expect(await writeCached(REF, BLOCKS, 2000)).toBe(true);
    const huge = [{ k: 'reply', key: 'r9', text: 'x'.repeat(CACHE_BYTES + 10), streaming: false, final: true, cost: null, at: 1 }] as ConvBlock[];
    expect(await writeCached(REF, huge, 1000)).toBe(false);
    expect(await readCached(REF), 'an older oversized view removed the newer copy').not.toBeNull();
    // A newer one too large to keep does remove it: the chat shows more than that copy now.
    expect(await writeCached(REF, huge, 3000)).toBe(false);
    expect(await readCached(REF)).toBeNull();
  });
  it('on a tie the empty row wins: a copy of the same moment never undoes it', () => {
    const row = (at: number, env: unknown): CacheRow => ({ id: 'x', uid: UID, at, env });
    expect(keepsNewer(row(1000, null), row(1000, 'copy'))).toBe(false);
    expect(keepsNewer(row(1000, 'copy'), row(1000, null))).toBe(true);
    expect(keepsNewer(row(1000, GONE), row(5000, 'copy'))).toBe(false);
  });
});

/** The smallest IndexedDB the store uses, with IndexedDB's transaction order: one database, one object store, and one
 *  transaction at a time over it, in the order they were made (overlapping read-write scopes never interleave). A request
 *  made on a transaction waits until that transaction is the running one, then answers in a microtask; the transaction
 *  completes once none of its requests is left a task later, and the next one starts. Two stores made over it are two tabs. */
function fakeIdb(): IDBFactory {
  const data = new Map<string, unknown>();
  interface Tx { run: Array<() => void>; pending: number; active: boolean; t: { oncomplete: null | (() => void) } }
  const queue: Tx[] = [];
  const answer = <T>(x: Tx | null, fn: () => T): IDBRequest<T> => {
    const r = {} as { result?: T; error?: unknown; onsuccess?: () => void; onerror?: () => void };
    const go = () => queueMicrotask(() => {
      try { r.result = fn(); r.onsuccess?.(); } catch (e) { r.error = e; r.onerror?.(); }
      if (x) { x.pending--; settle(x); }
    });
    if (!x) go(); else { x.pending++; if (x.active) go(); else x.run.push(go); }
    return r as unknown as IDBRequest<T>;
  };
  const settle = (x: Tx) => setTimeout(() => {
    if (!x.active || x.pending > 0 || x.run.length) return;
    x.active = false;
    queue.shift();
    x.t.oncomplete?.();
    start();
  }, 0);
  const start = () => {
    const x = queue[0];
    if (!x || x.active) return;
    x.active = true;
    for (const go of x.run.splice(0)) go();
    settle(x);
  };
  const storeOf = (x: Tx) => ({
    get: (id: string) => answer(x, () => (data.has(id) ? structuredClone(data.get(id)) : undefined)),
    put: (row: { id: string }) => answer(x, () => { data.set(row.id, structuredClone(row)); return row.id; }),
    getAllKeys: () => answer(x, () => [...data.keys()]),
    getAll: () => answer(x, () => [...data.values()].map((v) => structuredClone(v))),
    delete: (id: string) => answer(x, () => { data.delete(id); }),
    clear: () => answer(x, () => { data.clear(); }),
  });
  const db = {
    objectStoreNames: { contains: () => true },
    transaction: () => {
      const t = { oncomplete: null as null | (() => void), onabort: null, onerror: null, objectStore: () => storeOf(x), abort: () => undefined };
      const x: Tx = { run: [], pending: 0, active: false, t };
      queue.push(x);
      queueMicrotask(start);
      return t;
    },
    close: () => undefined,
  };
  return { open: () => answer(null, () => db) } as unknown as IDBFactory;
}

describe('a slower tab never stores an older copy over a newer one', () => {
  it('coordinates issue order across connections and rejects writes from a purged lifetime', async () => {
    const factory = fakeIdb();
    const a = idbCacheStore(factory), b = idbCacheStore(factory);
    setCacheStoreForTests(a);
    expect(await writeCached(REF, BLOCKS, 10)).toBe(true);
    const id = (await a.list())[0]!.id;
    const early = await a.reserve!(UID);
    const later = await b.reserve!(UID);
    expect(await b.put({ id, uid: UID, ...later, env: null, at: 1 })).toBe(true);
    expect(await a.put({ id, uid: UID, ...early, env: 'late', at: 99 })).toBe(false);
    const saved = await readCached(REF);
    expect(saved?.legacy?.length).toBeGreaterThan(0);
    expect(saved?.transcript).toBeUndefined();
    await b.purge!(UID);
    const next = await b.reserve!(UID);
    expect(next.lifetime).not.toBe(later.lifetime);
    expect(await a.put({ id, uid: UID, ...later, env: 'late', at: 99 })).toBe(false);
    expect(await b.list()).toEqual([]);
  });
  it('rejects a delayed write under a former computer name even with no earlier row', async () => {
    const factory = fakeIdb();
    const a = idbCacheStore(factory), b = idbCacheStore(factory);
    setCacheStoreForTests(a);
    const old = await b.reserve!(UID);
    const id = UID + '\n' + JSON.stringify(['earlier.1234', REF.realm, REF.sid]);
    expect(await forgetCached(REF)).toBe(true);
    expect(await b.put({ id, uid: UID, ...old, env: 'copy', at: 1 })).toBe(false);
    expect(await b.get(id)).toBeNull();
  });
  it('does not remove a new copy while cleaning up a delayed transaction', async () => {
    const factory = fakeIdb();
    const a = idbCacheStore(factory), b = idbCacheStore(factory);
    const first = await a.reserve!(UID);
    const second = await b.reserve!(UID);
    const row = { id: 'chat', uid: UID, env: 'copy', at: 1 };
    await a.put({ ...row, ...first });
    await b.put({ ...row, ...second });
    await a.discard!(row.id, first);
    expect((await b.get(row.id))?.issue).toBe(second.issue);
  });
  it('limits chats by issue even when the first seal arrives after twenty newer ones', async () => {
    const factory = fakeIdb();
    const a = idbCacheStore(factory), b = idbCacheStore(factory);
    const first = await a.reserve!(UID);
    for (let i = 0; i < CACHE_MAX; i++) {
      expect(await b.put({ id: String(i), uid: UID, ...await b.reserve!(UID), env: 'copy', at: 1 })).toBe(true);
    }
    expect(await a.put({ id: 'first', uid: UID, ...first, env: 'copy', at: 1 })).toBe(false);
    expect((await b.list()).filter(x => !x.empty)).toHaveLength(CACHE_MAX);
    expect((await b.get('first'))?.env).toBeNull();
  });
  it('keepsNewer: the same account\'s newer row stays; an older or another account\'s row is replaced', () => {
    const row = (uid: string, at: number): CacheRow => ({ id: 'x', uid, at, env: null });
    expect(keepsNewer(row(UID, 2000), row(UID, 1000))).toBe(false);
    expect(keepsNewer(row(UID, 1000), row(UID, 2000))).toBe(true);
    expect(keepsNewer(row(OTHER, 2000), row(UID, 1000))).toBe(true);
    expect(keepsNewer(null, row(UID, 1000))).toBe(true);
  });
  it('tab B stores its newer copy; tab A\'s older seal finishes last: the newer copy stays in IndexedDB', async () => {
    const idb = fakeIdb();
    const a = idbCacheStore(idb), b = idbCacheStore(idb);
    await b.put({ id: 'chat', uid: UID, at: 2000, env: 'newer' });
    await a.put({ id: 'chat', uid: UID, at: 1000, env: 'older' });
    expect((await b.get('chat'))?.env).toBe('newer');
    await a.put({ id: 'chat', uid: UID, at: 3000, env: 'newest' });
    expect((await b.get('chat'))?.env).toBe('newest');
  });
  it('two tabs storing at the same moment: the newer copy stays whichever transaction runs last (the check and the write are one transaction)', async () => {
    for (const order of ['newer first', 'older first'] as const) {
      const idb = fakeIdb();
      const a = idbCacheStore(idb), b = idbCacheStore(idb);
      // Both connections open first, so the two puts below make their transactions back to back.
      await Promise.all([a.list(), b.list()]);
      const newer = () => b.put({ id: 'chat', uid: UID, at: 2000, env: 'newer' });
      const older = () => a.put({ id: 'chat', uid: UID, at: 1000, env: 'older' });
      const both = order === 'newer first' ? [newer(), older()] : [older(), newer()];
      await Promise.all(both);
      expect((await a.get('chat'))?.env, order).toBe('newer');
    }
  });
  it('a deleted chat\'s row refuses a copy another tab stores at the same moment', async () => {
    const idb = fakeIdb();
    const a = idbCacheStore(idb), b = idbCacheStore(idb);
    await Promise.all([a.list(), b.list()]);
    const [gone, late] = await Promise.all([a.put({ id: 'chat', uid: UID, at: 2000, env: GONE }), b.put({ id: 'chat', uid: UID, at: 3000, env: 'late' })]);
    expect([gone, late]).toEqual([true, false]);
    expect((await b.get('chat'))?.env).toBe(GONE);
  });
});
