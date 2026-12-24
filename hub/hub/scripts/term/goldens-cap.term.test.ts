// The page runner's cap scales with the page's stored goldens (goldens.ts pageCapMs): a flat 30 min stopped computers
// (888 goldens, a complete run took 38 min on a busy host) and reported it as a hang. A timeout message never ends on
// the first-frame mark (it was read as "no first frame").
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { FIRST_FRAME_MARK, PAGE_CAP_MIN_MS, PAGE_MS_PER_GOLDEN, goldenDir, pageCapMs, storedGoldens, tailLines } from './goldens';

test('a small page keeps the 30 min floor; a large one gets PAGE_MS_PER_GOLDEN a golden', () => {
  expect(PAGE_CAP_MIN_MS).toBe(1_800_000);
  expect(pageCapMs(0)).toBe(PAGE_CAP_MIN_MS);
  expect(pageCapMs(145)).toBe(PAGE_CAP_MIN_MS);
  expect(pageCapMs(888)).toBe(888 * PAGE_MS_PER_GOLDEN);
  // The measured complete computers run (2288 s for 893 frames) fits with room to spare.
  expect(pageCapMs(888)).toBeGreaterThan(2288 * 1000 * 1.4);
});

test('storedGoldens counts the frame files only (not allowance.json), 0 for a page with no folder', () => {
  const dir = goldenDir('computers');
  const all = fs.readdirSync(dir);
  const frames = all.filter((f) => /\.\d+x\d+\.txt$/.test(f));
  expect(frames.length).toBeGreaterThan(0);
  expect(storedGoldens('computers')).toBe(frames.length);
  expect(all.length).toBeGreaterThanOrEqual(frames.length);
  expect(storedGoldens('no-such-page-for-cap-test')).toBe(0);
});

test('a timeout message quotes the child\'s last lines without the first-frame mark', () => {
  expect(tailLines(`boot\nstep a\n${FIRST_FRAME_MARK}\n`)).toBe('boot | step a');
  expect(tailLines(`one\ntwo\nthree`)).toBe('two | three');
  // stdout and stderr are joined on their own line, so a stdout without a closing newline cannot glue its last line to
  // stderr's first (the mark would then survive the filter); the blank line that join leaves is not a quoted line.
  expect(tailLines(`boot\n${FIRST_FRAME_MARK}\n\nerr one`)).toBe('boot | err one');
  expect(tailLines(`boot\n${FIRST_FRAME_MARK}\nerr one`)).toBe('boot | err one');
  const src = fs.readFileSync(path.join(import.meta.dir, 'goldens.ts'), 'utf8');
  expect(src).not.toContain('tailLines(out + err)');
  expect(src.split('tailLines(`${out}\\n${err}`)').length - 1).toBe(2);
  expect(tailLines(`${FIRST_FRAME_MARK}\n`)).toBe('');
});

test('the run loop stops a page at its own cap, not at a literal', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'goldens.ts'), 'utf8');
  const loop = src.slice(src.indexOf('export async function runGoldenPages'));
  // The count comes from the page's stored frames (a `const goldens = 0;` would put the flat 30 min back).
  expect(loop).toContain('const goldens = storedGoldens(id);');
  expect(loop).toContain('const capMs = pageCapMs(goldens);');
  expect(loop).toMatch(/setTimeout\(\(\) => \{ killed = true; void stopGroup\(p\); \}, capMs\)/);
  expect(loop.slice(0, loop.indexOf('return { results'))).not.toMatch(/1_800_000|1800000/);
});
