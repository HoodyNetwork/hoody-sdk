#!/usr/bin/env bun
// The terminal Hub's ship build: one fixture-free ES module from the LIVE entry (src/term/entry.live.ts, which exports
// mountTerminalHub), plus OpenTUI's native library beside it, then a check of the artifact itself.
//
//   bun scripts/term/build.ts [--out dir] [--json report.json] [--minify] [--compile] [--no-measure]
//                             [--stand-ins]   (measurement only: never shippable, always exits 1)
//                             [--runtime node [--natives linux-x64,linux-arm64]]
//
// --runtime node: the same bundle for Node (the npm package's `hoody hub`): target node, so the engine's Node build
// (node:ffi) is bundled and no library is embedded. Instead each platform of --natives (default: this host) gets the
// engine package's library copied beside the bundle (build/node-files.ts names; the copy's sha256 must equal the
// package's), and build/node-runtime.ts is bundled as hub-node.js with those sha256 written in (the launcher checks the
// library against them before the engine maps it). No measurement and no --compile for it (both run Bun).
//
// Engine: the @opentui packages every terminal path resolves (the vendored patched build, hub/vendor/opentui,
// declared in package.json), resolved here exactly as tests and dev resolve them, with their own dependencies
// (react-reconciler at the engine's pin). One engine for every path; no load-time edits of it.
//
// Build: the strict flavour of the runtime loader's transform (resolve.ts + loader.ts), fixtures off
// (__HUB_FIXTURES__ = false, import.meta.env.PROD, NODE_ENV production), target bun. Any refusal of the transform
// (web-only module without sibling, partial sibling, unsupported import form, unresolved import, browser package) fails
// the build, naming the module and its importers.
// Artifact check (on the emitted bundle's own module list, i.e. after tree shaking): no fixture / test / placeholder /
// testing module, no build code (scripts/**, css-translate), no dev runner, no fixture entry; exactly one copy each of
// react, react-reconciler and scheduler; the native library present. Exit 1 on any finding.
// --compile also builds a single executable of the measurement harness (scripts/term/build/measure.ts), to prove the
// native library embeds. Measurements (cold start to first frame, RSS) run the built module with a fake client.
//
// The build itself is ship-build.ts (a library, also run by scripts/term-bundle.ts, the bundle-only entry). This file
// is its test-tooling entry: inside the test boundary, with the measurement, --compile, --stand-ins and --json.
import './netns-first'; // the OS boundary before anything else (netns.term.test.ts 'every entry')
import fs from 'node:fs';
import path from 'node:path';
import { HUB, SRC } from './resolve';
import { HOST_PLATFORM, NativePackageError, parseTarget, type NativePlatform } from './build/platforms';
import { shipBuild, shipReport, type ShipBuildResult } from './ship-build';
import type * as SafeMod from '../../src/term/prim/safe';

// Everything this module exported before the build moved to ship-build.ts: its importers keep importing '../build'.
export * from './ship-build';

const arg = (n: string): string | undefined => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : undefined; };
const flag = (n: string): boolean => process.argv.includes('--' + n);

if (import.meta.main) {
  const { safeDiagnostic } = (await import(path.join(SRC, 'term/prim/safe.ts'))) as typeof SafeMod;
  const say = (s: string): void => { process.stdout.write(safeDiagnostic(s, 4000) + '\n'); };
  // Default inside the hub's own cache (git-ignored), never a directory of the working copy around it.
  const outdir = path.resolve(arg('out') ?? path.join(HUB, '.term-cache', 'term-ship'));
  const standIns = flag('stand-ins');
  // --target: refused here, before any build, unless it is a listed platform.
  const parsed = flag('target') ? parseTarget(arg('target')) : null;
  if (parsed && 'error' in parsed) { say(`ship build: ${parsed.error}`); process.exit(1); }
  const target = parsed?.target;
  const runtime = arg('runtime') ?? 'bun';
  if (runtime !== 'bun' && runtime !== 'node') { say(`ship build: --runtime takes bun or node, not ${JSON.stringify(runtime)}`); process.exit(1); }
  // The Node build: one bundle for every platform, a library per platform (--natives); --target and --native-dir are
  // the Bun build's (one embedded library), --compile and the measurement run Bun.
  if (runtime === 'node' && (flag('target') || flag('native-dir') || flag('compile'))) { say('ship build: --runtime node takes --natives, not --target, --native-dir or --compile'); process.exit(1); }
  if (runtime === 'bun' && flag('natives')) { say('ship build: --natives is for --runtime node'); process.exit(1); }
  const natives = (arg('natives') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const n of natives) {
    const p = parseTarget(n);
    if ('error' in p) { say(`ship build: --natives: ${p.error}`); process.exit(1); }
  }
  const foreign = runtime === 'node' || (target !== undefined && target !== HOST_PLATFORM);
  let res: ShipBuildResult;
  try {
    res = await shipBuild({ outdir, minify: flag('minify'), standIns, ...(target ? { target } : {}), ...(arg('native-dir') ? { nativeDir: path.resolve(arg('native-dir')!) } : {}), ...(runtime === 'node' ? { runtime, ...(natives.length ? { natives: natives as NativePlatform[] } : {}) } : {}) });
  } catch (e) {
    if (!(e instanceof NativePackageError)) throw e;
    say(`ship build: ${e.message}`);
    process.exit(1);
  }
  for (const line of shipReport(res, outdir, standIns)) say(line);
  let measure: unknown = null;
  // A bundle for another platform (or for Node) is not measured here: said, never skipped silently.
  if (foreign && !flag('no-measure')) say(runtime === 'node' ? 'measure: skipped (--runtime node; the measurement runs Bun)' : `measure: skipped (target ${target} is not this host)`);
  if (foreign && flag('compile')) say(`compile: skipped (target ${target} is not this host; bun scripts/term/build/hub-ship.ts --bundle ${outdir} --target ${target} --out <dir> cross-compiles it)`);
  if (res.artifact && !flag('no-measure') && !foreign) {
    const { measureShip } = await import('./build/measure-run');
    measure = await measureShip(path.join(outdir, 'hub-term.js'));
    say(`measure: ${JSON.stringify(measure)}`);
  }
  let compiled: unknown = null;
  if (flag('compile') && res.artifact && !foreign) {
    const { compileShip } = await import('./build/measure-run');
    compiled = await compileShip(outdir);
    say(`compile: ${JSON.stringify(compiled)}`);
  }
  const json = arg('json');
  if (json) fs.writeFileSync(json, JSON.stringify({ ...res, measure, compiled }, null, 1) + '\n');
  process.exit(res.ok && !standIns ? 0 : 1);
}
