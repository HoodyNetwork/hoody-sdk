// The shipped Hub has no AI theme designer while __HUB_DESIGNER__ is off. The entry's flag check folds to
// `return null`, so the panel's dynamic import is never emitted, and Jump to's index leaves the flagged Account section
// out. This test builds THIS tree for every shipping target and scans each output for markers found only in the
// designer (its attributes, its own strings, the Jump to result of its section):
//   - the web Hub: the production vite build (NODE_ENV production, the flag as vite.modes.ts sets it) of this tree,
//     always fresh, into hub/.term-cache/designer-bundle, with source maps: the scan reads the emitted .js/.css/.html,
//     and the maps' sources (the emitted module graph) hold no module of kit/theme/designer;
//   - the one-file Hub: the assembled file (scripts/build-single.ts, its vite stage kept beside it), both scanned,
//     and the same stage built again with source maps, whose sources hold no module of kit/theme/designer;
//   - the terminal Hub: the ship bundle (scripts/term-bundle.ts) into a fresh directory under the system temporary
//     directory; its module graph holds Entry.term.tsx alone of kit/theme/designer (kit/theme/v3 is the shared
//     document format, not checked), and
//     no file of it (the bundle, the packed style tables) holds a marker. (The packed style tables still carry the
//     panel's stylesheet entries: class names and cell styles, no code, no text; every *.module.css is packed.)
// The terminal loader and the ship build set the flag themselves; their source is checked here.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundleTexts } from '../../../../e2e-live/fixture-markers';
import { hubDesignerFor } from '../../../../vite.modes';
import panelStrings from './panel.strings.en.json';
import lineStrings from './strings.en.json';

/** Text found only in the designer: the panel's and entry's attributes, a key and a text of its own strings tables (no
 *  other table carries them), and the tail of its Jump to section (`?section=theme`, the search index's entry). */
export const DESIGNER_MARKERS = [
  'data-designer-panel',
  'data-designer-entry',
  'data-designer-bar',
  'data-designer-card',
  'end.refusedTwice',
  'Make a theme with AI',
  '?section=theme',
] as const;

const HERE = path.dirname(new URL(import.meta.url).pathname);
const HUB = path.resolve(HERE, '../../../..');
const OUT = path.join(HUB, '.term-cache', 'designer-bundle');

/** Every source a build's source maps name (the emitted module graph), hub-relative where it is under hub/src. */
export function mapSources(root: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.name.endsWith('.map')) {
        const m = JSON.parse(readFileSync(f, 'utf8')) as { sources?: string[] };
        for (const s of m.sources ?? []) {
          const abs = path.resolve(path.dirname(f), s);
          out.push(abs.startsWith(HUB + path.sep) ? path.relative(HUB, abs) : s);
        }
      }
    }
  };
  walk(root);
  return out;
}

/** Each marker → the files that hold it. */
export function scanDesignerMarkers(files: ReadonlyArray<readonly [string, string]>): Record<string, string[]> {
  const hits: Record<string, string[]> = {};
  for (const [name, text] of files) for (const m of DESIGNER_MARKERS) if (text.includes(m)) (hits[m] ??= []).push(name);
  return hits;
}

/** The caller's environment minus Vitest's own keys, plus `extra`. */
function childEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  for (const k of Object.keys(env)) if (/^VITEST/.test(k) || k === 'TEST') delete env[k];
  return env;
}
const run = (cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): { status: number | null; log: string } => {
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, log: `${r.stdout ?? ''}\n${r.stderr ?? ''}${r.error ? `\n${String(r.error)}` : ''}` };
};
const VITE = path.join(HUB, '..', 'node_modules', 'vite', 'bin', 'vite.js');

/** The production web build of this tree into `dist`/public/auth/hub, as hub/scripts/build.ts runs vite (without its
 *  template move and compression, which add no code), plus source maps (the module graph; they are not scanned). */
function buildInto(dist: string): { status: number | null; log: string } {
  rmSync(dist, { recursive: true, force: true });
  const env = childEnv({ NODE_ENV: 'production', HUB_CACHE_DIR: path.join(dist, 'cache') });
  return run(process.execPath, ['--max-old-space-size=8192', VITE, 'build', '--config', path.join(HUB, 'vite.config.mts'), '--logLevel', 'warn', '--sourcemap', '--outDir', path.join(dist, 'public', 'auth', 'hub'), '--emptyOutDir'], path.join(HUB, '..'), env);
}

/** A web or one-file module graph (its maps' sources) holds no designer module. kit/theme/v3 is not checked: it is the
 *  shared document format, which the shell's stored-theme reader (core/hubReadyTheme) and the EN layouts
 *  (kit/layouts/composed) import too, and every v3 module the designer's production code reads (read, documents,
 *  catalogue, contract, walk) is one of those; the designer's own code lives in kit/theme/designer alone. */
function expectNoDesignerModules(sources: readonly string[]): void {
  expect(sources.filter((s) => s.startsWith('src/kit/')).length, 'no kit module in the maps: the graph check would be vacuous').toBeGreaterThan(100);
  expect(sources.filter((s) => s.startsWith('src/kit/theme/designer/'))).toEqual([]);
}

/** The one-file Hub's vite stage alone (vite.single.config.mts), with source maps: its module graph. */
function buildSingleStageWithMaps(stage: string): { status: number | null; log: string } {
  rmSync(stage, { recursive: true, force: true });
  const env = childEnv({ NODE_ENV: 'production', HUB_SINGLE_STAGE: stage, HUB_CACHE_DIR: path.join(path.dirname(stage), 'maps-cache') });
  return run(process.execPath, ['--max-old-space-size=8192', VITE, 'build', '--config', path.join(HUB, 'vite.single.config.mts'), '--logLevel', 'warn', '--sourcemap'], path.join(HUB, '..'), env);
}

/** The one-file Hub as shipped: scripts/build-single.ts writes `file`, its vite stage kept in `stage`. */
function buildSingleInto(stage: string, file: string): { status: number | null; log: string } {
  rmSync(path.dirname(file), { recursive: true, force: true });
  const env = childEnv({ NODE_ENV: 'production', HUB_SINGLE_STAGE: stage, HUB_CACHE_DIR: path.join(path.dirname(file), 'single-cache'), BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' });
  return run('bun', ['--no-install', 'scripts/build-single.ts', '--out', file], HUB, env);
}

/** The terminal ship bundle (scripts/term-bundle.ts, as the CLI build runs it) into `out`, which must not exist. */
function buildTermInto(out: string): { status: number | null; log: string } {
  const env = childEnv({ NODE_ENV: 'test', BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' });
  return run('bun', ['--no-install', 'scripts/term-bundle.ts', '--out', out], HUB, env);
}

/** The hub/src modules a terminal bundle holds, from its module header comments (`// src/…`). */
export const termModules = (bundle: string): string[] => [...bundle.matchAll(/^\/\/ (src\/\S+)$/gm)].map((m) => m[1]!);

describe('the designer bundle scan', () => {
  it('each marker is in the source it stands for (a renamed attribute, key or section would make the scan vacuous)', () => {
    const src = ['Panel.tsx', 'Entry.tsx'].map((f) => readFileSync(path.join(HERE, f), 'utf8')).join('\n');
    for (const m of DESIGNER_MARKERS.filter((x) => x.startsWith('data-'))) expect(src, m).toContain(m);
    expect(lineStrings).toHaveProperty(['end.refusedTwice']);
    expect(Object.values(panelStrings)).toContain('Make a theme with AI');
    expect(readFileSync(path.join(HUB, 'src/pages/account/view.tsx'), 'utf8')).toMatch(/\.\.\.\(__HUB_DESIGNER__ \? \[\{ id: 'theme',/);
  });

  it('finds a planted marker and passes a clean file', () => {
    expect(scanDesignerMarkers([['a.js', 'x.setAttribute("data-designer-bar","")'], ['b.js', 'const ok=1']])).toEqual({ 'data-designer-bar': ['a.js'] });
    expect(scanDesignerMarkers([['i.js', '["account","section","Theme","?section=theme",""]']])).toEqual({ '?section=theme': ['i.js'] });
    expect(scanDesignerMarkers([['b.js', 'data-designer section=browser']])).toEqual({});
  });

  it('the terminal loader and the ship build set the flag off themselves', () => {
    for (const f of ['scripts/term/loader.ts', 'scripts/term/ship-build.ts']) expect(readFileSync(path.join(HUB, f), 'utf8'), f).toMatch(/__HUB_DESIGNER__: 'false'/);
  });

  it.runIf(!hubDesignerFor('build', 'production'))(
    'a production build of this tree holds none of them, and no designer module is in its graph',
    () => {
      const b = buildInto(OUT);
      expect(b.status, b.log.slice(-4000)).toBe(0);
      const root = path.join(OUT, 'public', 'auth', 'hub');
      const files = bundleTexts([root], OUT);
      expect(files.some(([f]) => f.endsWith('.js')), 'no .js file was scanned').toBe(true);
      // The scan sees Jump to's index: a vacuous scan (no index chunk) would miss a dead section result.
      expect(files.some(([f]) => /hub-search-index/.test(f)), 'no search index chunk was scanned').toBe(true);
      expect(scanDesignerMarkers(files)).toEqual({});
      // The module graph: a designer module (the wiring, the route, the client) that carries no marker is still found.
      const sources = mapSources(root);
      expectNoDesignerModules(sources);
      rmSync(OUT, { recursive: true, force: true });
    },
    900_000,
  );

  it.runIf(!hubDesignerFor('build', 'production'))(
    'the assembled one-file Hub of this tree holds none of them',
    () => {
      const dir = path.join(OUT, 'single');
      const stage = path.join(dir, 'stage');
      const file = path.join(dir, 'out', 'hoody-hub.html');
      const b = buildSingleInto(stage, file);
      expect(b.status, b.log.slice(-4000)).toBe(0);
      const html = readFileSync(file, 'utf8');
      const files: Array<[string, string]> = [['hoody-hub.html', html], ...bundleTexts([stage], stage)];
      expect(files.some(([f]) => f.endsWith('.js')), 'no .js file of the stage was scanned').toBe(true);
      // Jump to's index is inlined in the one file: a section of its own is in it, the designer's is not.
      expect(html.includes('?section=browser'), 'no search index in the one file').toBe(true);
      expect(scanDesignerMarkers(files)).toEqual({});
      // Its module graph (the same vite stage, built again with source maps): no designer module, marker or not.
      const mapped = path.join(dir, 'maps');
      const m = buildSingleStageWithMaps(mapped);
      expect(m.status, m.log.slice(-4000)).toBe(0);
      expectNoDesignerModules(mapSources(mapped));
      rmSync(dir, { recursive: true, force: true });
    },
    900_000,
  );

  it('a terminal ship build of this tree holds Entry.term.tsx alone of the designer, and none of its markers', () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'hub-designer-term-'));
    try {
      const out = path.join(tmp, 'term');
      const b = buildTermInto(out);
      expect(b.status, b.log.slice(-4000)).toBe(0);
      const bundle = readFileSync(path.join(out, 'hub-term.js'), 'utf8');
      const mods = termModules(bundle);
      expect(mods.length, 'no module headers: the graph check would be vacuous').toBeGreaterThan(1000);
      expect(mods.filter((m) => m.startsWith('src/kit/theme/designer/'))).toEqual(['src/kit/theme/designer/Entry.term.tsx']);
      // Every file of the ship output (the bundle, the packed style tables), not the bundle alone.
      const shipped = readdirSync(out).filter((f) => /\.(js|json)$/.test(f)).map((f) => [f, readFileSync(path.join(out, f), 'utf8')] as [string, string]);
      expect(shipped.some(([f]) => /^css-tables.*\.json$/.test(f)), 'no packed style tables were scanned').toBe(true);
      expect(scanDesignerMarkers(shipped)).toEqual({});
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 900_000);

  it('termModules reads the module headers', () => {
    expect(termModules('x\n// src/kit/a.ts\ncode // src/no.ts\n// src/kit/theme/designer/Entry.term.tsx\n')).toEqual(['src/kit/a.ts', 'src/kit/theme/designer/Entry.term.tsx']);
  });
});
