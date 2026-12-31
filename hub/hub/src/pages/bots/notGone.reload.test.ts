// Vitest: the messages to a Bot that did not go, over a reload of the tab (parts/notGone.ts). A reload is the module read anew while the
// tab's storage stays.
import { beforeEach, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ account: 'u1' as string | null }));
vi.mock('@core', async (real) => ({ ...(await real<object>()), capture: () => ({ account: st.account }), onBump: () => () => undefined }));

const KEY = 'u1|c1~bot-1';
const reload = () => { vi.resetModules(); return import('./parts/notGone'); };
const row = (id: number, words: string) => ({ id, text: words, words, wire: words, after: 4, at: '2026-06-01T10:00:00.000Z', state: 'failed', own: true });

beforeEach(() => { sessionStorage.clear(); st.account = 'u1'; });

it('they stand there again, each with a number no new message gets, and at no other Bot’s', async () => {
  (await reload()).keepNotGone(KEY, [row(1, 'First'), row(2, 'Second')]);
  const m = await reload();
  expect(m.notGoneOf('u1|c1~bot-2')).toEqual([]);
  expect(m.notGoneOf(KEY)).toEqual([row(-1, 'First'), row(-2, 'Second')]);
});

it('sent again or taken back, they are gone', async () => {
  const m = await reload();
  m.keepNotGone(KEY, [row(1, 'First')]);
  m.keepNotGone(KEY, []);
  expect(sessionStorage).toHaveLength(0);
  expect((await reload()).notGoneOf(KEY)).toEqual([]);
});

it('no room for all: the oldest give way', async () => {
  (await reload()).keepNotGone(KEY, [row(1, 'a'.repeat(90_000)), row(2, 'b'.repeat(90_000)), row(3, 'c'.repeat(90_000))]);
  expect((await reload()).notGoneOf<{ words: string }>(KEY).map((r) => r.words[0])).toEqual(['b', 'c']);
});

it('one that is too long by itself takes no other with it', async () => {
  (await reload()).keepNotGone(KEY, [row(1, 'First'), row(2, 'a'.repeat(210_000))]);
  expect((await reload()).notGoneOf<{ words: string }>(KEY).map((r) => r.words)).toEqual(['First']);
});

it('what was typed and what went with it stay apart', async () => {
  const mine = { ...row(1, 'Ask @atlas'), wire: 'Ask @atlas\n[atlas: computer]' };
  (await reload()).keepNotGone(KEY, [mine]);
  expect((await reload()).notGoneOf(KEY)).toEqual([{ ...mine, id: -1 }]);
});

it('another account finds nothing, and after the sign-out nothing is written', async () => {
  const m = await reload();
  m.keepNotGone(KEY, [row(1, 'First')]);
  expect((await reload()).notGoneOf('u2|c1~bot-1')).toEqual([]);
  sessionStorage.clear();
  st.account = null;
  m.keepNotGone(KEY, [row(1, 'First')]);
  expect(sessionStorage).toHaveLength(0);
});

it('a Bot without an id of its own keeps nothing, and a row that cannot be read is no message', async () => {
  const m = await reload();
  m.keepNotGone('u1|c1~r1~chief', [row(1, 'First')]);
  expect(sessionStorage).toHaveLength(0);
  m.keepNotGone(KEY, [{ state: 'failed' }]);
  expect((await reload()).notGoneOf(KEY)).toEqual([]);
});
