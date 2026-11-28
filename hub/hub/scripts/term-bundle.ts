#!/usr/bin/env bun
// term-bundle.ts: the terminal Hub's ship bundle alone, built without the test boundary. The `hoody` CLI build runs it
// (cli/hub-build-step.ts in the SDK) to embed the Hub. The boundary (scripts/term/netns.sh) is for the Hub's test
// tooling; bundling needs none of it. The build is the library scripts/term/build.ts runs (scripts/term/ship-build.ts:
// the strict transform, the bundle and its artifact check, exit 1 on any refusal or finding), so both entries write
// the same files for the same flags. The measurement, --compile, --stand-ins and --json are test tooling: they stay
// with scripts/term/build.ts.
//
//   bun --no-install scripts/term-bundle.ts --out <dir> [--minify] [--target <platform>] [--native-dir <dir>]
//   bun --no-install scripts/term-bundle.ts --out <dir> [--minify] --runtime node [--natives linux-x64,linux-arm64]
// each with NODE_ENV=test and BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 in the environment, and --no-measure accepted.
//
// How Bun starts it is checked first, and anything else is refused before the build is loaded:
//   NODE_ENV=test                        the value every Hub script runs with; Bun reads it when it starts and the
//                                        bundle's bytes depend on it, so one value keeps both entries' output the same.
//   BUN_RUNTIME_TRANSPILER_CACHE_PATH=0  Bun's own transpiler cache lives outside --out.
//   bun --no-install                     a package missing from node_modules is an error, never a download.
// Until then this file loads only Node's modules and two of the Hub's that import nothing else (no package).
//
// --out: a directory that does not exist yet (nothing at all there, not even a symbolic link), in an existing
// directory, outside the working directory, the Hub app directory (hub/) and any node_modules, written without a `..`
// component. Its real path is the parent's real path and its name; that one path is checked, then made with a single
// mkdir (which fails if anything appeared there), and every write and the cleanup use it. Its device and inode are read
// right after; nothing is ever removed that is not the directory with them. The build's temporary files go in a directory inside it
// (.work-*), removed before the exit; nothing is written anywhere else and nothing uses the network. (A module header
// naming one of the build's temporary files keeps only the file's name, build/verify.ts shippedHeaderPath.) A run that
// does not finish (a refusal of the engine's native package, a crash, SIGINT / SIGTERM / SIGHUP) removes the directory
// it made, and only after checking it is still that directory (same device and inode); a finished build that fails
// its checks keeps its files to read.
// --native-dir: the target's native package directory when it is not installed beside the engine (read only).
// --no-measure: accepted so the command line is the one scripts/term/build.ts takes; this entry never measures.
// Any other flag is refused, and every refusal of the command line comes before anything is written.
import fs from 'node:fs';
import path from 'node:path';
import { safeDiagnostic } from '../src/term/prim/safe';
import { NativePackageError, parseTarget, type NativePlatform } from './term/build/platforms';
import type { shipBuild, ShipBuildOptions } from './term/ship-build';

/** The Hub app directory (scripts/term/resolve.ts HUB, computed here so nothing loads a package before the checks). */
export const HUB = ((d: string): string => { try { return fs.realpathSync(d); } catch { return d; } })(path.resolve(import.meta.dirname, '..'));

/** The flags this entry takes: each with whether it takes a value. */
const FLAGS: Readonly<Record<string, boolean>> = { out: true, minify: false, 'no-measure': false, target: true, 'native-dir': true, runtime: true, natives: true };

/** How Bun was started (its environment and its own flags, process.execArgv), or the reason it is refused. */
export function startupProblem(env: Readonly<Record<string, string | undefined>>, execArgv: readonly string[]): string | null {
  if (env.NODE_ENV !== 'test') return 'run it with NODE_ENV=test (the bundle\'s bytes depend on the value Bun starts with)';
  if (env.BUN_RUNTIME_TRANSPILER_CACHE_PATH !== '0') return 'run it with BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 (Bun\'s transpiler cache is written outside --out)';
  if (!execArgv.includes('--no-install') || execArgv.some((a) => a === '-i' || a.startsWith('--install'))) return 'run it as `bun --no-install scripts/term-bundle.ts` (otherwise Bun may download a package missing from node_modules)';
  return null;
}

/** The command line as flags, or the one reason it is refused. */
export function bundleArgs(argv: readonly string[]): { values: Map<string, string | true> } | { error: string } {
  const values = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const name = a.startsWith('--') ? a.slice(2) : '';
    if (!Object.hasOwn(FLAGS, name)) return { error: `unknown argument ${JSON.stringify(a)} (flags: ${Object.keys(FLAGS).map((f) => '--' + f).join(' ')})` };
    if (values.has(name)) return { error: `--${name} is given twice` };
    if (!FLAGS[name]) { values.set(name, true); continue; }
    const v = argv[++i];
    if (v === undefined || v.startsWith('--')) return { error: `--${name} needs a value` };
    values.set(name, v);
  }
  return { values };
}

/** Whether the absolute path `p` is `dir` or lies inside it (a name that only starts with `..` is inside). */
export function within(p: string, dir: string): boolean {
  const rel = path.relative(dir, p);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

const codeOf = (e: unknown): string => String((e as NodeJS.ErrnoException)?.code ?? e);
const realDir = (d: string): string => { try { return fs.realpathSync(d); } catch { return d; } };

/** --out as given (`outdir`, resolved against `cwd`, for messages) and the one real path the run works on (`real`: the
 *  parent's real path and --out's name), or the reason refused: --out holds a `..` component, exists (anything, a
 *  symbolic link included), its parent is not an existing directory, or it lies inside the working directory, the Hub
 *  app directory or a node_modules (as written or as resolved). */
export function outdirOf(out: string, cwd: string, hub: string = HUB): { outdir: string; real: string } | { error: string } {
  // A `..` is refused rather than resolved: written after a link (`current/../x`), the filesystem takes it from the
  // link's target, while path.resolve drops the link with it, so the two would name different directories.
  if (out.split(path.sep).includes('..')) return { error: `--out ${out} must not hold a .. component: name the directory without one` };
  const outdir = path.resolve(cwd, out);
  const name = path.basename(outdir);
  if (name === '') return { error: `--out ${outdir} is not a directory this entry can make` };
  let there = true;
  try { fs.lstatSync(outdir); } catch (e) {
    // Nothing there (ENOENT), or a part of the parent that is not a directory (ENOTDIR, refused just below).
    if (codeOf(e) !== 'ENOENT' && codeOf(e) !== 'ENOTDIR') return { error: `--out ${outdir} cannot be read (${codeOf(e)})` };
    there = false;
  }
  if (there) return { error: `--out ${outdir} already exists: name a directory that does not exist yet (the entry makes it)` };
  let parent: string;
  try {
    parent = fs.realpathSync(path.dirname(outdir));
    if (!fs.statSync(parent).isDirectory()) throw new Error('ENOTDIR');
  } catch { return { error: `--out ${outdir}: its parent directory must exist` }; }
  const real = path.join(parent, name);
  for (const [what, dir] of [['the working directory', cwd], ['the Hub app directory', hub]] as const) {
    if (within(outdir, dir) || within(outdir, realDir(dir)) || within(real, dir) || within(real, realDir(dir))) return { error: `--out must lie outside ${what} (${dir})` };
  }
  if ([outdir, real].some((p) => p.split(path.sep).includes('node_modules'))) return { error: `--out ${outdir} must not lie inside a node_modules directory (the build reads package paths)` };
  return { outdir, real };
}

/** The build's options from the flags (the checks of scripts/term/build.ts, in its words), or the reason refused. */
export function bundleOptions(values: ReadonlyMap<string, string | true>, cwd: string, hub: string = HUB): { outdir: string; real: string; options: Omit<ShipBuildOptions, 'outdir' | 'tmp' | 'clean'> } | { error: string } {
  const str = (n: string): string | undefined => { const v = values.get(n); return typeof v === 'string' ? v : undefined; };
  const out = str('out');
  if (out === undefined) return { error: '--out <dir> is required' };
  const where = outdirOf(out, cwd, hub);
  if ('error' in where) return where;
  const parsed = values.has('target') ? parseTarget(str('target')) : null;
  if (parsed && 'error' in parsed) return { error: parsed.error };
  const runtime = str('runtime') ?? 'bun';
  if (runtime !== 'bun' && runtime !== 'node') return { error: `--runtime takes bun or node, not ${JSON.stringify(runtime)}` };
  if (runtime === 'node' && values.has('target')) return { error: '--runtime node takes --natives, not --target' };
  if (runtime === 'node' && values.has('native-dir')) return { error: '--runtime node takes --natives, not --native-dir' };
  if (runtime === 'bun' && values.has('natives')) return { error: '--natives is for --runtime node' };
  const natives = (str('natives') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const n of natives) {
    const p = parseTarget(n);
    if ('error' in p) return { error: `--natives: ${p.error}` };
  }
  let nativeDir: string | undefined;
  if (values.has('native-dir')) {
    nativeDir = path.resolve(cwd, str('native-dir')!);
    let isDir = false;
    try { isDir = fs.statSync(nativeDir).isDirectory(); } catch { /* refused below */ }
    if (!isDir) return { error: `--native-dir ${nativeDir} is not a directory` };
  }
  return {
    ...where,
    options: {
      minify: values.has('minify'),
      ...(parsed?.target ? { target: parsed.target } : {}),
      ...(nativeDir ? { nativeDir } : {}),
      ...(runtime === 'node' ? { runtime, ...(natives.length ? { natives: natives as NativePlatform[] } : {}) } : {}),
    },
  };
}

/** A directory's identity: what it was when made. */
export interface DirId { dev: number; ino: number }

/** Whether `dir` (a real path) is still the directory `id` names: a directory, not a link, the same device and inode. */
export function sameDir(dir: string, id: DirId): boolean {
  try {
    const st = fs.lstatSync(dir);
    return st.isDirectory() && !st.isSymbolicLink() && st.dev === id.dev && st.ino === id.ino;
  } catch { return false; }
}

/** --out made at `real` with one mkdir (it fails if anything is there) and its identity (device and inode, read right
 *  after), or the reason refused. A refusal after the mkdir removes a directory only when it is the one whose identity
 *  was read: when `real` no longer resolves to itself (a parent changed after the check) what is there may be anyone's,
 *  and when the identity cannot be read nothing says which directory is this run's; both are left, and named. */
export function makeOutdir(real: string): { id: DirId } | { error: string } {
  try { fs.mkdirSync(real); } catch (e) { return { error: `--out ${real} cannot be made (${codeOf(e)}): name a directory that does not exist yet` }; }
  const left = `nothing removed (remove ${real} if this run made it)`;
  let id: DirId;
  try {
    const st = fs.lstatSync(real);
    if (!st.isDirectory() || st.isSymbolicLink()) return { error: `--out ${real} changed while it was made: ${left}` };
    id = { dev: st.dev, ino: st.ino };
  } catch (e) { return { error: `--out ${real} cannot be read (${codeOf(e)}): ${left}` }; }
  let resolved: string;
  try { resolved = fs.realpathSync(real); } catch (e) {
    if (sameDir(real, id)) { try { fs.rmdirSync(real); return { error: `--out ${real} cannot be read (${codeOf(e)})` }; } catch { /* left: named below */ } }
    return { error: `--out ${real} cannot be read (${codeOf(e)}): ${left}` };
  }
  if (resolved !== real) return { error: `--out ${real} changed while it was made: ${left}` };
  return { id };
}

/** A refusal found after the build started: --out is no longer the directory this run made. */
class OutdirChanged extends Error {}

const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 } as const;

/** The whole run: the exit status (0 built and checked, 1 refused or failed). `execArgv`: Bun's own flags
 *  (process.execArgv). `build` is shipBuild except in tests; `signals: false` installs no signal handlers (tests). */
export async function bundleMain(argv: readonly string[], o: {
  env: Readonly<Record<string, string | undefined>>; execArgv: readonly string[]; cwd: string; hub?: string; say: (line: string) => void;
  build?: typeof shipBuild; signals?: boolean;
}): Promise<number> {
  const refuse = (why: string): number => { o.say(`ship bundle: ${why}`); return 1; };
  const startup = startupProblem(o.env, o.execArgv);
  if (startup) return refuse(startup);
  const args = bundleArgs(argv);
  if ('error' in args) return refuse(args.error);
  const chosen = bundleOptions(args.values, o.cwd, o.hub ?? HUB);
  if ('error' in chosen) return refuse(chosen.error);
  const { outdir, real, options } = chosen;
  const made = makeOutdir(real);
  if ('error' in made) return refuse(made.error);
  // Everything from here on is written under `real`, the directory this run made, and a run that does not finish
  // removes it, only while it is still that directory.
  const rollback = (): string | null => {
    if (!sameDir(real, made.id)) return `--out ${outdir} is no longer the directory this run made: nothing removed`;
    fs.rmSync(real, { recursive: true, force: true });
    return null;
  };
  const onSignal = (sig: keyof typeof SIGNALS): void => {
    try { rollback(); } finally { process.exit(128 + SIGNALS[sig]); }
  };
  const handlers = (Object.keys(SIGNALS) as (keyof typeof SIGNALS)[]).map((s) => [s, () => onSignal(s)] as const);
  if (o.signals !== false) for (const [s, h] of handlers) process.on(s, h);
  try {
    const work = fs.mkdtempSync(path.join(real, '.work-'));
    const lib = await import('./term/ship-build');
    const res = await (o.build ?? lib.shipBuild)({ ...options, outdir: real, tmp: work, clean: false });
    if (!sameDir(real, made.id)) throw new OutdirChanged(`--out ${outdir} changed during the build`);
    fs.rmSync(work, { recursive: true, force: true });
    for (const line of lib.shipReport(res, outdir)) o.say(line);
    return res.ok ? 0 : 1;
  } catch (e) {
    const kept = rollback();
    if (kept) o.say(`ship bundle: ${kept}`);
    if (e instanceof NativePackageError || e instanceof OutdirChanged) return refuse(e.message);
    throw e;
  } finally {
    for (const [s, h] of handlers) process.off(s, h);
  }
}

if (import.meta.main) {
  const say = (s: string): void => { process.stdout.write(safeDiagnostic(s, 4000) + '\n'); };
  process.exit(await bundleMain(process.argv.slice(2), { env: process.env, execArgv: process.execArgv, cwd: process.cwd(), say }));
}
