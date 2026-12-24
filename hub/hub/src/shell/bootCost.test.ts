// @vitest-environment node
// What the ready-made themes cost a person who never picks one: the CPU to load the theme modules and to do what the
// first draw of Full does (its shell, menu, grid and one page's arrangement), bundled as the web Hub ships them. Each
// run is a new Node process, alternating with an empty bundle, whose own cost is taken off; the median counts, so a
// busy machine moves it little. About 6 ms when written (README.md, "Ready-made themes"); above 10 ms fails.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const ENTRY = 'virtual:boot-cost';
const LIMIT_MS = 10;
const RUNS = 15;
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

const dir = mkdtempSync(path.join(os.tmpdir(), 'hub-boot-cost-'));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** The CPU milliseconds a new Node process spends importing `file`. */
function cpu(file: string): number {
  const code = `const a = process.cpuUsage(); await import(${JSON.stringify(file)}); const u = process.cpuUsage(a); console.log((u.user + u.system) / 1000);`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
  const ms = Number(r.stdout);
  if (r.status !== 0 || !(ms > 0)) throw new Error(`the measured process failed: ${r.stderr}`);
  return ms;
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

it(`the theme modules add at most ${LIMIT_MS} ms of CPU before the first draw of Full`, async () => {
  await build({
    configFile: false,
    root: SRC,
    logLevel: 'silent',
    resolve: { tsconfigPaths: true },
    plugins: [{ name: 'boot-cost-entry', resolveId: (id) => (id === ENTRY ? ENTRY : null), load: (id) => (id === ENTRY ? FIRST_DRAW : null) }],
    build: { outDir: dir, emptyOutDir: false, minify: true, modulePreload: false, rolldownOptions: { input: ENTRY, output: { entryFileNames: 'themes.mjs' } } },
  });
  const none = path.join(dir, 'none.mjs');
  writeFileSync(none, 'globalThis.keep = 0;\n');
  const themes = path.join(dir, 'themes.mjs');
  const got = { none: [] as number[], themes: [] as number[] };
  for (let i = 0; i < RUNS; i++) {
    got.none.push(cpu(none));
    got.themes.push(cpu(themes));
  }
  expect(median(got.themes) - median(got.none)).toBeLessThanOrEqual(LIMIT_MS);
}, 180_000);
