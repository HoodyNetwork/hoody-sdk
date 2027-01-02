// bun run hub:build-single [--out <file>]
// The standalone Hub: the whole Hub as ONE self-contained HTML file (hoody-sdk ships it). Opened from any origin or as a
// file, it signs in to the Hoody it is built for (shared.js STANDALONE_ORIGIN; nobody types an address) and
// then is the Hub, over HTTP.
//
// Steps: vite build with vite.single.config.mts (one JS chunk, one CSS file, the upload worker inline) into a stage
// folder, then this script writes dist/hub-single/hoody-hub.html with
//   - a meta Content-Security-Policy carrying the sha256 of every inline script and style (no 'unsafe-inline'), with
//     the plain-http loopback sources only when shared.js lists more than one origin (listsAlternative);
//   - first the memory-only guard for a page opened as a file (src/standalone/fileMemory.ts: on file:// nothing is
//     stored on the computer), then
//   - the auth scripts the served Hub loads from /auth/ inline, in their served order: fouc.js, shared.js, then the two
//     the Hub needs that the served page loads on demand (token-auth.js, hub-boot-token.js). Each goes through Bun's
//     transpiler first (no comments, no spare white space; `'use strict'` kept by keepStrict), as the API does for the
//     copies it serves: the source comments name server files and are over half of these scripts. A
//     STANDALONE_ALT_ORIGIN declaration that shared.js never reads is left out (sharedForInline);
//   - the Hub fonts (hub-fonts.css with each woff2 as a data: URL) and the icons (SVG, and the 96 px PNG the page's
//     browser alerts carry) as data: URLs;
//   - the CSS as one <style>, the bundle as one <script type="module">, each voice worklet as a blob: URL made in the page;
//   - its version right after the charset meta, `<meta name="hoody-hub-version" content="X.Y.Z">`, from the package's
//     package.json beside hub/ (hub-version.ts); a version that is missing or not X.Y.Z refuses the file;
//   - one comment after the CSP meta with the notices the file must carry (noticeFiles): the package's
//     THIRD-PARTY-NOTICES.md beside hub/ (what the file bundles, the MIT and ISC texts), the Apache License 2.0 and the
//     license of each inlined font. A missing or empty one refuses the file.
// `--api` is gone: the Hoody is built in, so it is refused (exit 2) rather than silently ignored.
// Then it refuses the file when anything still loads from outside it (a src/href that is not data:, a stylesheet
// link, an asset path, a /auth/ script), when fixture markers are present, or when it is over SIZE_BUDGET; it prints
// the size raw, gzip and brotli, and writes <file>.sha256.
// The served build (hub:build) is separate and unchanged.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fixtureScanProblems, scanFixtureMarkers } from '../e2e-live/fixture-markers';
import { API_ROOT, HUB, cacheBase, parseArgs, runTool, str } from './lib';
import { packageVersion, withVersionMeta } from './hub-version';

const PUBLIC_AUTH = path.join(API_ROOT, 'public', 'auth');
const OUT_DIR = path.join(API_ROOT, 'dist', 'hub-single');

/**
 * Where one build stages vite's output and keeps vite's cache. The stage is this invocation's own (a fresh
 * `<outDir>/.stage-XXXXXX`, removed by `done()` after assembly): vite empties its outDir, so two builds sharing one stage
 * (the docs say the build takes no lock) would read each other's half-written assets. HUB_SINGLE_STAGE names a stage
 * instead (kept: the caller owns it). The cache defaults through cacheBase, never into a node_modules outside the repo.
 */
export function singleBuildPlaces(env: Readonly<Record<string, string | undefined>> = process.env, outDir: string = OUT_DIR, root: string = API_ROOT): { stage: string; cacheDir: string; done: () => void } {
  const cacheDir = env.HUB_CACHE_DIR ?? cacheBase('.vite-hub-single', root);
  if (env.HUB_SINGLE_STAGE) return { stage: env.HUB_SINGLE_STAGE, cacheDir, done: () => {} };
  fs.mkdirSync(outDir, { recursive: true });
  const stage = fs.mkdtempSync(path.join(outDir, '.stage-'));
  return { stage, cacheDir, done: () => { fs.rmSync(stage, { recursive: true, force: true }); } };
}
/** The file must stay usable as a package asset (the limit and today's size: build-single-assemble.ts). */
export { SIZE_BUDGET, INLINE_SCRIPTS, rawTextProblem, inlineFonts, buildCsp, listsAlternative, sharedForInline, assemble, externalRefs, minifyPlainCss, keepStrict, type Assembled } from './build-single-assemble';
import { SIZE_BUDGET, INLINE_SCRIPTS, BUNDLE_FONT_LICENSES, FONT_LICENSES, assemble, inlineFonts, keepStrict, languageBlocks, listsAlternative, minifyPlainCss, sharedForInline, type LanguageEncoding } from './build-single-assemble';
import { languageTables, languageTags } from './lang-tables';
import { hubDesignerFor } from '../vite.modes';

/** The notices the file carries, as [name shown in the file, path]: the package's THIRD-PARTY-NOTICES.md (hub/ sits in
 *  the hoody-sdk package, so it is one level up), the Hub's LICENSE (Apache-2.0, also the text for its Apache-2.0
 *  libraries) and the license of each inlined font family (FONT_LICENSES, BUNDLE_FONT_LICENSES). */
function noticeFiles(): Array<readonly [string, string]> {
  return [
    ['THIRD-PARTY-NOTICES.md', path.join(API_ROOT, '..', 'THIRD-PARTY-NOTICES.md')],
    ['LICENSE', path.join(API_ROOT, 'LICENSE')],
    ...FONT_LICENSES.map((n) => [`public/auth/fonts/LICENSES/${n}`, path.join(PUBLIC_AUTH, 'fonts', 'LICENSES', n)] as const),
    ...BUNDLE_FONT_LICENSES.map((n) => [`hub/src/${n}`, path.join(HUB, 'src', n)] as const),
  ];
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

/**
 * What the package's release scan finds in the assembled file, where that scan is present: one line per finding, []
 * when it is clean, null where it is not present (a Hub built outside the SDK package). The scan reads the language blocks as the text inside them. Host names of a build that is
 * not a release are not counted.
 */
export async function releaseScanProblems(html: string, packageRoot = path.join(API_ROOT, '..')): Promise<string[] | null> {
  const scanner = path.join(packageRoot, 'scripts', 'release', 'scan-tree.ts');
  if (!fs.existsSync(scanner)) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-single-scan-'));
  const file = path.join(dir, 'hoody-hub.html');
  try {
    fs.writeFileSync(file, html);
    const mod = (await import(scanner)) as { scanTree: (o: { root: string; sidecarRoot: string; inventory: string[] }) => { findings: Array<{ line: number; category: string; pattern: string; fingerprint: string }> } };
    const found = mod.scanTree({ root: dir, sidecarRoot: packageRoot, inventory: ['hoody-hub.html'] }).findings;
    return found.filter((f) => f.category !== 'dev-domain').map((f) => `line ${f.line}: ${f.category} ${f.pattern} #${f.fingerprint}`);
  } finally {
    fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (args.api !== undefined) {
    console.error('hub:build-single: --api was removed: the file is built for its Hoody (shared.js STANDALONE_ORIGIN)');
    return 2;
  }
  const out = path.resolve(str(args.out) ?? path.join(OUT_DIR, 'hoody-hub.html'));
  return runSingleBuild(out, args);
}

/** The two steps of one build: vite into the build's own stage, then the assembly of the file from that stage. */
export interface SingleBuildSteps {
  vite: (stage: string, cacheDir: string) => Promise<number>;
  assemble: (out: string, stage: string, args: ReturnType<typeof parseArgs>) => Promise<number>;
}
const STEPS: SingleBuildSteps = {
  // NODE_ENV production, always (an inherited development value is overridden; see build.ts).
  // Twice: first the served Hub's plan alone, for the order of its styles (nothing of it is kept), then the one file.
  vite: async (stage, cacheDir) => {
    fs.mkdirSync(path.dirname(stage), { recursive: true }); // a stage the caller named may stand in a folder nobody made yet
    const plan = fs.mkdtempSync(path.join(path.dirname(stage), '.order-'));
    const order = path.join(plan, 'styles.json');
    const env = { HUB_CACHE_DIR: cacheDir, NODE_ENV: 'production' };
    try {
      const code = await runTool('vite', ['build', '--config', path.join(HUB, 'vite.config.mts'), '--outDir', path.join(plan, 'none'), '--logLevel', 'warn'], { ...env, HUB_STYLE_ORDER: order });
      if (code !== 0) return code;
      return await runTool('vite', ['build', '--config', path.join(HUB, 'vite.single.config.mts'), '--logLevel', 'warn'], { ...env, HUB_SINGLE_STAGE: stage, HUB_STYLE_ORDER_FROM: order });
    } finally {
      fs.rmSync(plan, { recursive: true, force: true });
    }
  },
  assemble: (out, stage, args) => assembleFrom(out, stage, args),
};

/** One build: its own stage (singleBuildPlaces), vite into it, the assembly from it, and the stage removed whatever
 *  happened (a failed vite or a throwing assembly too). `steps` and `places` are seams for tests. */
export async function runSingleBuild(out: string, args: ReturnType<typeof parseArgs>, steps: SingleBuildSteps = STEPS, places: ReturnType<typeof singleBuildPlaces> = singleBuildPlaces()): Promise<number> {
  try {
    const code = await steps.vite(places.stage, places.cacheDir);
    if (code !== 0) return code;
    return await steps.assemble(out, places.stage, args);
  } finally {
    places.done();
  }
}

async function assembleFrom(out: string, stage: string, args: ReturnType<typeof parseArgs>): Promise<number> {
  const htmlPath = path.join(stage, 'src', 'standalone', 'hub.html');
  const assets = new Map<string, string>();
  for (const f of walk(path.join(stage, 'assets'))) assets.set(path.basename(f), fs.readFileSync(f, 'utf8'));
  // The auth scripts minified: parsed and printed by Bun's transpiler (a parser, so `//` in a string or a regex is safe).
  const minifier = new Bun.Transpiler({ loader: 'js', target: 'browser', minifyWhitespace: true });
  const minifyProblems: string[] = [];
  const scripts = INLINE_SCRIPTS.map((n) => {
    const raw = fs.readFileSync(path.join(PUBLIC_AUTH, n), 'utf8');
    // An origin that shared.js declares and never reads stays out of the file (sharedForInline).
    const inline = n === 'shared.js' ? sharedForInline(raw) : { text: raw };
    if ('problem' in inline) minifyProblems.push(inline.problem);
    const src = 'text' in inline ? inline.text : raw;
    const kept = keepStrict(n, src, minifier.transformSync(src));
    if ('problem' in kept) minifyProblems.push(kept.problem);
    return [n, 'text' in kept ? kept.text : src] as const;
  });
  // Whether shared.js lists more than one origin (as written, not its minified copy): only then does the CSP carry the
  // plain-http loopback sources.
  const listed = listsAlternative(fs.readFileSync(path.join(PUBLIC_AUTH, 'shared.js'), 'utf8'));
  const fontsCss = inlineFonts(minifyPlainCss(fs.readFileSync(path.join(PUBLIC_AUTH, 'hub-fonts.css'), 'utf8')), (rel) => fs.readFileSync(path.join(PUBLIC_AUTH, rel)));
  const files = noticeFiles();
  // A missing file is read as empty, which assemble() refuses by name; its path is named here.
  const noticeProblems = files.filter(([, file]) => !fs.existsSync(file)).map(([, file]) => `notices: ${file} not found`);
  const notices = files.map(([name, file]) => [name, fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''] as const);
  // Every translation on disk, as data blocks: the keys once, then each language's values (src/standalone/language.ts
  // decodes the keys and the chosen language).
  // --languages none leaves them out (an English-only file).
  const how = str(args.languages) ?? 'gzip';
  if (how !== 'gzip' && how !== 'none') {
    console.error('hub:build-single: --languages takes gzip or none');
    return 2;
  }
  const src = path.join(HUB, 'src');
  // Folders of src/ whose texts this file does not carry.
  const without: string[] = [
  ];
  // The designer's tables ride along exactly when the one-file build has its flag on (the stage build's define).
  const parts = { designer: hubDesignerFor('build', 'production') };
  const tongues = how === 'none' ? [] : languageTags(src).map((tag) => [tag, JSON.stringify(Object.fromEntries(Object.entries(languageTables(src, tag, parts)).filter(([file]) => !without.some((dir) => file.startsWith(dir)))))] as const);
  const blocks = languageBlocks(tongues, 'gzip' satisfies LanguageEncoding, (text) => zlib.gzipSync(text, { level: 9, memLevel: 9 }));
  const { html: unlabelled, problems } = assemble({
    stageHtml: fs.readFileSync(htmlPath, 'utf8'),
    assets,
    scripts,
    fontsCss,
    faviconSvg: fs.readFileSync(path.join(PUBLIC_AUTH, 'favicon.svg')),
    faviconPng: fs.readFileSync(path.join(PUBLIC_AUTH, 'favicon-96x96.png')),
    loopback: 'alt' in listed && listed.alt,
    notices,
    languages: blocks.html,
  });
  // The package's version, written once into the head: what the file, a Hoody serving it and the publish check read.
  const version = packageVersion(path.join(API_ROOT, '..', 'package.json'));
  const labelled = 'version' in version ? withVersionMeta(unlabelled, version.version) : version;
  if ('problem' in labelled) problems.push(labelled.problem);
  const html = 'html' in labelled ? labelled.html : unlabelled;
  problems.push(...blocks.problems);
  problems.push(...minifyProblems);
  if ('problem' in listed) problems.push(listed.problem);
  problems.push(...noticeProblems);
  // The bundle's own files (the scan counts .js files), the assembled page, which also holds the inline auth scripts,
  // and each language's tables as text (in the page they are compressed, which a pattern cannot read).
  problems.push(...fixtureScanProblems(scanFixtureMarkers([...assets, [path.basename(out), html], ...tongues.map(([tag, json]) => [`languages.${tag}.json`, json] as const)])));
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes > SIZE_BUDGET) problems.push(`${bytes} bytes, over the ${SIZE_BUDGET} budget`);
  if (problems.length > 0) {
    // A shared.js whose origins cannot be read is named by listsAlternative and by sharedForInline: said once.
    console.error(`hub:build-single: refused:\n  ${[...new Set(problems)].join('\n  ')}`);
    return 1;
  }
  // The release's own scan, now, on the file as it will ship: a finding shows at build time, not at publish.
  const leaks = await releaseScanProblems(html);
  if (leaks === null) console.log('hub:build-single: release scan not run (its scanner is not beside this Hub)');
  else if (leaks.length > 0) {
    console.error(`hub:build-single: refused by the release scan:\n  ${leaks.join('\n  ')}`);
    return 1;
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  const digest = crypto.createHash('sha256').update(html, 'utf8').digest('hex');
  fs.writeFileSync(`${out}.sha256`, `${digest}  ${path.basename(out)}\n`);
  const gz = zlib.gzipSync(html, { level: 9 }).length;
  const br = zlib.brotliCompressSync(html, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  const mb = (n: number): string => `${(n / 1024 / 1024).toFixed(2)} MB`;
  console.log(`hub:build-single: ${path.relative(API_ROOT, out)}  ${mb(bytes)} raw, ${mb(gz)} gzip, ${mb(br)} brotli  sha256 ${digest.slice(0, 16)}…`);
  return 0;
}

if (import.meta.main) {
  main()
    .then((c) => process.exit(c))
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
