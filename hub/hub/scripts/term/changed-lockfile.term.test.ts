// check --changed sees a lockfile-only change (changed.ts treeHashes holds every lockfile the goldens count as a global
// input) and widens to the whole tree; the goldens and the inventory share one list (global-inputs.ts LOCKFILES).
import { afterAll, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { changedFiles, treeHashes } from './changed';
import { LOCKFILES, isLockfile } from './global-inputs';

const top = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'changed-lock-'));
afterAll(() => { fs.rmSync(top, { recursive: true, force: true }); });

test('a change to a lockfile alone is a change', () => {
  const hub = path.join(top, 'repo', 'pkg', 'hub');
  fs.mkdirSync(path.join(hub, 'src'), { recursive: true });
  fs.writeFileSync(path.join(hub, 'src', 'a.ts'), 'export const a = 1;');
  fs.writeFileSync(path.join(top, 'repo', 'pkg', 'bun.lock'), 'v1');
  fs.writeFileSync(path.join(top, 'repo', 'bun.lock'), 'w1');
  const before = treeHashes(hub);
  expect(Object.keys(before)).toEqual(expect.arrayContaining(['src/a.ts', '../bun.lock', '../../bun.lock']));
  fs.writeFileSync(path.join(top, 'repo', 'pkg', 'bun.lock'), 'v2');
  expect(changedFiles(before, treeHashes(hub))).toEqual(['../bun.lock']);
  fs.writeFileSync(path.join(top, 'repo', 'bun.lock'), 'w2');
  expect(changedFiles(before, treeHashes(hub)).filter(isLockfile)).toEqual(['../../bun.lock', '../bun.lock']);
});

test('the goldens and check --changed use the one lockfile list; a lockfile widens --changed to the whole tree', () => {
  expect(LOCKFILES).toEqual(['../../bun.lock', '../bun.lock', 'bun.lock']);
  const g = fs.readFileSync(path.join(import.meta.dir, 'goldens.ts'), 'utf8');
  expect(g).toContain('for (const lock of LOCKFILES)');
  const c = fs.readFileSync(path.join(import.meta.dir, 'check.ts'), 'utf8');
  expect(c).toMatch(/scope\.changed\.filter\(isLockfile\)[\s\S]{0,400}scope = null;/);
});
