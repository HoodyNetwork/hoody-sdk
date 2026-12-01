// hub:check's step inputs (check-steps.ts): its vitest runs never read the module cache, and its incremental tsc starts
// cold when a tsconfig changes, which tsc's own build info can miss.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkVitestEnv, tscBuildInfo } from './check-steps';

const read = (f: string): string => fs.readFileSync(path.join(import.meta.dir, f), 'utf8');

test('every vitest run of hub:check turns the module cache off', () => {
  expect(checkVitestEnv('/w').HUB_FS_CACHE).toBe('0');
  expect(checkVitestEnv('/w', 'billing')).toEqual({ HUB_CACHE_DIR: '/w/vite-test', HUB_FS_CACHE: '0', HUB_CHECK_PAGE: 'billing' });
  const calls = read('check.ts').split("runTool('vitest-hub'").slice(1);
  expect(calls.length).toBe(2);
  // The env argument of each call (up to the call's closing `)`), whatever is added beside it.
  for (const c of calls) expect(c.slice(0, c.indexOf('\n  );'))).toContain('checkVitestEnv(work, page)');
});

const tmp = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'hub-check-steps-'));

test('the build info name follows the tsconfig and what it extends, and drops the old name', () => {
  const hub = tmp();
  try {
    fs.writeFileSync(path.join(hub, 'base.json'), '{ "compilerOptions": { "strict": true } }\n');
    fs.writeFileSync(path.join(hub, 'tsconfig.json'), '{ "extends": "./base.json" }\n');
    const tsconfig = path.join(hub, 'tsconfig.json');
    const a = tscBuildInfo('ag', 'all', tsconfig, hub);
    expect(a.startsWith(path.join(hub, '.cache', 'tsc', 'ag') + path.sep)).toBe(true);
    expect(tscBuildInfo('ag', 'all', tsconfig, hub)).toBe(a);
    fs.mkdirSync(path.dirname(a), { recursive: true });
    fs.writeFileSync(a, 'old');
    fs.writeFileSync(path.join(path.dirname(a), 'tsc.billing.0123456789abcdef.tsbuildinfo'), 'other scope');
    fs.writeFileSync(path.join(hub, 'base.json'), '{ "compilerOptions": { "strict": false } }\n');
    const b = tscBuildInfo('ag', 'all', tsconfig, hub);
    expect(b).not.toBe(a);
    expect(fs.existsSync(a)).toBe(false);
    expect(fs.readdirSync(path.dirname(a))).toEqual(['tsc.billing.0123456789abcdef.tsbuildinfo']);
  } finally {
    fs.rmSync(hub, { recursive: true, force: true });
  }
});

test('two `paths` targets swapped: the incremental check reports the errors', () => {
  const tsc = path.resolve(import.meta.dir, '..', '..', 'node_modules', 'typescript', 'lib', 'tsc.js');
  const hub = tmp();
  try {
    const paths = (x: string, y: string) => `{ "compilerOptions": { "strict": true, "noEmit": true, "module": "ESNext", "moduleResolution": "Bundler", "paths": { "@n": ["./${x}.ts"], "@s": ["./${y}.ts"] } }, "files": ["main.ts"] }\n`;
    fs.writeFileSync(path.join(hub, 'num.ts'), 'export const v: number = 1;\n');
    fs.writeFileSync(path.join(hub, 'str.ts'), "export const v: string = 's';\n");
    fs.writeFileSync(path.join(hub, 'main.ts'), "import { v as n } from '@n';\nimport { v as s } from '@s';\nexport const both: [number, string] = [n, s];\n");
    const tsconfig = path.join(hub, 'tsconfig.json');
    const run = () => spawnSync(process.execPath, [tsc, '-p', tsconfig, '--incremental', '--tsBuildInfoFile', tscBuildInfo('ag', 'all', tsconfig, hub)], { encoding: 'utf8' });
    fs.writeFileSync(tsconfig, paths('num', 'str'));
    expect(run().status).toBe(0);
    fs.writeFileSync(tsconfig, paths('str', 'num'));
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.stdout.match(/error TS2322/g)?.length).toBe(2);
  } finally {
    fs.rmSync(hub, { recursive: true, force: true });
  }
}, 60_000);
