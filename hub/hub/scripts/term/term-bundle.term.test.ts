// The bundle-only entry (scripts/term-bundle.ts): how Bun must start it, its command line, where --out may be, and what
// a run leaves in and around --out; and the two options the ship build gained for it (shipBuild `tmp`, `clean: false`),
// on a tiny entry.
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HUB as RESOLVED_HUB } from './resolve';
import { NativePackageError } from './build/platforms';
import { shipBuild, type ShipBuildResult } from './ship-build';
import { bundleArgs, bundleMain, bundleOptions, HUB, makeOutdir, outdirOf, sameDir, startupProblem, within } from '../term-bundle';

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'term-bundle-test-')));
afterAll(() => { fs.rmSync(TMP, { recursive: true, force: true }); });
const dir = (name: string): string => { const d = path.join(TMP, name); fs.mkdirSync(d, { recursive: true }); return d; };
const ENV = { NODE_ENV: 'test', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' };
const BUN = ['--no-install'];
const result = (o: { outdir: string }, ok = true): ShipBuildResult => ({ ok, outdir: o.outdir, entry: 'e', files: [], refusals: [], artifact: null, folded: [], logs: [], ms: 1 });
const err = (r: object): string => (r as { error: string }).error;

describe('how Bun starts it', () => {
  test('NODE_ENV=test, the transpiler cache off and auto-install off, or a refusal', () => {
    expect(startupProblem(ENV, BUN)).toBeNull();
    expect(startupProblem({ ...ENV, NODE_ENV: 'production' }, BUN)).toContain('NODE_ENV=test');
    expect(startupProblem({ NODE_ENV: 'test' }, BUN)).toContain('BUN_RUNTIME_TRANSPILER_CACHE_PATH=0');
    expect(startupProblem({ ...ENV, BUN_RUNTIME_TRANSPILER_CACHE_PATH: '/c' }, BUN)).toContain('BUN_RUNTIME_TRANSPILER_CACHE_PATH=0');
    expect(startupProblem(ENV, [])).toContain('bun --no-install');
    expect(startupProblem(ENV, ['--no-install', '--install=force'])).toContain('bun --no-install');
    expect(startupProblem(ENV, ['-i', '--no-install'])).toContain('bun --no-install');
  });
  test('the Hub app directory is the one the build resolves (computed without loading a package)', () => {
    expect(HUB).toBe(RESOLVED_HUB);
  });
});

describe('the command line', () => {
  test('the build\'s flags only, each once, valued flags with a value', () => {
    expect('values' in bundleArgs(['--out', 'x', '--minify', '--no-measure', '--target', 'linux-x64', '--native-dir', 'n'])).toBe(true);
    for (const [argv, why] of [
      [['--compile'], /unknown argument "--compile"/],
      [['--toString'], /unknown argument/],
      [['out'], /unknown argument "out"/],
      [['--out', 'a', '--out', 'b'], /--out is given twice/],
      [['--out'], /--out needs a value/],
      [['--target', '--minify'], /--target needs a value/],
    ] as const) expect(err(bundleArgs(argv))).toMatch(why);
  });
  test('--target, --native-dir, --runtime and --natives are checked as scripts/term/build.ts checks them', () => {
    const cwd = dir('cwd-flags');
    const native = dir('a-native-package');
    const o = path.join(TMP, 'o');
    const opts = (argv: string[]) => { const a = bundleArgs(['--out', o, ...argv]) as { values: Map<string, string | true> }; return bundleOptions(a.values, cwd); };
    expect(opts(['--minify', '--target', 'linux-arm64'])).toEqual({ outdir: o, real: o, options: { minify: true, target: 'linux-arm64' } });
    expect(opts(['--target', 'win32-x64', '--native-dir', native])).toEqual({ outdir: o, real: o, options: { minify: false, target: 'win32-x64', nativeDir: native } });
    expect(opts(['--runtime', 'node', '--natives', 'linux-x64,linux-arm64'])).toEqual({ outdir: o, real: o, options: { minify: false, runtime: 'node', natives: ['linux-x64', 'linux-arm64'] } });
    expect(err(opts(['--target', 'linux-mips']))).toContain('linux-mips');
    expect(err(opts(['--runtime', 'deno']))).toBe('--runtime takes bun or node, not "deno"');
    expect(err(opts(['--runtime', 'node', '--target', 'linux-x64']))).toBe('--runtime node takes --natives, not --target');
    expect(err(opts(['--runtime', 'node', '--native-dir', native]))).toBe('--runtime node takes --natives, not --native-dir');
    expect(err(opts(['--natives', 'linux-x64']))).toBe('--natives is for --runtime node');
    expect(err(opts(['--native-dir', path.join(TMP, 'no-such-dir')]))).toBe(`--native-dir ${path.join(TMP, 'no-such-dir')} is not a directory`);
    expect(err(bundleOptions(new Map(), cwd))).toBe('--out <dir> is required');
  });
});

describe('where --out may be', () => {
  test('inside: the directory itself, a child, and a child whose name starts with ".."; outside: the parent and siblings', () => {
    expect(within('/a/b', '/a/b')).toBe(true);
    expect(within('/a/b/c', '/a/b')).toBe(true);
    expect(within('/a/b/..out', '/a/b')).toBe(true);
    expect(within('/a/b/...', '/a/b')).toBe(true);
    expect(within('/a', '/a/b')).toBe(false);
    expect(within('/a/c', '/a/b')).toBe(false);
    expect(within('/a/bc', '/a/b')).toBe(false);
  });
  test('anything already there is refused: a directory (empty too), a file, a link to a directory, a broken link', () => {
    const cwd = dir('cwd-exists');
    const link = path.join(TMP, 'link-out');
    fs.symlinkSync(dir('link-target'), link);
    const broken = path.join(TMP, 'broken');
    fs.symlinkSync(path.join(TMP, 'missing-target'), broken);
    fs.writeFileSync(path.join(TMP, 'a-file'), 'x');
    for (const p of [dir('empty'), path.join(TMP, 'a-file'), link, broken]) expect(err(outdirOf(p, cwd, dir('hub-a')))).toBe(`--out ${p} already exists: name a directory that does not exist yet (the entry makes it)`);
  });
  test('its parent must be an existing directory', () => {
    const cwd = dir('cwd-parent');
    expect(err(outdirOf(path.join(TMP, 'no-parent', 'out'), cwd, dir('hub-a')))).toBe(`--out ${path.join(TMP, 'no-parent', 'out')}: its parent directory must exist`);
    expect(err(outdirOf(path.join(TMP, 'a-file', 'out'), cwd, dir('hub-a')))).toContain('its parent directory must exist');
  });
  test('outside the working directory (a name starting with ".." too), the Hub app directory and any node_modules', () => {
    const cwd = dir('cwd-dots');
    expect(err(outdirOf(path.join(cwd, '..out'), cwd, dir('hub-a')))).toBe(`--out must lie outside the working directory (${cwd})`);
    expect(err(outdirOf(path.join(HUB, 'some-out'), dir('cwd-other')))).toBe(`--out must lie outside the Hub app directory (${HUB})`);
    const nm = dir('x/node_modules/react');
    expect(err(outdirOf(path.join(nm, 'build-output'), cwd, dir('hub-a')))).toContain('must not lie inside a node_modules directory');
    expect(outdirOf(path.join(TMP, 'elsewhere'), cwd, dir('hub-a'))).toEqual({ outdir: path.join(TMP, 'elsewhere'), real: path.join(TMP, 'elsewhere') });
  });
  test('checked on the real path, and that one path is the one worked on', () => {
    const cwd = dir('cwd-real');
    const into = path.join(TMP, 'link-into-cwd');
    fs.symlinkSync(cwd, into);
    expect(err(outdirOf(path.join(into, 'new'), cwd, dir('hub-b')))).toBe(`--out must lie outside the working directory (${cwd})`);
    const viaLink = path.join(TMP, 'cwd-via-link');
    fs.symlinkSync(cwd, viaLink);
    expect(err(outdirOf(path.join(cwd, 'new'), viaLink, dir('hub-b')))).toBe(`--out must lie outside the working directory (${viaLink})`);
    const target = dir('link-parent-target');
    fs.symlinkSync(target, path.join(TMP, 'link-parent'));
    expect(outdirOf(path.join(TMP, 'link-parent', 'out'), dir('cwd-x'), dir('hub-b'))).toEqual({ outdir: path.join(TMP, 'link-parent', 'out'), real: path.join(target, 'out') });
  });
  test('a .. component is refused: after a link the filesystem and the path text name different directories', () => {
    // builds/current links to releases/v1: the filesystem takes builds/current/.. as releases, path.resolve as builds.
    const top = dir('dotdot');
    fs.mkdirSync(path.join(top, 'releases', 'v1'), { recursive: true });
    fs.mkdirSync(path.join(top, 'builds'));
    fs.symlinkSync(path.join(top, 'releases', 'v1'), path.join(top, 'builds', 'current'));
    const cwd = dir('cwd-dotdot');
    for (const out of [`${top}/builds/current/../bundle`, `${top}/builds/../bundle`, '../bundle']) {
      expect(err(outdirOf(out, cwd, dir('hub-a')))).toBe(`--out ${out} must not hold a .. component: name the directory without one`);
    }
    // A name that only starts with dots is a name.
    expect(outdirOf(path.join(top, '..bundle'), cwd, dir('hub-a'))).toEqual({ outdir: path.join(top, '..bundle'), real: path.join(top, '..bundle') });
  });
  test('made with one mkdir: refused when anything is there by then', () => {
    const p = path.join(TMP, 'made-once');
    const made = makeOutdir(p) as { id: { dev: number; ino: number } };
    expect(sameDir(p, made.id)).toBe(true);
    expect(err(makeOutdir(p))).toContain('(EEXIST)');
    expect(err(makeOutdir(path.join(TMP, 'none', 'deep')))).toContain('(ENOENT)');
  });
  test('a failure resolving it after its identity was read removes it, as that directory only', () => {
    const p = path.join(TMP, 'made-then-realpath');
    const spy = spyOn(fs, 'realpathSync').mockImplementationOnce((() => { throw Object.assign(new Error('i/o error'), { code: 'EIO' }); }) as unknown as typeof fs.realpathSync);
    try { expect(err(makeOutdir(p))).toBe(`--out ${p} cannot be read (EIO)`); } finally { spy.mockRestore(); }
    expect(fs.existsSync(p)).toBe(false);
  });
  test('no identity read: nothing removed, and the message names it', () => {
    const p = path.join(TMP, 'made-then-lstat');
    const spy = spyOn(fs, 'lstatSync').mockImplementationOnce(() => { throw Object.assign(new Error('i/o error'), { code: 'EIO' }); });
    try { expect(err(makeOutdir(p))).toBe(`--out ${p} cannot be read (EIO): nothing removed (remove ${p} if this run made it)`); } finally { spy.mockRestore(); }
    expect(fs.statSync(p).isDirectory()).toBe(true);
  });
  test('its parent swapped right after the mkdir: an empty directory of the same name elsewhere is never removed', () => {
    // The parent is replaced by a link to a directory that already holds an empty `out`: the path now names that one.
    const elsewhere = dir('mk-swap-elsewhere');
    fs.mkdirSync(path.join(elsewhere, 'out'));
    const parent = dir('mk-swap-parent');
    const p = path.join(parent, 'out');
    const mkdir = fs.mkdirSync;
    const spy = spyOn(fs, 'mkdirSync').mockImplementationOnce(((d: string) => {
      mkdir(d);
      fs.renameSync(parent, `${parent}-moved`);
      fs.symlinkSync(elsewhere, parent);
      return undefined;
    }) as typeof fs.mkdirSync);
    try { expect(err(makeOutdir(p))).toBe(`--out ${p} changed while it was made: nothing removed (remove ${p} if this run made it)`); } finally { spy.mockRestore(); }
    expect(fs.statSync(path.join(elsewhere, 'out')).isDirectory()).toBe(true);
    expect(fs.statSync(path.join(`${parent}-moved`, 'out')).isDirectory()).toBe(true);
  });
});

describe('a run', () => {
  const run = async (argv: string[], o: { env?: Record<string, string>; execArgv?: string[]; build?: typeof shipBuild } = {}) => {
    const lines: string[] = [];
    const code = await bundleMain(argv, { env: o.env ?? ENV, execArgv: o.execArgv ?? BUN, cwd: dir('cwd-run'), say: (l) => lines.push(l), signals: false, ...(o.build ? { build: o.build } : {}) });
    return { code, lines };
  };
  const crash: typeof shipBuild = async (o) => {
    fs.writeFileSync(path.join(o.outdir, 'hub-term.js'), 'half');
    fs.writeFileSync(path.join(o.tmp!, 'css-tables.json'), '{}');
    throw new Error('stopped half way');
  };
  test('a wrong start or a bad command line: refused before anything is written', async () => {
    const out = path.join(TMP, 'never');
    expect(await run(['--out', out], { env: {} })).toEqual({ code: 1, lines: ['ship bundle: run it with NODE_ENV=test (the bundle\'s bytes depend on the value Bun starts with)'] });
    expect((await run(['--out', out], { env: { NODE_ENV: 'test' } })).lines[0]).toContain('BUN_RUNTIME_TRANSPILER_CACHE_PATH=0');
    expect((await run(['--out', out], { execArgv: [] })).lines[0]).toContain('bun --no-install');
    expect((await run(['--out', out, '--json', 'r.json'])).code).toBe(1);
    expect((await run(['--out', out, '--target', 'linux-mips'])).code).toBe(1);
    expect(fs.existsSync(out)).toBe(false);
  });
  test('--out a link to an empty directory: refused through the whole run, nothing written to its target', async () => {
    const target = dir('final-link-target');
    const link = path.join(TMP, 'final-link');
    fs.symlinkSync(target, link);
    let built = false;
    const r = await run(['--out', link], { build: async (o) => { built = true; return result(o); } });
    expect(r).toEqual({ code: 1, lines: [`ship bundle: --out ${link} already exists: name a directory that does not exist yet (the entry makes it)`] });
    expect(built).toBe(false);
    expect(fs.readdirSync(target)).toEqual([]);
  });
  test('the engine\'s native package refused: the --out it made is gone, and the advice names a flag it takes', async () => {
    const out = path.join(dir('native-none'), 'out');
    const r = await run(['--out', out, '--target', 'win32-x64']);
    expect(r.code).toBe(1);
    expect(r.lines).toEqual(['ship bundle: @opentui/core-win32-x64 is not installed beside core; pass --native-dir <its package dir>']);
    expect(fs.readdirSync(path.join(TMP, 'native-none'))).toEqual([]);
    expect('values' in bundleArgs(['--native-dir', 'x'])).toBe(true);
  });
  test('a run that does not finish removes the directory it made, and nothing beside it', async () => {
    const shared = dir('shared');
    const sibling: typeof shipBuild = async (o) => {
      // Another build made its own output beside this one meanwhile.
      fs.mkdirSync(path.join(shared, 'arm64'));
      fs.writeFileSync(path.join(shared, 'arm64', 'hub-term.js'), 'the other build');
      return crash(o);
    };
    await expect(run(['--out', path.join(shared, 'x64')], { build: sibling })).rejects.toThrow('stopped half way');
    expect(fs.readdirSync(shared)).toEqual(['arm64']);
    expect(fs.readFileSync(path.join(shared, 'arm64', 'hub-term.js'), 'utf8')).toBe('the other build');
  });
  test('--out replaced during the build (its parent swapped for a link elsewhere): nothing removed there', async () => {
    const elsewhere = dir('swap-elsewhere');
    fs.mkdirSync(path.join(elsewhere, 'out'));
    fs.writeFileSync(path.join(elsewhere, 'out', 'victim.txt'), 'keep me');
    const parent = dir('swap-parent');
    const out = path.join(parent, 'out');
    const swap = (): void => { fs.renameSync(parent, `${parent}-moved`); fs.symlinkSync(elsewhere, parent); };
    const swapThenCrash: typeof shipBuild = async (o) => { fs.writeFileSync(path.join(o.outdir, 'hub-term.js'), 'half'); swap(); throw new Error('stopped half way'); };
    const lines: string[] = [];
    await expect(bundleMain(['--out', out], { env: ENV, execArgv: BUN, cwd: dir('cwd-run'), say: (l) => lines.push(l), signals: false, build: swapThenCrash })).rejects.toThrow('stopped half way');
    expect(lines).toEqual([`ship bundle: --out ${out} is no longer the directory this run made: nothing removed`]);
    expect(fs.readdirSync(path.join(elsewhere, 'out'))).toEqual(['victim.txt']);
  });
  test('a failure setting up its temporary directory still removes the directory it made', async () => {
    const parent = dir('work-fails');
    const out = path.join(parent, 'out');
    let built = false;
    const spy = spyOn(fs, 'mkdtempSync').mockImplementationOnce(() => { throw Object.assign(new Error('no space left'), { code: 'ENOSPC' }); });
    try {
      await expect(run(['--out', out], { build: async (o) => { built = true; return result(o); } })).rejects.toThrow('no space left');
    } finally { spy.mockRestore(); }
    expect(built).toBe(false);
    expect(fs.readdirSync(parent)).toEqual([]);
  });
  test('a finished build: written into the directory it made (its real path), the temporary directory gone, its files kept also when its checks fail', async () => {
    let seen: { tmp?: string; clean?: boolean; outdir: string } | null = null;
    const fake = (ok: boolean): typeof shipBuild => async (o) => {
      seen = o;
      fs.writeFileSync(path.join(o.outdir, 'hub-term.js'), 'built');
      fs.mkdirSync(path.join(o.tmp!, 'hub-term-styles-x'));
      return result(o, ok);
    };
    const target = dir('finished-target');
    fs.symlinkSync(target, path.join(TMP, 'finished-link'));
    for (const ok of [true, false]) {
      const out = path.join(TMP, 'finished-link', `out-${ok}`);
      const r = await run(['--out', out], { build: fake(ok) });
      expect(r.code).toBe(ok ? 0 : 1);
      expect(r.lines[0]).toContain(`-> ${out}`);
      expect(seen!.outdir).toBe(path.join(target, `out-${ok}`));
      expect(seen!.clean).toBe(false);
      expect(path.dirname(seen!.tmp!)).toBe(seen!.outdir);
      expect(path.basename(seen!.tmp!)).toMatch(/^\.work-/);
      expect(fs.readdirSync(seen!.outdir)).toEqual(['hub-term.js']);
    }
  });
  test('NativePackageError is the only build error a run turns into exit 1; anything else is thrown', async () => {
    const native: typeof shipBuild = async () => { throw new NativePackageError('no such package'); };
    expect((await run(['--out', path.join(TMP, 'np')], { build: native })).lines).toEqual(['ship bundle: no such package']);
    expect(fs.existsSync(path.join(TMP, 'np'))).toBe(false);
  });
});

describe('shipBuild tmp and clean: false (a tiny entry)', () => {
  test('temporary directories go under tmp and are gone after; the given outdir is built into, not replaced', async () => {
    const tmp = dir('ship-tmp');
    const out = dir('ship-out');
    fs.writeFileSync(path.join(out, 'kept.txt'), 'the caller\'s');
    const entry = path.join(dir('ship-entry'), 'tiny.ts');
    fs.writeFileSync(entry, 'export const n = 1;\n');
    const before = fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('hub-term-'));
    let made = 0;
    const watcher = fs.watch(tmp, () => { made++; });
    try {
      const r = await shipBuild({ outdir: out, entry, fixtureGraph: false, tmp, clean: false });
      expect(r.files.map((f) => f.path)).toContain('hub-term.js');
    } finally { watcher.close(); }
    expect(made).toBeGreaterThan(0);
    expect(fs.readdirSync(tmp)).toEqual([]);
    expect(fs.readFileSync(path.join(out, 'kept.txt'), 'utf8')).toBe('the caller\'s');
    expect(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('hub-term-'))).toEqual(before);
    // Default: the outdir is replaced, as scripts/term/build.ts has always done.
    await shipBuild({ outdir: out, entry, fixtureGraph: false });
    expect(fs.existsSync(path.join(out, 'kept.txt'))).toBe(false);
  }, 120_000);
});
