// The standalone Hub build (hub:build-single → hub/scripts/build-single.ts): the whole Hub as ONE self-contained HTML
// file that runs from any origin, file:// included, and drives a Hoody over HTTP (hoody-sdk ships it).
//
// It is the production config (vite.config.mts, build mode: same plugins, aliases, CSS module names, defines) with:
//   - entry src/standalone/hub.html → src/standalone/entry.tsx (first-run screen or the Hub's own app/main.tsx);
//   - one JS chunk (codeSplitting false: every lazy import is inlined) and one CSS file, its rules in the served Hub's
//     order (servedOrder), base './';
//   - the workers of core and of the export built inline (a blob URL at run time): a file:// page may not start a worker from a URL;
//   - the translations are not in the bundle: build-single.ts writes each as a data block in the page, and the entry
//     decodes only the chosen one (src/standalone/language.ts; hubLanguages `translations: 'page'`).
//   - the texts of the ready-made Bots packed (packReadyTexts): a megabyte that few people open.
// The voice worklets keep Vite's `?worker&url`: build-single.ts turns each emitted worklet file into a blob URL in the
// page, and fails when the bundle names any other file. Everything outside the bundle (shared.js and the other auth
// scripts, fonts, icon, CSP) is added by build-single.ts, which also checks the result.
// The served build (vite.config.mts, hub:build) is not changed by anything here.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { defineConfig, transformWithOxc, type Plugin, type UserConfig } from 'vite';
import { KEPT_NAME_FORMS } from './scripts/term/build/kept-names';
import { inServedOrder } from './scripts/page-styles';
import baseConfig, { hubLanguages, styleName } from './vite.config.mts';

const HUB = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(HUB, '..');
/** Where vite writes; build-single.ts reads it and writes the one file beside it. HUB_SINGLE_STAGE overrides it. */
export const SINGLE_STAGE_DIR = process.env.HUB_SINGLE_STAGE ?? path.join(API_ROOT, 'dist', 'hub-single', '.stage');
export const SINGLE_ENTRY_HTML = path.join(HUB, 'src', 'standalone', 'hub.html');

/** The files that start a worker, by their path in src, each construction as its source writes it and what stands there in the one file.
 *  A file has one worker beside it, named in the construction. */
const WORKERS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  'kit/agent/exportHost': [["new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module', name: 'hub-export' })", "new HubWorker({ name: 'hub-export' })"]],
  'core/upload': [["new Worker(new URL('./upload.worker.ts', import.meta.url), { type: 'module', name: 'hub-upload' })", "new HubWorker({ name: 'hub-upload' })"]],
  'core/web-login': [
    // Vite has no inline form of it that keeps the page's origin, so its few lines are in the page as text. The Worker below
    // is for a browser that has no shared workers.
    ["new SharedWorker(new URL('./web-login.worker.ts', import.meta.url), { type: 'module', name: 'hub-login' })", "new SharedWorker(URL.createObjectURL(new Blob([HUB_WORKER_TEXT], { type: 'text/javascript' })), { type: 'module', name: 'hub-login' })"],
    ["new Worker(new URL('./web-login.worker.ts', import.meta.url), { type: 'module', name: 'hub-login' })", "new HubWorker({ name: 'hub-login' })"],
  ],
};

/** Vite's own minifier with all it does by default, minus the names it must not give out. */
export const SINGLE_MINIFY = { compress: true, mangle: { reserved: [...KEPT_NAME_FORMS] }, codegen: true };

/** A picture the served Hub loads as a file of its own (`?no-inline`) stands in the one file like every other asset. */
function inlinePictures(): Plugin {
  return {
    name: 'hub-single-inline-pictures',
    enforce: 'pre',
    resolveId(source, importer, options) {
      if (!/[?&]no-inline(?=&|$)/.test(source)) return null;
      return this.resolve(source.replace(/([?&])no-inline(&|$)/, (_, a: string, b: string) => (b ? a : '')), importer, { ...options, skipSelf: true });
    },
  };
}

/** These workers, built inline. A changed construction line fails the build instead of shipping a worker the file cannot
 *  start. */
function inlineWorkers(): Plugin {
  return {
    name: 'hub-single-workers',
    enforce: 'pre',
    async transform(code, id) {
      const name = /[\\/]src[\\/]([\w\\/-]+)\.ts$/.exec(id.split('?')[0] ?? '')?.[1]?.replaceAll('\\', '/') ?? '';
      const lines = Object.hasOwn(WORKERS, name) ? WORKERS[name]! : null;
      if (!lines) return null;
      const worker = /'\.\/([\w-]+)\.worker\.ts'/.exec(lines[0]![0])![1]!;
      let out = code;
      for (const [from, to] of lines) {
        if (!out.includes(from)) this.error(`hub-single: ${name}.ts no longer starts its worker as \`${from}\`; update vite.single.config.mts`);
        out = out.replace(from, to);
      }
      const file = path.join(HUB, 'src', path.dirname(name), `${worker}.worker.ts`);
      const text = out.includes('HUB_WORKER_TEXT') ? `const HUB_WORKER_TEXT = ${JSON.stringify((await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code)};\n` : '';
      return { code: `import HubWorker from './${worker}.worker.ts?worker&inline';\n${text}${out}`, map: null };
    },
  };
}

const READY_TEXT = /[\\/]made[\\/]([a-z0-9-]+)\.json$/;
const READY_TEXTS_BY = /[\\/]pages[\\/]bots[\\/]ready[\\/]texts\.ts$/;
const READY_PACKED = '\0hub-single-ready:';

/** The ready-made Bots' long texts (pages/bots/ready/made, loaded on demand by texts.ts): each is in the file as base64 of
 *  its gzipped JSON, read back by language.ts decodeBlock. The module's default is a thenable, so nothing is unpacked before somebody awaits it. */
function packReadyTexts(): Plugin {
  const ready = path.join(HUB, 'src', 'pages', 'bots', 'ready', 'made');
  return {
    name: 'hub-single-ready-texts',
    enforce: 'pre',
    resolveId(source, importer) {
      const name = READY_TEXT.exec(source)?.[1];
      return name && READY_TEXTS_BY.test((importer ?? '').split('?')[0] ?? '') ? READY_PACKED + name : null;
    },
    load(id) {
      if (!id.startsWith(READY_PACKED)) return null;
      const file = path.join(ready, `${id.slice(READY_PACKED.length)}.json`);
      this.addWatchFile(file);
      const packed = zlib.gzipSync(JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8'))), { level: 9, memLevel: 9 }).toString('base64');
      return {
        code: `import { decodeBlock } from ${JSON.stringify(path.join(HUB, 'src', 'standalone', 'language.ts'))};\nexport default { then: (ok, no) => decodeBlock(${JSON.stringify(packed)}, 'gzip').then(ok, no) };\n`,
        map: null,
      };
    },
  };
}

/** The styles stand in the order the served Hub loads them (HUB_STYLE_ORDER_FROM, written by build-single.ts right before).
 *  In one chunk they would stand as the modules are run, pages' before the shell's, and of two rules of the same weight on
 *  one element another one would win than in the served Hub: Bot tiles lay on their side that way. */
function servedOrder(): Plugin {
  return {
    name: 'hub-single-style-order',
    configResolved(config) {
      const from = process.env.HUB_STYLE_ORDER_FROM;
      if (!from) throw new Error('hub-single: no order for the styles (HUB_STYLE_ORDER_FROM); build it with scripts/build-single.ts');
      const order = JSON.parse(fs.readFileSync(from, 'utf8')) as string[];
      const css = config.plugins.find((p) => p.name === 'vite:css-post');
      const hook = css?.renderChunk;
      if (!css || typeof hook !== 'function') throw new Error("hub-single: Vite's step that joins the styles has changed; look at servedOrder again");
      // Vite joins the styles as they stand in chunk.modules.
      css.renderChunk = function (code, chunk, ...rest) {
        const { ids, unknown } = inServedOrder(Object.keys(chunk.modules), order, styleName);
        if (unknown.length > 0) this.error(`hub-single: styles the served Hub does not have, so their place is not known:\n  ${unknown.join('\n  ')}`);
        const modules = Object.fromEntries(ids.map((id) => [id, chunk.modules[id]!]));
        return hook.call(this, code, new Proxy(chunk, { get: (at, key) => (key === 'modules' ? modules : Reflect.get(at, key, at)) }), ...rest);
      };
    },
  };
}

export default defineConfig(async (env): Promise<UserConfig> => {
  const made = typeof baseConfig === 'function' ? await baseConfig({ ...env, command: 'build', mode: 'production' }) : baseConfig;
  const base = made as UserConfig;
  if (!fs.existsSync(SINGLE_ENTRY_HTML)) throw new Error(`hub-single: missing ${SINGLE_ENTRY_HTML}`);
  const output = base.build?.rolldownOptions?.output;
  const baseOutput = Array.isArray(output) ? output[0] : output;
  return {
    ...base,
    define: {
      ...base.define,
    },
    base: './',
    plugins: [...(base.plugins ?? []).filter((p) => !(p && typeof p === 'object' && 'name' in p && p.name === 'hub-languages')), hubLanguages({ translations: 'page', designer: base.define?.__HUB_DESIGNER__ === 'true' }), inlinePictures(), inlineWorkers(), packReadyTexts(), servedOrder()],
    build: {
      ...base.build,
      outDir: SINGLE_STAGE_DIR,
      emptyOutDir: true,
      cssCodeSplit: false,
      modulePreload: false,
      assetsInlineLimit: () => true,
      rolldownOptions: {
        ...base.build?.rolldownOptions,
        input: SINGLE_ENTRY_HTML,
        // One chunk holds so many names that a build comes past the short words a package check refuses (kept-names.ts).
        output: { ...baseOutput, codeSplitting: false, minify: SINGLE_MINIFY },
      },
    },
    worker: { ...base.worker, format: 'iife' },
  };
});
