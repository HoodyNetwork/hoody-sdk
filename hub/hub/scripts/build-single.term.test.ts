// build-single.ts (runSingleBuild): every build stages into its own folder (vite empties its outDir, so a shared
// stage let one build read another's half-written assets) and removes it, on success and failure; HUB_SINGLE_STAGE
// still names one (kept). The cache default never lands in a node_modules outside the repo. lib.ts parseArgs keeps a
// value's later '='.
import { afterAll, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runSingleBuild, singleBuildPlaces, type SingleBuildSteps } from './build-single';
import { parseArgs } from './lib';

const top = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'build-single-'));
afterAll(() => { fs.rmSync(top, { recursive: true, force: true }); });

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A controlled vite: empties its stage (as vite empties its outDir), then writes `name`'s assets in two halves with a
 *  wait between, so an overlapping build sharing the stage would see or erase half of them. */
function viteOf(name: string, stages: string[]): SingleBuildSteps['vite'] {
  return async (stage) => {
    stages.push(stage);
    for (const f of fs.readdirSync(stage)) fs.unlinkSync(path.join(stage, f));
    fs.writeFileSync(path.join(stage, `${name}-1.js`), name);
    await tick(30);
    fs.writeFileSync(path.join(stage, `${name}-2.js`), name);
    return 0;
  };
}
/** A controlled assembly: waits, then writes the stage's files, as read, into `out`. */
const assembleList: SingleBuildSteps['assemble'] = async (out, stage) => {
  await tick(20);
  fs.writeFileSync(out, fs.readdirSync(stage).sort().join(','));
  return 0;
};

test('two overlapping builds each assemble their own assets, and both stages are removed', async () => {
  const dist = path.join(top, 'dist');
  const stages: string[] = [];
  const [ca, cb] = await Promise.all([
    runSingleBuild(path.join(top, 'a.html'), {}, { vite: viteOf('a', stages), assemble: assembleList }, singleBuildPlaces({}, dist, top)),
    runSingleBuild(path.join(top, 'b.html'), {}, { vite: viteOf('b', stages), assemble: assembleList }, singleBuildPlaces({}, dist, top)),
  ]);
  expect([ca, cb]).toEqual([0, 0]);
  expect(fs.readFileSync(path.join(top, 'a.html'), 'utf8')).toBe('a-1.js,a-2.js');
  expect(fs.readFileSync(path.join(top, 'b.html'), 'utf8')).toBe('b-1.js,b-2.js');
  expect(new Set(stages).size).toBe(2);
  for (const s of stages) { expect(path.dirname(s)).toBe(dist); expect(fs.existsSync(s)).toBe(false); }
});

test('a failed vite or a throwing assembly still removes the stage', async () => {
  const dist = path.join(top, 'dist-fail');
  const stages: string[] = [];
  const failVite: SingleBuildSteps['vite'] = async (stage) => { stages.push(stage); fs.writeFileSync(path.join(stage, 'x.js'), 'x'); return 3; };
  expect(await runSingleBuild(path.join(top, 'f.html'), {}, { vite: failVite, assemble: assembleList }, singleBuildPlaces({}, dist, top))).toBe(3);
  const boom: SingleBuildSteps['assemble'] = async () => { throw new Error('assembly failed'); };
  await expect(runSingleBuild(path.join(top, 'g.html'), {}, { vite: viteOf('g', stages), assemble: boom }, singleBuildPlaces({}, dist, top))).rejects.toThrow('assembly failed');
  expect(stages.length).toBe(2);
  for (const s of stages) expect(fs.existsSync(s)).toBe(false);
  expect(fs.existsSync(path.join(top, 'f.html'))).toBe(false);
});

test('an explicit stage is used and kept', () => {
  const mine = path.join(top, 'mine');
  fs.mkdirSync(mine);
  const p = singleBuildPlaces({ HUB_SINGLE_STAGE: mine }, path.join(top, 'dist'), top);
  expect(p.stage).toBe(mine);
  p.done();
  expect(fs.existsSync(mine)).toBe(true);
});

test('the cache default moves off a node_modules outside the repo', () => {
  const repo = path.join(top, 'repo');
  const other = path.join(top, 'other-nm');
  fs.mkdirSync(repo);
  fs.mkdirSync(other);
  fs.symlinkSync(other, path.join(repo, 'node_modules'));
  expect(singleBuildPlaces({ HUB_SINGLE_STAGE: repo }, path.join(top, 'dist'), repo).cacheDir).toBe(path.join(repo, 'hub', '.term-cache', 'vite-hub-single'));
  expect(singleBuildPlaces({ HUB_SINGLE_STAGE: repo, HUB_CACHE_DIR: '/x/c' }, path.join(top, 'dist'), repo).cacheDir).toBe('/x/c');
});

test('an inline value keeps every later =', () => {
  expect(parseArgs(['--out=release=preview.html']).out).toBe('release=preview.html');
  expect(parseArgs(['--out', 'release=preview.html']).out).toBe('release=preview.html');
  expect(parseArgs(['--a=', '--b']).a).toBe('');
  expect(parseArgs(['--b']).b).toBe(true);
});
