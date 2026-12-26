// clock.ts seeded randomness: Math.random draws from a stream of its own and crypto (getRandomValues, randomUUID) from
// one stream per file that asks, all restarted per case. A suggested name drawn from crypto (core suggestName,
// suggestAliasName) then never moves when something else draws first: a page part's Math.random (Board's count reader
// making its first board: 16 draws), the vault opening (its key id and base key, 48 bytes, whenever it opens), or a
// change's key drawn on each render (core newKey).
import { afterAll, expect, test } from 'bun:test';
import path from 'node:path';
import { drawnFrom, holdFixtureClock, reseedRandom } from './clock';
import { SRC } from './resolve';
import { replay, replayEnvOf, shotSteps } from './shot-replay';

const release = holdFixtureClock();
afterAll(() => { release(); });

type Core = { suggestName(): string; suggestAliasName(): string; newKey(): string };
type Envelope = { newKeyId(): string; newBaseKey(): Promise<CryptoKey> };
const core = async (): Promise<Core> => (await import(path.join(SRC, 'core/index.ts'))) as Core;
const suggestions = (c: Core): string[] => [c.suggestName(), c.suggestName(), c.suggestAliasName()];

test('a Board-style Math.random burst before a crypto-drawn suggestion leaves the suggestion unchanged', async () => {
  const c = await core();
  reseedRandom();
  const plain = suggestions(c);
  reseedRandom();
  for (let i = 0; i < 16; i++) Math.random(); // Board's empty realm: a board id and a slot id, 8 draws each
  expect(plain[0]).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
  expect(plain[2]).toMatch(/^[a-z]+-[a-z]+-[a-z0-9]{16}$/);
  expect(suggestions(c)).toEqual(plain);
});

test('the vault opening and per-render change keys before a suggestion leave it unchanged', async () => {
  const c = await core();
  const e = (await import(path.join(SRC, 'core/crypt/envelope.ts'))) as Envelope;
  reseedRandom();
  const plain = suggestions(c);
  reseedRandom();
  e.newKeyId(); await e.newBaseKey(); // the vault's first opening: 16 + 32 bytes
  for (let i = 0; i < 3; i++) c.newKey();
  crypto.randomUUID();
  expect(suggestions(c)).toEqual(plain);
});

test('crypto draws before a Math.random consumer leave its values unchanged', () => {
  reseedRandom();
  const plain = [Math.random(), Math.random()];
  reseedRandom();
  crypto.getRandomValues(new Uint8Array(48));
  crypto.randomUUID();
  expect([Math.random(), Math.random()]).toEqual(plain);
});

test('a file draws the same sequence in every case and every checkout (the key is relative)', async () => {
  const c = await core();
  reseedRandom();
  const a = suggestions(c);
  suggestions(c);
  reseedRandom();
  expect(suggestions(c)).toEqual(a);
  const hub = path.resolve(import.meta.dir, '../..');
  expect(drawnFrom(`Error\n    at fill (${hub}/scripts/term/clock.ts:1:1)\n    at secure (${hub}/src/core/names.ts:166:7)`)).toBe('src/core/names.ts');
  expect(drawnFrom('Error\n    at x (/elsewhere/node_modules/nanoid/index.js:3:9)')).toBe('node_modules/nanoid/index.js');
  expect(drawnFrom(`Error\n    at <anonymous> (${hub}/src/core/aliases.ts:93:13)`)).toBe('src/core/aliases.ts');
  expect(drawnFrom(`Error\n    at ${hub}/src/core/kit.ts:471:10`)).toBe('src/core/kit.ts');
});

/** The frame of a case at one size. */
async function frameOf(o: { page: string; path: string; cols: number; rows: number; click?: string }): Promise<string> {
  const { renderPage } = await import('./render');
  const sem = await import(path.join(SRC, 'term/prim/semantics.ts'));
  const s = await renderPage({ page: o.page, fx: null, cols: o.cols, rows: o.rows, path: o.path });
  try {
    if (o.click) expect(await replay(s as never, shotSteps({ act: [{ click: o.click }] } as never), replayEnvOf(s, o.cols, o.rows, sem as never))).toBeNull();
    return s.frame;
  } finally { s.close(); }
}

// 80x24 draws no sidebar; 120x40 mounts it, with Board's count reader (Math.random) and the vault it opens late.
test('the Scripts link dialog suggests the same name with and without the sidebar', async () => {
  const at = (cols: number, rows: number) => frameOf({ page: 'scripts', path: '/scripts?sel=atlas.00a1~weather.ts', cols, rows, click: 'role=button[name="Make a link"]' });
  const ALIAS = /\b[a-z]+-[a-z]+-[a-z0-9]{16}\b/;
  const a = ALIAS.exec(await at(80, 24))?.[0];
  expect(a).toBeDefined();
  expect(ALIAS.exec(await at(120, 40))?.[0]).toBe(a!);
}, 180_000);

test('the New Bot drawer suggests the same name with and without the sidebar', async () => {
  const at = (cols: number, rows: number) => frameOf({ page: 'bots', path: '/bots?drawer=new&initial=c-atlas', cols, rows });
  // The Name field's value: the first adjective-colour-animal on screen (the drawer shows nothing else of that shape). At 80
  // columns the field may end before the animal does ("plucky-ruby-…"): the words it shows are compared.
  const NAME = /\b([a-z]+-[a-z]+-)(?:[a-z]*…|[a-z]+\b(?![-.]))/;
  const narrow = await at(80, 24);
  const a = NAME.exec(narrow.split('\n').filter((l) => !/https?:|\.test|\.example/.test(l)).join('\n'))?.[0].replace('…', '');
  expect(a).toBeDefined();
  expect((await at(120, 40)).includes(a!)).toBe(true);
}, 180_000);
