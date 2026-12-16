// hub:check's step inputs (check-steps.ts): its vitest runs never read the module cache, and its incremental tsc starts
// cold when a tsconfig changes, which tsc's own build info can miss.
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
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

// tsc's incremental check of one tsconfig, run in this process (a terminal test starts no subprocess): the config read
// as `tsc -p` reads it, the incremental program on the given build info, every diagnostic tsc would print, then the
// build info written. Returns the error codes.
function incrementalCheck(tsconfig: string, tsBuildInfoFile: string): number[] {
  const host: ts.ParseConfigFileHost = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')); } };
  const cfg = ts.getParsedCommandLineOfConfigFile(tsconfig, { incremental: true, tsBuildInfoFile }, host);
  if (!cfg) throw new Error('tsconfig not read');
  const prog = ts.createIncrementalProgram({ rootNames: cfg.fileNames, options: cfg.options, configFileParsingDiagnostics: cfg.errors });
  const found = [...prog.getConfigFileParsingDiagnostics(), ...prog.getSyntacticDiagnostics(), ...prog.getOptionsDiagnostics(), ...prog.getGlobalDiagnostics(), ...prog.getSemanticDiagnostics()];
  prog.emit();
  return found.filter((d) => d.category === ts.DiagnosticCategory.Error).map((d) => d.code);
}

test('two `paths` targets swapped: the incremental check reports the errors', () => {
  const hub = tmp();
  try {
    const paths = (x: string, y: string) => `{ "compilerOptions": { "strict": true, "noEmit": true, "module": "ESNext", "moduleResolution": "Bundler", "paths": { "@n": ["./${x}.ts"], "@s": ["./${y}.ts"] } }, "files": ["main.ts"] }\n`;
    fs.writeFileSync(path.join(hub, 'num.ts'), 'export const v: number = 1;\n');
    fs.writeFileSync(path.join(hub, 'str.ts'), "export const v: string = 's';\n");
    fs.writeFileSync(path.join(hub, 'main.ts'), "import { v as n } from '@n';\nimport { v as s } from '@s';\nexport const both: [number, string] = [n, s];\n");
    const tsconfig = path.join(hub, 'tsconfig.json');
    const run = (): number[] => incrementalCheck(tsconfig, tscBuildInfo('ag', 'all', tsconfig, hub));
    fs.writeFileSync(tsconfig, paths('num', 'str'));
    expect(run()).toEqual([]);
    // The first check wrote its build info, so the second is an incremental check and not a first run.
    expect(fs.readdirSync(path.join(hub, '.cache', 'tsc', 'ag')).length).toBe(1);
    fs.writeFileSync(tsconfig, paths('str', 'num'));
    expect(run()).toEqual([2322, 2322]);
  } finally {
    fs.rmSync(hub, { recursive: true, force: true });
  }
}, 60_000);
