// @vitest-environment node
// What the ready-made themes cost a person who never picks one: loading the theme modules and doing what the first draw
// of Full does (its shell, menu, grid and one page's arrangement), bundled as the web Hub ships them. Judged twice:
//   - the CPU time, in new Node processes, in turn with an empty bundle whose own cost is taken off. The median counts; a
//     batch above the limit is measured twice more and the middle batch decides, so one busy moment is no red. A slow
//     computer is no red either: each process first runs a fixed piece of code, the yardstick, and where that takes longer
//     than it did when written, the time counts for that much less;
//   - the source that ran: V8 says how often each block of the bundle ran, and a block's length times its runs is the work.
//     The same on every run, so it sees a small growth the time can't, but not work inside a built-in (a long JSON.parse).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { afterAll, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const ENTRY = 'virtual:boot-cost';
/** CPU milliseconds; about 4 when written. In a batch the empty bundle and the themes run PAIRS times in turn. */
const LIMIT_MS = 10, PAIRS = 15;
/** What the yardstick takes on the computer the limit was written for (EPYC 4464P). A Xeon D at 2.2 GHz takes 26 to 66, and
 *  the themes 8 to 16 there. */
const YARD_MS = 14.5;
/** Nothing of the Hub's, so no change of the Hub moves it: a table that is read in, and a loop over it. */
const YARD = `const rows = {${Array.from({ length: 1500 }, (_, i) => `key${i}: { a: ${i}, b: 'some text ${i}' }`).join(', ')}};
let sum = 0;
for (let turn = 0; turn < 20; turn++) for (const [key, row] of Object.entries(rows)) sum += (key + row.b).length + row.a;
globalThis.yard = sum;
`;
/** Characters of source run. About 92,000 when written, 4 ms of CPU; 2,000 rows more in a theme table are 185,000 and 9 ms. */
const LIMIT = 140_000;
const at = (rel: string) => JSON.stringify(path.join(SRC, rel));
const FIRST_DRAW = `
import { fullShell, shellGrid, shellOf } from ${at('shell/grid/shellGrid.ts')};
import { fullShellNav, navDocOf } from ${at('shell/navDoc.ts')};
import { buildSimple } from ${at('kit/theme/v3/documents.ts')};
import { readReadyMade, resolve } from ${at('kit/theme/v3/read.ts')};
import { screenArrangement } from ${at('kit/layouts/composed/arrangement.ts')};
const st = { rail: false, focus: false, pinned: false, askOpen: false };
globalThis.keep = [shellOf, navDocOf, buildSimple, readReadyMade, resolve, shellGrid(fullShell(), 'desktop', st), fullShellNav(), screenArrangement(null, 'home', 'main', 'dashboard')];
`;
/** Imports argv[1] in a new process and prints the blocks V8 counted in it: per function its ranges, outer ones first. */
const COUNT = `
import { Session } from 'node:inspector';
const session = new Session();
session.connect();
const post = (method, params) => { let out; session.post(method, params, (error, result) => { if (error) throw new Error(error.message); out = result; }); return out; };
post('Profiler.enable');
post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
await import(process.argv[1]);
console.log(JSON.stringify(post('Profiler.takePreciseCoverage').result.find((script) => script.url === process.argv[1]).functions.map((f) => f.ranges)));
`;
type Range = { startOffset: number; endOffset: number; count: number };

const dir = mkdtempSync(path.join(os.tmpdir(), 'hub-boot-cost-'));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** The work of one function: each range's own characters (without the ranges inside it) times its count. */
function workOf(ranges: readonly Range[]): number {
  const own = ranges.map((r) => r.endOffset - r.startOffset);
  const open: number[] = [];
  ranges.forEach((r, i) => {
    while (open.length && ranges[open.at(-1)!]!.endOffset <= r.startOffset) open.pop();
    if (open.length) own[open.at(-1)!]! -= r.endOffset - r.startOffset;
    open.push(i);
  });
  return ranges.reduce((sum, r, i) => sum + r.count * own[i]!, 0);
}

/** Bundles the first draw, with `more` code behind it, as the web Hub ships it. */
async function bundle(name: string, more = ''): Promise<string> {
  await build({
    configFile: false,
    root: SRC,
    logLevel: 'silent',
    resolve: { tsconfigPaths: true },
    plugins: [{ name: 'boot-cost-entry', resolveId: (id) => (id === ENTRY ? ENTRY : null), load: (id) => (id === ENTRY ? FIRST_DRAW + more : null) }],
    build: { outDir: dir, emptyOutDir: false, minify: true, modulePreload: false, rolldownOptions: { input: ENTRY, output: { entryFileNames: `${name}.mjs` } } },
  });
  return pathToFileURL(path.join(dir, `${name}.mjs`)).href;
}

/** What a new Node process prints that runs `code` on `files`. */
function printed(code: string, ...files: string[]): string {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code, ...files], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' }, maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`the measured process failed: ${r.stderr}`);
  return r.stdout;
}

/** The work of importing the first draw, with `more` code behind it. */
const work = async (name: string, more = ''): Promise<number> =>
  (JSON.parse(printed(COUNT, await bundle(name, more))) as Range[][]).reduce((sum, ranges) => sum + workOf(ranges), 0);

/** Prints the CPU milliseconds of importing argv[1], the yardstick, and then argv[2]. */
const TIME = `
const cost = async (file) => { const a = process.cpuUsage(); await import(file); const u = process.cpuUsage(a); return (u.user + u.system) / 1000; };
const yard = await cost(process.argv[1]);
console.log(JSON.stringify([yard, await cost(process.argv[2])]));
`;
type Timed = readonly [yard: number, ms: number];
const median = (xs: readonly number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
/** What the measured thing costs above the empty one: the median of a batch, or the middle one of three batches. */
function added(empty: () => Timed, measured: () => Timed): number {
  const batch = (): number => {
    const none: Timed[] = [], own: Timed[] = [];
    for (let i = 0; i < PAIRS; i++) {
      none.push(empty());
      own.push(measured());
    }
    const slower = Math.max(1, median([...none, ...own].map(([yard]) => yard)) / YARD_MS);
    return (median(own.map(([, ms]) => ms)) - median(none.map(([, ms]) => ms))) / slower;
  };
  const first = batch();
  return first <= LIMIT_MS ? first : median([first, batch(), batch()]);
}
/** The CPU milliseconds `file` adds to an empty bundle, as on the computer the limit was written for. */
function cpuAdded(file: string): number {
  const own = (name: string, code: string) => {
    writeFileSync(path.join(dir, name), code);
    return pathToFileURL(path.join(dir, name)).href;
  };
  const yard = own('yard.mjs', YARD), empty = own('none.mjs', 'globalThis.keep = 0;\n');
  const time = (of: string) => (): Timed => {
    const [first, ms] = JSON.parse(printed(TIME, yard, of)) as [number, number];
    if (!(first > 0 && ms > 0)) throw new Error('nothing was measured');
    return [first, ms];
  };
  return added(time(empty), time(file));
}

it('fourteen slow starts and a fast one are too slow; one busy batch of three is not', () => {
  let n = 0;
  expect(added(() => [YARD_MS, 4], () => [YARD_MS, ++n % PAIRS === 0 ? 8 : 24])).toBe(20);
  n = 0;
  expect(added(() => [YARD_MS, 4], () => [YARD_MS, ++n <= PAIRS ? 24 : 8])).toBe(4);
});

it('a computer three times as slow counts a third; a fast one gives nothing away', () => {
  expect(added(() => [3 * YARD_MS, 1], () => [3 * YARD_MS, 13])).toBe(4);
  expect(added(() => [3 * YARD_MS, 1], () => [3 * YARD_MS, 37]), 'three times the work is a red there too').toBe(12);
  expect(added(() => [YARD_MS / 2, 1], () => [YARD_MS / 2, 13])).toBe(12);
});

it(`the theme modules add at most ${LIMIT_MS} ms of CPU before the first draw of Full`, async () => {
  expect(cpuAdded(await bundle('themes'))).toBeLessThanOrEqual(LIMIT_MS);
}, 180_000);

it('the CPU time sees what the count can not: a costly built-in behind one short line', async () => {
  const costly = "globalThis.keep.push(JSON.parse('[' + '1,'.repeat(4e6) + '1]').length);";
  expect(await work('costly', costly)).toBeLessThanOrEqual(LIMIT);
  expect(cpuAdded(await bundle('costly', costly))).toBeGreaterThan(LIMIT_MS);
}, 180_000);

it('the theme modules do little before the first draw of Full', async () => {
  const now = await work('themes');
  expect(now, 'the count saw the bundle').toBeGreaterThan(20_000);
  expect(now, 'characters of source run: load a theme only when it is picked, and build once what a draw needs').toBeLessThanOrEqual(LIMIT);
}, 180_000);

it('the count sees a table that loads with the modules, and a step done again and again', async () => {
  const table = JSON.stringify(Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`key ${i}`, { a: i, b: `some text ${i}` }])));
  const now = await work('themes');
  expect(await work('themes'), 'the same on every run').toBe(now);
  expect(await work('table', `globalThis.table = ${table};`)).toBeGreaterThan(LIMIT);
  expect(await work('again', "for (let i = 0; i < 20; i++) globalThis.keep.push(shellGrid(fullShell(), 'desktop', st));")).toBeGreaterThan(LIMIT);
}, 180_000);
