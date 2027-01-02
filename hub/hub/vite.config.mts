// Vite config of the Hub v3 app. The hub:* scripts (hub/scripts) drive it.
//
// Modes:
//   build (hub:build; not part of `npm run build`): the production bundle, base /auth/hub/.
//     __HUB_FIXTURES__ is false, so fixture branches fold away, and devOnly() lets the build drop
//     the fixture world, the fixture boot, the demo page and the kit gallery once nothing live uses
//     them (proof: hub:build output carries no fixture account; see app/pages.ts).
//   fixtures (hub:dev, hub:shots, page specs): pages read their fixtures.ts through the fake
//     transport; the live-only <head> block (boot gate, shared.js) is stripped.
// Environment set by the scripts:
//   HUB_PAGE       hub:dev --page <id>: the router keeps that page plus the shell.
//   HUB_CACHE_DIR  the Vite cache folder, set per run so that parallel runs do not share one.
import { gzipSync } from 'node:zlib';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { coreBarrelFor, hubBoardPairFor, hubDesignerFor, hubFixturesFor, hubReadyThemesFor } from './vite.modes';
import { configDefaults } from 'vitest/config';
import { creditedStylesheets } from './scripts/build-credits.ts';
import { drawingProblems } from './scripts/build-drawings.ts';
import { onlyFetches, sampleProblems, unseenProblems } from './scripts/build-samples.ts';
import { pageStyles, servedStyleOrder } from './scripts/page-styles.ts';
import { pageFiles } from './scripts/page-chunks.ts';
import { bootStrings } from './scripts/page-boot-strings.ts';
import { inStart, languageParts, languageTables, languageTags, translatedIn } from './scripts/lang-tables.ts';
import { pagesIndex, SEARCH_INDEX, searchIndexModule, SRC_DIR, type SectionFlags } from './scripts/search-index-gen.ts';
import { NODE_ISOLATED, NODE_SHARED } from './vitest.lists.mts';
import { expandsFromDisk } from './scripts/vitest-cache-scan.ts';

const HUB = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(HUB, '..');
const PUBLIC_AUTH = path.join(API_ROOT, 'public', 'auth');
const HUB_OUT_DIR = path.join(API_ROOT, 'dist', 'public', 'auth', 'hub');

/**
 * Tests read public/auth/shared.js?raw (the auth pages' session library), which sits outside HUB.
 * Vitest adds only the config folder, its own folder and the workspace root it finds above HUB, so a
 * tree with no package.json above hub/ (or with public/ linked in) refused it ("Denied ID"). Allowed by
 * path and by real path.
 */
function testFsAllow(): string[] {
  const dirs = [PUBLIC_AUTH];
  try {
    dirs.push(fs.realpathSync(PUBLIC_AUTH));
  } catch {
    // No public/auth in this tree: the tests that read it fail on the import itself.
  }
  return dirs;
}

const LIVE_BLOCK = /<!--\s*hub:live\s*-->[\s\S]*?<!--\s*\/hub:live\s*-->/g;

/** Fixtures mode never loads the live boot scripts: they would bounce a visitor without a session. */
function liveBlock(fixtures: boolean): Plugin {
  return {
    name: 'hub-live-block',
    transformIndexHtml(html) {
      // Fixtures mode: no live scripts, and no server placeholders (nothing substitutes them).
      return fixtures
        ? html.replace(LIVE_BLOCK, '').replace(/\{\{\s*[A-Z_]+\s*\}\}/g, '')
        : html.replace(/<!--\s*\/?hub:live\s*-->\n?/g, '');
    },
  };
}

/**
 * Dev-only modules are marked side-effect free, so the build drops them when only folded-away
 * fixture branches import them. A live path that really uses one keeps it (and the grep shows it).
 */
const DEV_ONLY = [
  /\/src\/core\/(world|world\.crowded|fixtures|fixtures\.edge|fixtures\.edge\.model|fixture-boot|index\.fixtures|sampleStart|sampleBlock\.web)\.ts$/,
  /\/src\/pages\/demo\//,
  /\/src\/kit\/gallery\//,
  /\/src\/pages\/programs\/run\/samples\.ts$/,
];
/** The country flag font's credit (kit/base.css's legal comment) first in each built stylesheet that names the font:
 *  the minifier drops a `/*!` comment anywhere else (scripts/build-credits.ts). */
function flagCredit(): Plugin {
  return {
    name: 'hub-flag-credit',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const css = Object.values(bundle).flatMap((out): Array<[string, string]> =>
        out.type === 'asset' && out.fileName.endsWith('.css') ? [[out.fileName, typeof out.source === 'string' ? out.source : new TextDecoder().decode(out.source)]] : [],
      );
      // Nothing names the font (no flag face in this build): nothing is read or changed.
      for (const [name, text] of creditedStylesheets(css, () => fs.readFileSync(path.join(HUB, 'src/kit/base.css'), 'utf8'))) {
        const out = bundle[name];
        if (out?.type === 'asset') out.source = text;
      }
    },
  };
}

/** Stops a build that loads a drawing with the start of the Hub, or a scene before the words of its page or with another
 *  page (scripts/build-drawings.ts). */
function drawingPlaces(): Plugin {
  return {
    name: 'hub-drawing-places',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle).flatMap((out) => (out.type === 'chunk' ? [{ fileName: out.fileName, isEntry: out.isEntry, imports: out.imports, dynamicImports: out.dynamicImports, modules: out.moduleIds }] : []));
      const problems = drawingProblems(files);
      if (problems.length > 0) this.error(`drawings in the wrong place (HUB-GUIDE.md "Drawings and scenes"):\n  ${problems.join('\n  ')}`);
    },
  };
}

/** Stops a build that kept sample data, by what is really in it (scripts/build-samples.ts). It reads `chunk.modules`, which here is Vite's own
 *  list and not the bundler's: unseenProblems says when the two do not belong together (pageGroups keeps them apart). */
function sampleData(): Plugin {
  return {
    name: 'hub-sample-data',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).flatMap((out) => (out.type === 'chunk' ? [out] : []));
      // The one-file Hub has no page files of its own to look for: everything is in one part.
      const views = chunks.every((out) => out.isEntry) ? [] : [...manifests().views.keys()].map(styleName);
      const unseen = unseenProblems(chunks, views, styleName);
      if (unseen.length > 0) this.error(`the check for sample data cannot see the whole build (scripts/build-samples.ts):\n  ${unseen.join('\n  ')}`);
      const kept = chunks.flatMap((out) => Object.entries(out.modules).map(([id, m]) => {
        return { file: styleName(id), length: m.code !== null && onlyFetches(m.code) ? 0 : m.renderedLength, exports: this.getModuleInfo(id)?.exports ?? [], used: m.renderedExports };
      }));
      const source = new Map(kept.filter((k) => /^src\/.*\.tsx?$/.test(k.file) && fs.existsSync(path.join(HUB, k.file))).map((k) => [k.file, fs.readFileSync(path.join(HUB, k.file), 'utf8')] as const));
      const problems = sampleProblems(kept, source, chunks.every((out) => out.isEntry));
      if (problems.length > 0) this.error(`sample data in the production build (scripts/build-samples.ts):\n  ${problems.join('\n  ')}`);
    },
  };
}

function devOnly(): Plugin {
  return {
    name: 'hub-dev-only',
    apply: 'build',
    transform(code, id) {
      return DEV_ONLY.some((re) => re.test(id.split('?')[0] ?? '')) ? { code, map: null, moduleSideEffects: false } : null;
    },
  };
}

/**
 * Kit modules only define things at load, so the build marks them side-effect free: a kit module nothing uses is
 * dropped even though the '@kit' barrel imports it (with the CSS module it binds). A module counts as pure only when
 * it is made of the forms the conformance test allowlists; every other module keeps the default and is listed here.
 * src/kit/kitpure.conformance.test.ts parses every kit module and fails on an unlisted module or a stale entry.
 */
export const KIT_IMPURE: readonly string[] = [
  'kit/BotWith.tsx',
  'kit/PointSign.tsx',
  'kit/agent/AttachChips.tsx',
  'kit/agent/AttachPicture.tsx',
  'kit/agent/Composer.tsx',
  'kit/agent/ConvHeader.tsx',
  'kit/agent/DisplayShot.tsx',
  'kit/agent/ExportRows.tsx',
  'kit/agent/GateCard.tsx',
  'kit/agent/GateDock.tsx',
  'kit/agent/Held.tsx',
  'kit/agent/JumpToNewest.tsx',
  'kit/agent/LineFold.tsx',
  'kit/agent/LinkMark.tsx',
  'kit/agent/LocalPort.tsx',
  'kit/agent/NeedsBar.tsx',
  'kit/agent/NotUsedCard.tsx',
  'kit/agent/PathMark.tsx',
  'kit/agent/Reply.tsx',
  'kit/agent/ResultRow.tsx',
  'kit/agent/RetryDialog.tsx',
  'kit/agent/SessionTab.tsx',
  'kit/agent/SessionView.tsx',
  'kit/agent/SlashMenu.tsx',
  'kit/agent/SplitLayout.tsx',
  'kit/agent/StartModel.tsx',
  'kit/agent/StepTrail.tsx',
  'kit/agent/approver-custody.ts',
  'kit/agent/code.ts',
  'kit/agent/convComposer.ts',
  'kit/agent/decisionEvidence.ts',
  'kit/agent/displayShot.ts',
  'kit/agent/export.worker.ts',
  'kit/agent/export/names.ts',
  'kit/agent/export/zip.ts',
  'kit/agent/exportReads.ts',
  'kit/agent/live/eval/run.ts',
  'kit/agent/sessionImage.ts',
  'kit/agent/slim/Crew.tsx',
  'kit/agent/slim/SlimHead.tsx',
  'kit/agent/slim/SlimLimit.tsx',
  'kit/agent/slim/SlimWait.tsx',
  'kit/agent/states/AgentStates.tsx',
  'kit/agent/things/ThingMark.tsx',
  'kit/ask.ts',
  'kit/botBody.tsx',
  'kit/calm/HelpPop.tsx',
  'kit/calm/ThingCards.tsx',
  'kit/calm/index.tsx',
  'kit/chat/ChatHead.tsx',
  'kit/chat/Face.tsx',
  'kit/chat/Figure.tsx',
  'kit/chat/Lamp.tsx',
  'kit/chat/MessageBox.tsx',
  'kit/chat/ModelControl.tsx',
  'kit/chat/Outline.tsx',
  'kit/chat/PlainBox.tsx',
  'kit/chat/Talk.tsx',
  'kit/chat/TaskRow.tsx',
  'kit/chat/run/FoldCommand.tsx',
  'kit/chat/run/LineRow.tsx',
  'kit/chat/run/RunList.tsx',
  'kit/chat/run/RunRow.tsx',
  'kit/chat/side/Changes.tsx',
  'kit/chat/side/CodeLines.tsx',
  'kit/chat/side/FileLook.tsx',
  'kit/chat/side/SidePanel.tsx',
  'kit/chat/side/ViewTabs.tsx',
  'kit/chat/side/more/MoreRow.tsx',
  'kit/chat/useRealmPlace.tsx',
  'kit/controls/Button.tsx',
  'kit/controls/ComputerLink.tsx',
  'kit/controls/ComputerNames.tsx',
  'kit/controls/Kbd.tsx',
  'kit/controls/Link.tsx',
  'kit/controls/SegmentedControl.tsx',
  'kit/controls/SideTabs.tsx',
  'kit/controls/Tabs.tsx',
  'kit/controls/joined.ts',
  'kit/data/ComputerGroup.tsx',
  'kit/data/ComputerSign.tsx',
  'kit/data/CountTiles.tsx',
  'kit/data/DataTable.tsx',
  'kit/data/FigureWords.tsx',
  'kit/data/FilterChips.tsx',
  'kit/data/FilterFace.tsx',
  'kit/data/FilterPicks.tsx',
  'kit/data/FilterRange.tsx',
  'kit/data/FilterWindow.tsx',
  'kit/data/Ids.tsx',
  'kit/data/IpInfo.tsx',
  'kit/data/ServiceTiles.tsx',
  'kit/data/UnreadComputers.tsx',
  'kit/data/codeLang.ts',
  'kit/data/drag.tsx',
  'kit/data/highlight.ts',
  'kit/data/highlightLangs.ts',
  'kit/data/highlightWeb.ts',
  'kit/diagram/Diagram.tsx',
  'kit/diagram/DiagramBox.tsx',
  'kit/diagram/layout.ts',
  'kit/format.ts',
  'kit/forms/CodeEditor.tsx',
  'kit/forms/MoreSettings.tsx',
  'kit/forms/Secret.tsx',
  'kit/forms/Select.tsx',
  'kit/forms/SettingGroup.tsx',
  'kit/forms/SettingsForm.tsx',
  'kit/forms/sshKey.ts',
  'kit/icons.tsx',
  'kit/layouts/AreaGroup.tsx',
  'kit/layouts/CardEdge.tsx',
  'kit/layouts/ColumnHead.tsx',
  'kit/layouts/Faq.tsx',
  'kit/layouts/Layouts.tsx',
  'kit/layouts/ListDetailPage.tsx',
  'kit/layouts/PageHeader.tsx',
  'kit/layouts/PanelSections.tsx',
  'kit/layouts/RailPane.tsx',
  'kit/layouts/anatomy/Section.tsx',
  'kit/layouts/fieldAboveFoot.ts',
  'kit/layouts/headSlot.tsx',
  'kit/lazyPanel.tsx',
  'kit/live/LiveView.tsx',
  'kit/live/Scaled.tsx',
  'kit/live/WaitingScreen.tsx',
  'kit/live/Wallpaper.tsx',
  'kit/look/ActBoxes.tsx',
  'kit/look/Gauges.tsx',
  'kit/look/Lit.tsx',
  'kit/look/ProgramTags.tsx',
  'kit/look/Scene.tsx',
  'kit/look/SpecSheet.tsx',
  'kit/look/ToolSign.tsx',
  'kit/look/parts.tsx',
  'kit/look/readyTunes.ts',
  'kit/mention/MentionChip.tsx',
  'kit/mention/MentionMenu.tsx',
  'kit/mention/mention.list.ts',
  'kit/mention/mention.pure.ts',
  'kit/overlays/BoxList.tsx',
  'kit/overlays/Dialog.tsx',
  'kit/overlays/Drawer.tsx',
  'kit/overlays/HoverCard.tsx',
  'kit/overlays/InfoTip.tsx',
  'kit/overlays/Menu.tsx',
  'kit/overlays/MenuSign.tsx',
  'kit/overlays/NameMenu.tsx',
  'kit/overlays/Popover.tsx',
  'kit/overlays/TipParts.tsx',
  'kit/overlays/WindowScene.tsx',
  'kit/overlays/hoverTip.tsx',
  'kit/overlays/titleTips.ts',
  'kit/overlays/useWindowScene.ts',
  'kit/path/oneFile.pure.ts',
  'kit/path/oneFile.ts',
  'kit/perf.ts',
  'kit/person/GroupMenu.tsx',
  'kit/person/PersonButton.tsx',
  'kit/pick/ColorPick.tsx',
  'kit/pick/FolderPick.tsx',
  'kit/pick/ModelPickParts.tsx',
  'kit/pick/OneLine.tsx',
  'kit/pick/PathBar.tsx',
  'kit/pick/Pick.tsx',
  'kit/pick/PickFlag.tsx',
  'kit/pick/PickScene.tsx',
  'kit/pick/PickShell.tsx',
  'kit/pick/PickTiles.tsx',
  'kit/pick/WhenPick.tsx',
  'kit/pick/things.tsx',
  'kit/pickers/LanguageFlag.tsx',
  'kit/pickers/SignInSteps.tsx',
  'kit/pickers/modelPaging.ts',
  'kit/pickers/providerFigure.tsx',
  'kit/shortform/index.tsx',
  'kit/shortform/told.tsx',
  'kit/start/parts.tsx',
  'kit/states/OffScreen.tsx',
  'kit/states/Toast.tsx',
  'kit/states/UpdateBand.tsx',
  'kit/states/errorWords.ts',
  'kit/steps/AppSketch.tsx',
  'kit/steps/StartPage.tsx',
  'kit/steps/TryCard.tsx',
  'kit/strings.ts',
  'kit/theme/designer/codes.ts',
  'kit/theme/designer/contract.ts',
  'kit/theme/designer/fixtures/contract-v3.ts',
  'kit/theme/designer/result.ts',
  'kit/theme/designer/route.ts',
  'kit/theme/designer/tilesGuide.ts',
  'kit/theme/designer/wiring.live.ts',
  'kit/theme/designer/words.ts',
  'kit/theme/look/contrast.ts',
  'kit/theme/look/css.ts',
  'kit/theme/rules.ts',
  'kit/theme/tune.ts',
  'kit/theme/v3/catalogue.ts',
  'kit/theme/v3/contract.ts',
  'kit/theme/v3/documents.ts',
  'kit/theme/v3/keeper.ts',
  'kit/theme/v3/kept.ts',
  'kit/theme/v3/patch.ts',
  'kit/theme/v3/program.ts',
  'kit/theme/v3/read.ts',
  'kit/theme/v3/text.ts',
  'kit/theme/v3/tiles.ts',
  'kit/theme/v3/walk.ts',
  'kit/thing/ComputerSide.tsx',
  'kit/thing/Thing.tsx',
  'kit/widgets/AgentHint.tsx',
  'kit/widgets/AgentHintParts.tsx',
  'kit/widgets/AgentHintSetup.tsx',
  'kit/widgets/Chart.pure.ts',
  'kit/widgets/Chart.tsx',
  'kit/widgets/StarButton.tsx',
  'kit/widgets/figures.pure.ts',
  'kit/windowParams.ts',
];
function kitPure(): Plugin {
  return {
    name: 'hub-kit-pure',
    apply: 'build',
    transform(code, id) {
      const rel = /\/src\/(kit\/.+\.tsx?)$/.exec(id.split('?')[0] ?? '')?.[1];
      return rel && !rel.startsWith('kit/gallery/') && !KIT_IMPURE.includes(rel) ? { code, map: null, moduleSideEffects: false } : null;
    },
  };
}

/**
 * Vitest's module cache (test.fsModuleCache) keys a transformed module on its id, its own text, NODE_ENV and parts of
 * the Vite config (its plugin names, resolve options and the text of the files this config imports), and skips a
 * module whose text holds the string `import.meta.glob` or a plain `import(\`...${x}\`)`. A virtual module (the page
 * boot strings, the languages, the search index) is keyed on what its load hook returns, so the files it reads are
 * in its key. Four inputs it misses would let a test run against a stale transform, so this plugin closes them:
 * - A transform that reads other files and that Vitest does not spot: scripts/vitest-cache-scan.ts reads each module
 *   with a lexer and names the ones Vite may expand from other files, which are never stored. No plugin of this config
 *   adds such an expansion to a module's code; one that did would need the same rule.
 * - The define values (__HUB_PAGE__, __HUB_FIXTURES__).
 * - The bytes of this file. Vite's runner config loader leaves the config file itself out of its dependency list, so
 *   a changed transform body under the same plugin name would otherwise keep the old transforms.
 * - The tsconfig files Vite's TypeScript transform reads (jsx and other compiler options): every tsconfig*.json under
 *   hub/ (tsconfigDigest), with what they extend and reference. When that set can not be established completely, the
 *   cache is off for the run (the config's fsModuleCache), never keyed on a partial set.
 */
function vitestCacheKeys(define: Record<string, string>, tsconfig: string | null): Plugin {
  const config = crypto.createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex');
  const key = JSON.stringify({ define, tsconfig, config });
  return {
    name: 'hub-vitest-cache-keys',
    configureVitest({ defineCacheKeyGenerator }) {
      defineCacheKeyGenerator(({ sourceCode }) => (expandsFromDisk(sourceCode) ? false : key));
    },
  };
}

/**
 * The bytes of every tsconfig*.json under hub/ and of the package root's tsconfig.json, plus every file they extend or reference,
 * or null when that set can not be established completely (an unreadable directory or tsconfig, a file that is not
 * JSONC, an `extends` naming a package): the caller then turns the cache off. hub/.check (the per-page configs hub:check
 * writes for its tsc step, never read by Vite), the cache folders (.cache, .term-cache), node_modules and build output are
 * pruned before the walk enters them: otherwise one check run would change the cache keys of every other run.
 */
function tsconfigDigest(): string | null {
  const h = crypto.createHash('sha256');
  const todo = [path.join(API_ROOT, 'tsconfig.json')];
  const skip = /^(?:\.check|\.cache|\.term-cache|node_modules|dist|\.vite.*)$/;
  const walk = (dir: string): boolean => {
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return false;
    }
    for (const e of ents) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!skip.test(e.name) && !walk(f)) return false;
      } else if (/^tsconfig.*\.json$/.test(e.name)) todo.push(f);
    }
    return true;
  };
  if (!walk(HUB)) return null;
  todo.sort();
  const seen = new Set<string>();
  while (todo.length) {
    const f = todo.shift() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    let text: string;
    try {
      text = fs.readFileSync(f, 'utf8');
    } catch (e) {
      // A missing extends/reference target is an input too (creating it changes the key); anything else is not knowable.
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT' || f === path.join(API_ROOT, 'tsconfig.json')) return null;
      h.update(`${f}\n\0missing\n`);
      continue;
    }
    h.update(`${f}\n${text}\n`);
    const json = parseJsonc(text);
    if (!json || typeof json !== 'object') return null;
    const { extends: ext, references } = json as { extends?: unknown; references?: unknown };
    for (const t of ext === undefined ? [] : Array.isArray(ext) ? ext : [ext]) {
      if (typeof t !== 'string' || !/^\.{1,2}\/|^\//.test(t)) return null; // a package (or odd) extends: not followed, cache off
      const abs = path.resolve(path.dirname(f), t);
      todo.push(abs.endsWith('.json') || fs.existsSync(abs) ? abs : `${abs}.json`);
    }
    for (const r of Array.isArray(references) ? references : references === undefined ? [] : [null]) {
      const p = (r as { path?: unknown } | null)?.path;
      if (typeof p !== 'string') return null;
      const abs = path.resolve(path.dirname(f), p);
      todo.push(abs.endsWith('.json') ? abs : path.join(abs, 'tsconfig.json'));
    }
  }
  return h.digest('hex');
}

/** JSON with comments and trailing commas (tsconfig's dialect), or null. Comments and commas inside strings are kept. */
function parseJsonc(text: string): unknown {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && text[i + 1] === '*') {
      const j = text.indexOf('*/', i + 2);
      if (j < 0) return null;
      out += ' ';
      i = j + 1;
    } else if (c === ',' && /^\s*[}\]]/.test(text.slice(i + 1).replace(/^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/, ''))) {
      // a trailing comma (only whitespace and comments before the closing bracket): dropped
    } else out += c;
  }
  try {
    return JSON.parse(out);
  } catch {
    return null;
  }
}

/**
 * The module cache's folder: one per tree and lockfile state under the Vite cache folder. Working copies that share one node_modules
 * (or one HUB_CACHE_DIR) never share a cache, and a run never meets another lockfile's metadata there: Vitest deletes the
 * whole folder when the lockfile hash it stored differs (getLockfileHash: the nearest lockfile of several formats from the
 * root up, plus its patches folder's mtime), which would pull files from under the workers of a gate of the same tree
 * running at that moment. The folder name hashes a superset of what Vitest can select: every lockfile of those formats in
 * HUB and each folder above it, and both patches folders' mtimes there, so any change Vitest sees moves to a new folder.
 * Where Vitest's pick depends on the package manager running it (see below), the user agent joins the name too.
 */
function vitestCachePath(cacheDir: string): string {
  let tree = API_ROOT;
  // Vite reads a relative cacheDir against the root (HUB).
  const base = path.resolve(HUB, cacheDir);
  try {
    tree = fs.realpathSync(API_ROOT);
  } catch {
    // Keep the spelled path.
  }
  const lockNames = ['node_modules/.package-lock.json', 'node_modules/.yarn-state.yml', '.pnp.cjs', '.pnp.js',
    'node_modules/.yarn-integrity', 'node_modules/.pnpm/lock.yaml', '.rush/temp/shrinkwrap-deps.json', 'bun.lock', 'bun.lockb'];
  const lock = crypto.createHash('sha256');
  // How many lockfiles sit in the first folder (from HUB up) that has any: the only place Vitest's choice can differ.
  let nearest = -1;
  for (let dir = HUB; ; dir = path.dirname(dir)) {
    let here = 0;
    for (const n of lockNames) {
      try {
        lock.update(`${path.join(dir, n)}\n`).update(fs.readFileSync(path.join(dir, n)));
        here++;
      } catch {
        // Not there.
      }
    }
    if (nearest < 0 && here > 0) nearest = here;
    for (const n of ['patches', '.yarn/patches']) {
      try {
        const st = fs.statSync(path.join(dir, n));
        if (st.isDirectory()) lock.update(`${path.join(dir, n)} ${st.mtimeMs}\n`);
      } catch {
        // No patches folder.
      }
    }
    if (path.dirname(dir) === dir) break;
  }
  // Vitest hashes the first lockfile it finds from HUB up, trying the formats in an order set by the package manager
  // in npm_config_user_agent (`bun run` and plain node differ). With two or more in that first folder the same files
  // give two Vitest hashes, so each user agent gets its own folder there, and a mismatch never clears a folder another
  // gate is reading. With one (the Hub's own bun.lock) every user agent picks the same file, and `bun run hub:vitest`
  // and plain node share the folder.
  if (nearest > 1) lock.update(`ua ${process.env.npm_config_user_agent ?? ''}\n`);
  const id = (x: string) => crypto.createHash('sha256').update(x).digest('hex').slice(0, 16);
  const name = `${id(tree)}-${lock.digest('hex').slice(0, 16)}`;
  pruneCacheSiblings(path.join(base, 'vitest-fs'), name);
  return path.join(base, 'vitest-fs', name);
}

/**
 * Drops the module cache folders of this tree's earlier lockfile states: same tree prefix, another lockfile hash, and
 * no entry written for a day. No run of the current state reads them; the one run it can disturb is one that started
 * on the old lockfile and is still running when the lockfile changes (an install during a test run, which breaks that
 * run anyway). Folders of other trees (working copies sharing node_modules) are left alone. The current folder is
 * never pruned here, because a gate of the same tree may be reading it: it grows by one entry per edited module, and
 * `bun run hub:vitest --clearCache` (or deleting the folder while no run is active) empties it.
 */
function pruneCacheSiblings(root: string, current: string): void {
  const prefix = current.slice(0, current.indexOf('-') + 1);
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  let names: string[];
  try {
    names = fs.readdirSync(root);
  } catch {
    return;
  }
  for (const n of names) {
    if (n === current || !n.startsWith(prefix) || !/^[0-9a-f]{16}-[0-9a-f]{16}$/.test(n)) continue;
    try {
      const st = fs.statSync(path.join(root, n));
      if (st.isDirectory() && st.mtimeMs < dayAgo) fs.rmSync(path.join(root, n), { recursive: true, force: true });
    } catch {
      // Gone already, or not ours to remove.
    }
  }
}

/**
 * Workers per vitest run: half the cores, at least 2 and at most 12 (12 on a machine of 24 cores or more). Vitest's
 * default for `vitest run` is one per core but one, and on a machine running several test runs each one would start
 * that many at once. The Hub's test files spend most of their time waiting on timers, not on the CPU: on 24 cores
 * src/core takes about 40% of the wall time with 12 workers that it takes with 4, for the same CPU time (about 3 cores
 * busy at 12), so six runs at once still fit. The cap of 12 holds on any machine. HUB_VT_WORKERS, or --maxWorkers on
 * the command line, sets another count.
 */
function vitestWorkers(): number {
  const n = Number(process.env.HUB_VT_WORKERS);
  return Number.isInteger(n) && n > 0 ? n : Math.max(2, Math.min(12, Math.floor(os.availableParallelism() / 2)));
}

/** A module as the order of the styles names it: its path under hub/, without what follows a `?`. */
export const styleName = (id: string): string => path.relative(HUB, id.split('?')[0] ?? '').split(path.sep).join('/');

/** The id of the page-chunk map in index.html (app/pageChunks.ts PAGE_CHUNKS_ID reads it: change both together). */
const PAGE_CHUNKS_ID = 'hub-page-chunks';

// Render twice from one graph. The first output gives the tree-shaken imports and CSS order
// (a source walk through @kit includes every export). Only the second output goes to disk.
// HUB_STYLE_ORDER=<file> (build-single.ts): the first output alone; the order of the style files goes into that file and
// nothing is built. The one-file Hub puts its styles in the same order (vite.single.config.mts).
function pageGroups() {
  const groups = new Map<string, string>();
  let styles: string | undefined;
  const name = (id: string) => groups.get(id) ?? null;
  let enabled = false;
  const plugin: Plugin = {
    name: 'hub-page-groups',
    apply: 'build',
    // Install both outputs only after the standalone config has had a chance
    // to spread the plain output and turn off splitting.
    config(config) {
      const opts = config.build?.rolldownOptions;
      const output = opts?.output;
      if (!opts || !output || Array.isArray(output) || !output.codeSplitting || config.build?.cssCodeSplit === false) return;
      enabled = true;
      const splitting = output.codeSplitting === true ? {} : output.codeSplitting;
      opts.output = [
        // File names of its own: Vite remembers a chunk's files and styles by its provisional name (`view-!~{04z}~.js`) for both writings at once,
        // so a chunk of the second would show those of a chunk of the first that had the same one.
        { ...output, plugins: [discard], entryFileNames: 'assets/[name]-[hash].plan.js', chunkFileNames: 'assets/[name]-[hash].plan.js' },
        { ...output, codeSplitting: { ...splitting, groups: [...(splitting.groups ?? []), { debugName: 'pages', name, includeDependenciesRecursively: false }] } },
      ].slice(0, process.env.HUB_STYLE_ORDER ? 1 : 2);
    },
    augmentChunkHash(c) {
      // Vite writes CSS names into importers' preload tables after hashing.
      return c.dynamicImports.length ? styles ?? '' : '';
    },
    generateBundle(options, bundle) {
      if (!enabled || !options.codeSplitting) return;
      const { views, widgets, shell } = manifests();
      const chunks = Object.values(bundle).filter(c => c.type === 'chunk');
      if (styles === undefined) {
        const { pages, files } = pageFiles(chunks, views, widgets, 'assets/');
        // Home draws before its widgets are there, and the shell loads the pages' menu counts and top bar links on
        // every page. Plan both as if they were pages of their own: a file shared with them would keep Home waiting for
        // all widgets, or bring code of other pages to every page.
        const plan = new Map<string, string[]>();
        const view = pageFiles(chunks, views, [], 'assets/');
        for (const [page, list] of Object.entries(view.pages)) plan.set(page, list.map(i => view.files[i]!));
        for (const [name, entries] of [['widgets', widgets], ['shell', shell]] as const) {
          if (!entries.length) this.error('No ' + name + ' found in the page manifests');
          plan.set(name, [...new Set(entries.flatMap(entry => {
            const own = pageFiles(chunks, new Map([[entry, name]]), [], 'assets/');
            return own.pages[name]!.map(i => own.files[i]!);
          }))]);
        }
        const masks = new Map<string, Set<string>>();
        for (const [page, list] of plan) {
          for (const name of list) {
            const file = 'assets/' + name;
            if (file.endsWith('.css')) continue;
            if (!masks.has(file)) masks.set(file, new Set());
            masks.get(file)!.add(page);
          }
        }
        // Leave dynamic entries and interaction-only chunks with Rolldown.
        const shared = chunks.filter(c => !c.facadeModuleId && masks.has(c.fileName) && !c.fileName.startsWith('assets/engine-'));
        // Treat each group as a unit, including when another group's imports
        // pull it into a new page. Never split a group to pay for a merge.
        const parts = new Map<string, typeof chunks>();
        for (const c of shared) {
          const k = [...masks.get(c.fileName)!].join(',');
          if (!parts.has(k)) parts.set(k, []);
          parts.get(k)!.push(c);
        }
        // The pages a sign-in lands on, and what the shell draws on every page.
        const LANDING = ['home', 'plans', 'shell'];
        const sets = [...parts.values()].map(chunks => ({
          // Would make a landing page wait for the translations of every page (hubLanguages).
          slow: chunks.some(c => c.moduleIds.some(id => id.endsWith('strings.en.json') && !id.startsWith('\0') && !inStart(path.relative(path.join(HUB, 'src'), id).split(path.sep).join('/')))),
          pages: masks.get(chunks[0]!.fileName)!,
          chunks,
          size: chunks.reduce((n, c) => n + gzipSync(c.code).length, 0),
          heavy: chunks.some(c => c.moduleIds.some(id => /Chart|Terminal|CodeEditor|Player|katex|mathjax|xterm|monaco/.test(id))),
        }));
        type Part = typeof sets[number];
        // Gzip estimate, crediting the per-file overhead removed by joining.
        const budget = new Map([...plan].map(([page, list]) => {
          const js = list.filter(name => name.endsWith('.js')).length;
          return [page, page === 'shell' || js === list.length ? 0 : 26000 + 530 * js];
        }));
        while (true) {
          const owner = new Map(sets.flatMap(part => part.chunks.map(c => [c.fileName, part] as const)));
          let best = 0;
          let merge: (() => void) | undefined;
          for (const [i, a] of sets.entries()) for (const b of sets.slice(i + 1)) {
            const common = [...a.pages].filter(p => b.pages.has(p));
            if (!common.length) continue;
            const extra = new Map<Part, Set<string>>();
            const spend = new Map<string, number>();
            function add(part: Part | undefined, page: string): boolean {
              if (!part || part.pages.has(page) || extra.get(part)?.has(page)) return true;
              const total = (spend.get(page) ?? 0) + part.size;
              if (part.heavy || (part.slow && LANDING.includes(page)) || total > budget.get(page)!) return false;
              spend.set(page, total);
              if (!extra.has(part)) extra.set(part, new Set());
              extra.get(part)!.add(page);
              return part.chunks.every(c => c.imports.every(f => add(owner.get(f), page)));
            }
            if (![...a.pages].every(p => add(b, p)) || ![...b.pages].every(p => add(a, p))) continue;
            // Prefer merges that help many pages, giving Home extra weight.
            const score = (common.length ** 2 + (common.includes('home') ? 100 : 0)) / (500 + [...spend.values()].reduce((x, y) => x + y, 0));
            if (score <= best) continue;
            best = score;
            merge = () => {
              for (const [part, added] of extra) for (const p of added) part.pages.add(p);
              for (const [p, n] of spend) budget.set(p, budget.get(p)! - n);
              a.chunks.push(...b.chunks);
              a.size += b.size;
              a.heavy ||= b.heavy;
              a.slow ||= b.slow;
              sets.splice(sets.indexOf(b), 1);
            };
          }
          if (!merge) break;
          merge();
        }
        for (const [i, part] of sets.entries()) for (const c of part.chunks) {
          for (const id of c.moduleIds) groups.set(id, 'shared' + i);
        }
        const sheets = pageStyles(bundle, pages, files);
        styles = [...sheets.values()].join('\n');
        const order = process.env.HUB_STYLE_ORDER;
        if (order) fs.writeFileSync(order, JSON.stringify(servedStyleOrder(bundle, sheets.keys(), styleName)));
      } else {
        const sheet = this.getFileName(this.emitFile({ type: 'asset', name: 'pages.css', source: styles }));
        if (path.posix.dirname(sheet) !== 'assets') this.error('Unexpected joined CSS directory');
        for (const c of chunks) {
          const css = c.viteMetadata!.importedCss;
          for (const file of [...css]) if (!file.startsWith('assets/boot-')) {
            if (c.isEntry || c.name === 'boot' || c.name === 'engine') this.error('Page CSS at startup: ' + file);
            css.delete(file);
            delete bundle[file];
            css.add(sheet);
          }
        }
      }
    },
  };
  const discard: Plugin = {
    name: 'hub-discard-plan',
    generateBundle: { order: 'post', handler(options, bundle) {
      if (!enabled || !options.codeSplitting) return;
      for (const key of Object.keys(bundle)) delete bundle[key];
    }},
  };
  return plugin;
}

/**
 * A stylesheet that failed to load is asked for again by the next page. Vite's loader remembers it as done, so after one
 * failure (a deploy removed it, or the line dropped) every later page would draw without its styles, all in one file here.
 * With this, that page fails like the first one and the person gets the notice (shell/staleChunk.ts), or it loads.
 */
function forgetFailedStyles(): Plugin {
  const steps: Array<readonly [RegExp, string]> = [
    [/(\(err\) => \{\s*)seen\[href\] = void 0;(\s*throw err;)/, '$1delete seen[href];$2'],
    [/(addEventListener\("error", \(\) => )(rej\([^;]*?\))\);/, '$1(link.remove(), $2));'],
  ];
  let split = true;
  return {
    name: 'hub-forget-failed-styles',
    apply: 'build',
    configResolved(config) {
      split = config.build.cssCodeSplit; // the one-file Hub loads no stylesheet
    },
    transform: {
      filter: { id: /vite\/preload-helper/ },
      handler(code) {
        if (!split) return null;
        for (const [from, to] of steps) {
          if (!from.test(code)) this.error("hub-forget-failed-styles: Vite's preload helper has changed; look at it again");
          code = code.replace(from, to);
        }
        return { code, map: null };
      },
    },
  };
}

function manifests() {
  const pagesDir = path.join(HUB, 'src', 'pages');
  const views = new Map<string, string>();
  const widgets: string[] = [];
  const shell: string[] = [];
  for (const id of fs.readdirSync(pagesDir).sort()) {
    const manifest = path.join(pagesDir, id, 'page.ts');
    if (!fs.existsSync(manifest)) continue;
    const source = fs.readFileSync(manifest, 'utf8');
    const resolve = (load: string) => {
      const stem = path.join(pagesDir, id, load);
      return [stem + '.tsx', stem + '.ts', path.join(stem, 'index.tsx'), path.join(stem, 'index.ts')].find((f) => fs.existsSync(f)) ?? stem;
    };
    const load = /^ {2}load: \(\) => import\((['"])(\.\/[\w./-]+)\1\),?$/m.exec(source)?.[2];
    if (load) views.set(resolve(load), id);
    const list = /\bwidgets:\s*\[([\s\S]*?)\]/.exec(source)?.[1] ?? '';
    for (const match of list.matchAll(/\bload:\s*\(\)\s*=>\s*import\((['"])(\.\/[\w./-]+)\1\)/g)) widgets.push(resolve(match[2]!));
    for (const match of source.matchAll(/^ {2}(?:navCount|topBar): \{.*?\bload: \(\) => import\((['"])(\.\/[\w./-]+)\1\)/gm)) shell.push(resolve(match[2]!));
  }
  return { views, widgets, shell };
}

/**
 * The first page's chunks load while the Hub boots. A built index.html carries one JSON data block (never run, so the
 * page's CSP does not concern it): for each page, the files its view needs beyond the boot chunk (the view's chunk,
 * the shared chunks it imports, and their CSS), as `{ base, files, pages: { <id>: [index into files] } }` (`base` the
 * assets folder's address, `files` names in it). main.tsx reads it
 * before it awaits @core's boot (identity, saved preferences) and adds a `modulepreload` (JS) or `preload` (CSS) link
 * for the page the address names (app/pageChunks.ts), so those files arrive during that wait instead of after it.
 * A preload only fetches: nothing runs until the router renders the page, as before. A page's view is the manifest's
 * own top-level `load: () => import('./…')` line in its page.ts. Production and fixtures builds; nothing in dev, in
 * vitest, or in the one-file Hub (one chunk: no page has a chunk of its own, so no block is written).
 */
function pageChunkMap(): Plugin {
  let base = '/';
  let assets = 'assets/';
  return {
    name: 'hub-page-chunk-map',
    apply: 'build',
    configResolved(config) {
      base = config.base;
      assets = `${config.build.assetsDir}/`;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return undefined;
        const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
        if (chunks.length <= 1) return undefined;
        // Without the cards the pages offer for the overview: it shows none of them in the Hub's own arrangement, and
        // where it does (an account somebody shared with the person) they load as they are drawn. They were half of what it fetched.
        const { files, pages } = pageFiles(chunks, manifests().views, [], assets);
        if (Object.keys(pages).length === 0) return undefined;
        // `<` never appears in a file name; escaped anyway so the block can not end early.
        const json = JSON.stringify({ base: base + assets, files, pages }).replace(/</g, '\\u003c');
        return [{ tag: 'script', attrs: { type: 'application/json', id: PAGE_CHUNKS_ID }, children: json, injectTo: 'head' }];
      },
    },
  };
}

/**
 * Ask's engines (src/ask/engineBoot.ts) are their own chunk, which the Hub waits for before its first render
 * (app/main.tsx, beside @core's boot). Their files are listed in the built index.html as `modulepreload` links, so they
 * download beside the boot chunk instead of after it has run: one request time saved, the same files. Vite's own loader
 * finds the links when the import runs and fetches nothing twice (`crossorigin` as it writes them). Builds with one chunk
 * (the one-file Hub) have no such chunk and get no link.
 *
 * The small file of app/lang-later.ts is listed beside them: in Safari the start waits for it (app/textsFirst.ts), and nearly
 * every page needs it. A link only fetches it; it runs when it is imported, as before.
 */
const START_WAITS = /[\\/]src[\\/](?:ask[\\/]engineBoot|app[\\/]lang-later)\.ts$/;
function askEnginePreload(): Plugin {
  let base = '/';
  let assets = 'assets/';
  return {
    name: 'hub-ask-engine-preload',
    apply: 'build',
    configResolved(config) {
      base = config.base;
      assets = `${config.build.assetsDir}/`;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return undefined;
        const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
        const byName = new Map(chunks.map((c) => [c.fileName, c]));
        const walk = (name: string, into: Set<string>, skip: Set<string>) => {
          if (into.has(name) || skip.has(name)) return;
          into.add(name);
          for (const i of byName.get(name)?.imports ?? []) walk(i, into, skip);
        };
        const initial = new Set<string>();
        for (const c of chunks) if (c.isEntry) walk(c.fileName, initial, new Set());
        const need = new Set<string>();
        for (const c of chunks) if (!c.isEntry && START_WAITS.test((c.facadeModuleId ?? '').split('?')[0]!)) walk(c.fileName, need, initial);
        return [...need]
          .filter((f) => f.startsWith(assets) && f.endsWith('.js'))
          .map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: base + f }, injectTo: 'head' as const }));
      },
    },
  };
}

/**
 * The modules Ask's engine chunk loads statically (src/ask/engineBoot.ts and the Hub modules it imports, not through the
 * kit's or core's barrel), read from the module graph when the build has it all. They go in one `engine` chunk instead of
 * about 16 small shared ones: all of them load before the first render (app/main.tsx) whatever page is shown, so a page or
 * the dock that shares one fetches nothing it would not have fetched anyway. What boot holds stays in boot (its group
 * comes first).
 */
function askEngineModules(): { plugin: Plugin; has: (id: string) => boolean } {
  const ids = new Set<string>();
  return {
    has: (id) => ids.has(id),
    plugin: {
      name: 'hub-ask-engine-modules',
      apply: 'build',
      buildEnd() {
        ids.clear();
        const start = [...this.getModuleIds()].find((id) => /[\\/]src[\\/]ask[\\/]engineBoot\.ts$/.test(id));
        if (!start) return;
        const stack = [start];
        while (stack.length) {
          const id = stack.pop()!;
          // Only the Hub's own modules, and never through a barrel (kit/index.ts, core's index files, ask/io.ts): an import
          // of one name from a barrel keeps only that name's module, so walking every module a barrel lists would put
          // most of the kit in this chunk. What the walk leaves out is placed as it would be without this group.
          if (ids.has(id) || !/[\\/]hub[\\/]src[\\/]/.test(id) || /[\\/]src[\\/](?:kit|core)[\\/]index(?:\.\w+)?\.ts$|[\\/]src[\\/]ask[\\/]io\.ts$/.test(id.split('?')[0]!)) continue;
          ids.add(id);
          for (const next of this.getModuleInfo(id)?.importedIds ?? []) stack.push(next);
        }
      },
    },
  };
}

const PAGE_BOOT = '\0hub-page-boot:';

/**
 * Boot loads every page.ts, and the shell reads only the strings its manifest names (title, nav, navCount, commands,
 * widgets, guide, tile views). So page.ts's `import strings from './strings.en.json'` gets only the keys that page.ts
 * writes as quoted literals, with their plural forms (scripts/page-boot-strings.ts). A view imports the whole table
 * itself, so it arrives with the view's chunk. Every importer other than a page's own page.ts reads the real file. Same
 * in dev, build and vitest: no `apply`, no mode branch. A key the manifest names that this misses makes definePage throw
 * at load.
 */
function pageBootStrings(): Plugin {
  return {
    name: 'hub-page-boot-strings',
    enforce: 'pre',
    resolveId(source, importer) {
      const from = importer?.split('?')[0];
      if (source !== './strings.en.json' || !from || !/\/src\/pages\/[^/]+\/page\.ts$/.test(from)) return null;
      return PAGE_BOOT + path.join(path.dirname(from), 'strings.en.json');
    },
    load(id) {
      if (!id.startsWith(PAGE_BOOT)) return null;
      const table = id.slice(PAGE_BOOT.length);
      const page = path.join(path.dirname(table), 'page.ts');
      this.addWatchFile(table);
      this.addWatchFile(page);
      const kept = bootStrings(fs.readFileSync(page, 'utf8'), JSON.parse(fs.readFileSync(table, 'utf8')) as Record<string, string>);
      // JSON text: Vite's JSON plugin turns it into a module, as for the real file.
      return JSON.stringify(kept);
    },
  };
}

const LANGUAGES = 'virtual:hub-languages';
const LANGUAGE = 'virtual:hub-language/';
const STRINGS_DEFAULT = 'export default';

/**
 * The Hub's languages (src/kit/lang.ts, src/app/lang-boot.ts).
 * - `virtual:hub-languages` is one lazy loader per translation on disk, and `virtual:hub-language/<tag>` is that
 *   translation: every strings.<tag>.json under src as one module, so a language is one chunk that only its readers
 *   fetch. English stays in the modules that import it. `translations: false` builds English only: no strings module
 *   is changed and app/lang-boot.ts is not part of the build.
 * - Every strings.en.json module's default export goes through `localized(<path under src>, table)`, imported from
 *   app/lang-boot.ts. That module settles the language (and awaits its chunk) at top level, so no strings table is
 *   read before the language is known. A page.ts's boot table (pageBootStrings) is wrapped the same way.
 * A language chunk must import nothing: lang-boot awaits it while the chunk that holds lang-boot is still loading, so
 * a chunk that imported that one back would wait on it for ever. The build fails if one does.
 * Same in dev, build and vitest, but for one thing: a build writes each translation in two chunks (scripts/lang-tables.ts
 * languageParts). The Hub waits for the first before it draws; a page's own strings modules import `localized` from
 * app/lang-later.ts, which waits for the second (`virtual:hub-languages/pages`). `virtual:hub-languages/wait` loads that
 * module, for Safari (app/textsFirst.ts); it is null where a translation is one part.
 * - `translations: 'page'` (the one-file Hub): the translations are data blocks in the page, not chunks
 *   (scripts/build-single-assemble.ts languageBlocks), and its entry settles the language before it loads anything that
 *   reads a table (src/standalone/language.ts). So `localized` comes straight from kit/lang.ts and no module waits: in
 *   one chunk, a module every strings file waits on stops the bundle's lazy module inits for ever.
 */
export function hubLanguages(opts: { translations: boolean | 'page'; designer?: boolean } = { translations: true }): Plugin {
  // The designer's tables are translated only in a build with its flag on (scripts/lang-tables.ts translated).
  const parts = { designer: opts.designer === true };
  const src = path.join(HUB, 'src');
  const boot = opts.translations === 'page' ? path.join(src, 'kit', 'lang.ts') : path.join(src, 'app', 'lang-boot.ts');
  const later = path.join(src, 'app', 'lang-later.ts');
  let split = false;
  return {
    name: 'hub-languages',
    configResolved(config) {
      split = config.command === 'build' && opts.translations === true;
    },
    resolveId(source) {
      return source === LANGUAGES || source === LANGUAGES + '/pages' || source === LANGUAGES + '/wait' || source.startsWith(LANGUAGE) ? '\0' + source : null;
    },
    load(id) {
      // Only a build in two parts has the module that waits: anywhere else (the one-file Hub above all, whose language is set by its own
      // entry) loading it would settle the language a second time, in English.
      if (id === '\0' + LANGUAGES + '/wait') return `export default ${split ? `() => import(${JSON.stringify(later)})` : 'null'};\n`;
      if (id === '\0' + LANGUAGES || id === '\0' + LANGUAGES + '/pages') {
        const second = id.endsWith('/pages');
        const tags = opts.translations === true && (split || !second) ? languageTags(src) : [];
        return `export default {${tags.map((t) => `${JSON.stringify(t)}: () => import(${JSON.stringify(LANGUAGE + t + (second ? '/pages' : ''))})`).join(', ')}};\n`;
      }
      if (id.startsWith('\0' + LANGUAGE)) {
        const [tag = '', second] = id.slice(1 + LANGUAGE.length).split('/');
        if (!languageTags(src).includes(tag)) this.error(`hub-languages: no translation "${tag}"`);
        const tables = split ? languageParts(src, tag, bootStrings, parts)[second ? 'pages' : 'start'] : languageTables(src, tag, parts);
        return `export default JSON.parse(${JSON.stringify(JSON.stringify(tables))});\n`;
      }
      return null;
    },
    transform(code, id) {
      // English only: the tables stay as they are, and nothing waits on a language.
      if (!opts.translations || id.includes('?')) return null;
      // Jump to reads the pages' texts through the language once, when it opens (shell/search/deep.ts).
      if (split && id === '\0' + SEARCH_INDEX) return { code: `import ${JSON.stringify(later)};\n${code}`, map: null };
      const file = id.startsWith(PAGE_BOOT) ? id.slice(PAGE_BOOT.length) : id;
      if (!file.endsWith('strings.en.json') || !file.startsWith(src + path.sep)) return null;
      const rel = path.relative(src, file).split(path.sep).join('/');
      if (!translatedIn(rel, parts)) return null;
      const at = code.indexOf(STRINGS_DEFAULT);
      if (at < 0 || code.indexOf(STRINGS_DEFAULT, at + 1) >= 0) this.error(`hub-languages: ${rel} is not a JSON module with one default export`);
      return {
        code:
          `import { localized as __hubLocalized } from ${JSON.stringify(split && !id.startsWith(PAGE_BOOT) && !inStart(rel) ? later : boot)};\n` +
          code.slice(0, at) + 'const __hubEnglish =' + code.slice(at + STRINGS_DEFAULT.length) +
          `\nexport default /*#__PURE__*/ __hubLocalized(${JSON.stringify(rel)}, __hubEnglish);\n`,
        map: null,
      };
    },
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk' || !chunk.moduleIds.some((m) => m.startsWith('\0' + LANGUAGE))) continue;
        if (chunk.imports.length > 0 || chunk.moduleIds.some((m) => !m.startsWith('\0' + LANGUAGE)))
          this.error(`hub-languages: the language chunk ${chunk.fileName} is not self-contained (imports ${chunk.imports.join(', ') || 'nothing'}; holds ${chunk.moduleIds.length} modules)`);
      }
      if (!split) return;
      // What the first drawing waits for must not wait for every page's texts: the start, the two pages a sign-in lands on, and the menu's parts.
      const { views, shell } = manifests();
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
      const from = [...views].filter(([, page]) => page === 'home' || page === 'plans').map(([file]) => file).concat(shell);
      const todo = chunks.filter((c) => c.isEntry || c.name === 'boot' || c.name === 'engine' || c.moduleIds.some((m) => from.includes(m.split('?')[0]!)));
      const slow = new Set<string>();
      for (const c of todo) {
        for (const m of c.moduleIds) {
          // The module that waits, whoever imports it: a page's table, the search's index (transform above) or anything new.
          if (m === later) slow.add('app/lang-later.ts');
          const rel = path.relative(src, m.startsWith(PAGE_BOOT) ? '' : m).split(path.sep).join('/');
          if (rel.endsWith('strings.en.json') && translatedIn(rel, parts) && !inStart(rel)) slow.add(rel);
        }
        for (const next of c.imports) {
          const dep = chunks.find((x) => x.fileName === next);
          if (dep && !todo.includes(dep)) todo.push(dep);
        }
      }
      if (slow.size > 0) this.error(`hub-languages: in a translated Hub the first page waits for every page's texts, because of ${[...slow].join(', ')}. Add them to START_PAGES in scripts/lang-tables.ts, or load that code later`);
    },
  };
}

/**
 * Jump to's deep index (settings sections and rows, page tabs, FAQ questions), read from the pages' sources by
 * scripts/search-index-gen.ts each time the module loads: built with the bundle, again in dev when a page file changes,
 * and in every test run. Never committed, so it cannot go stale. Only the palette imports it, lazily: not in boot.
 * `flags` are the build's own section flags (its `define`): a section under a flag that is off is left out.
 */
function searchIndexPlugin(flags: SectionFlags): Plugin {
  return {
    name: 'hub-search-index',
    resolveId(source) {
      return source === SEARCH_INDEX ? '\0' + SEARCH_INDEX : null;
    },
    load(id) {
      if (id !== '\0' + SEARCH_INDEX) return null;
      // Every file the reader opened, the strings tables included, is a dependency: an edit to one serves a new index.
      // Only files that exist (a probe for a missing faq.ts is no dependency; Vite would try to load it). A new page file
      // reaches the index through an edit to a file that imports it, or at the next load.
      const read = new Set<string>();
      const index = pagesIndex(flags, read);
      for (const f of read) this.addWatchFile(path.join(SRC_DIR, f));
      return searchIndexModule(index);
    },
  };
}

/**
 * The dev server answers /auth/<font, stylesheet, icon or the install manifest> from public/auth (read-only), so
 * what the built page takes from the real server also loads in hub:dev and the page specs.
 */
function devAuthAssets(): Plugin {
  const allowed = /^\/auth\/(hub-fonts\.css|fonts\/[\w.-]+\.woff2|favicon[\w.-]*\.(svg|ico|png)|apple-touch-icon\.png|pwa\/[\w.-]+\.(webmanifest|png))$/;
  const types: Record<string, string> = { '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  return {
    name: 'hub-dev-auth-assets',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0] ?? '';
        if (!allowed.test(url)) return next();
        const file = path.join(PUBLIC_AUTH, url.slice('/auth/'.length));
        if (!file.startsWith(PUBLIC_AUTH) || !fs.existsSync(file)) return next();
        res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
        fs.createReadStream(file).pipe(res);
      });
    },
  };
}

/**
 * Fixture mode only (hub:dev, shots, page specs): the dev server answers the Email page's formatted-view address
 * (/api/v1/mail/public/view?t=fx…, what the fixture world mints) with one sample email, so the sandboxed frame shows
 * a formatted email instead of the dev server's own index page (blank under the frame's sandbox). A real build never
 * serves it: the API renders that page.
 */
function devMailView(fixtures: boolean): Plugin {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Your invoice for October</title></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#1f1f1f;font:15px/1.5 Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" style="max-width:560px;border-collapse:collapse">
<tr><td style="padding:0 0 16px;font-size:20px;font-weight:bold;color:#0b3d91">Acme client</td></tr>
<tr><td style="padding:0 0 12px">Hello Ada,</td></tr>
<tr><td style="padding:0 0 12px">Here is your invoice for October. The total is <b>$42.00</b>, due on November 15.</td></tr>
<tr><td style="padding:8px 0 16px"><a href="https://acme.example.test/orders/1042" style="display:inline-block;padding:10px 16px;background:#0b3d91;color:#ffffff;text-decoration:none">View invoice</a></td></tr>
<tr><td style="padding:0;color:#6b6b6b;font-size:13px">Thanks,<br>Acme client</td></tr>
</table></body></html>`;
  // The `conversations` state's formatted emails (the link names the email last: fx<n><message id>): a one-word email
  // (m0901) and a long newsletter (m0920).
  const short = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quick test</title></head>
<body style="margin:0;padding:16px;background:#ffffff;color:#1f1f1f;font:15px/1.5 Arial,Helvetica,sans-serif"><div>test</div></body></html>`;
  const steps = Array.from({ length: 14 }, (_, i) => `<tr><td style="padding:0 0 18px"><b style="display:block;font-size:17px;color:#0b3d91">Step ${i + 1}</b>Everything you need to get started with Hoody Email: your address, your first rules, and how to send from your own domain.</td></tr>`).join('\n');
  const long = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Welcome to Hoody Email</title></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#1f1f1f;font:15px/1.5 Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" style="max-width:600px;border-collapse:collapse">
<tr><td style="padding:0 0 20px;font-size:26px;font-weight:bold;color:#0b3d91">Welcome to Hoody Email</td></tr>
${steps}
<tr><td style="padding:0;color:#6b6b6b;font-size:13px">The Hoody team</td></tr>
</table></body></html>`;
  return {
    name: 'hub-dev-mail-view',
    apply: 'serve',
    configureServer(server) {
      if (!fixtures) return;
      server.middlewares.use((req, res, next) => {
        if (!/^\/api\/v1\/mail\/public\/view\?t=fx[\w.-]+$/.test(req.url ?? '')) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(/m0901$/.test(req.url ?? '') ? short : /m0920$/.test(req.url ?? '') ? long : page);
      });
    },
  };
}

function nmOutside(): boolean {
  try {
    const nm = fs.realpathSync(path.join(API_ROOT, 'node_modules'));
    const r = fs.realpathSync(API_ROOT);
    return nm !== r && !nm.startsWith(r + path.sep);
  } catch { return false; }
}

export default defineConfig(({ command, mode }) => {
  const fixtures = hubFixturesFor(command, mode);
  const designer = hubDesignerFor(command, mode);
  const askEngine = askEngineModules();
  const output = {
    comments: false,
    // Everything the entry imports statically goes in one `boot` chunk: 3 JS + 1 CSS requests at first load instead
    // of about 15 + 8, which paints #hub-main 0.4-0.6 s sooner on a slow link. The entry
    // itself (index.html and main.tsx) stays its own chunk: main.tsx awaits bootCore() at top level (in the fixtures
    // build that imports each page's fixtures chunk), and those lazy chunks import boot, so with the entry inside boot each
    // would wait on the other and the Hub would never draw.
    codeSplitting: {
      groups: [
        { name: 'boot', tags: ['$initial' as const], test: (id: string) => !/index\.html|[\\/]src[\\/]app[\\/]main\.tsx$/.test(id.replace(/\?.*$/, '')), priority: 100 },
        // Ask's engines, loaded beside boot and awaited before the first render (askEngineModules).
        { name: 'engine', test: askEngine.has, priority: 90 },
        // The wait for the pages' translations (hubLanguages): alone, or what stands beside it waits too.
        { name: 'lang-later', test: (id: string) => /[\\/]src[\\/]app[\\/]lang-later\.ts$/.test(id), priority: 80 },
      ],
    },
  };
  // node_modules linked from outside the repo (a working copy): the cache stays in the copy (hub/.term-cache).
  const cacheDir = process.env.HUB_CACHE_DIR ?? (nmOutside() ? path.join(HUB, '.term-cache', 'vite-hub') : path.join(API_ROOT, 'node_modules', '.vite-hub'));
  const define = {
    __HUB_FIXTURES__: JSON.stringify(fixtures),
    // The AI theme designer's entry: false in every mode (vite.modes.ts); designer/bundle.test.ts builds and checks the
    // output. Jump to's index takes the same value (searchIndexPlugin), so a section the flag hides is no result.
    __HUB_DESIGNER__: JSON.stringify(designer),
    // The account's ready-made theme (Theme rows, the account's theme read and drawn): on (vite.modes.ts); off only for
    // a HUB_READY_THEMES=0 build, which draws the shell and account menu as a Hub without ready-made themes.
    __HUB_READY_THEMES__: JSON.stringify(hubReadyThemesFor(command, mode)),
    // The switch board_pair (kit/boardPair.ts): off (vite.modes.ts); on only for a HUB_BOARD_PAIR=1 build or dev server.
    __HUB_BOARD_PAIR__: JSON.stringify(hubBoardPairFor(command, mode)),
    __HUB_PAGE__: JSON.stringify(process.env.HUB_PAGE ?? ''),
  };
  // The module cache is opt-in: on only with HUB_FS_CACHE=1 and when its
  // tsconfig inputs can be established (tsconfigDigest not null); off, neither the tsconfig walk nor the lockfile hashing runs.
  const fsCacheWanted = process.env.HUB_FS_CACHE === '1';
  const tsconfig = fsCacheWanted ? tsconfigDigest() : null;
  const fsCache = fsCacheWanted && tsconfig !== null;
  return {
    root: HUB,
    base: command === 'build' ? '/auth/hub/' : '/',
    cacheDir,
    publicDir: false,
    plugins: [react(), liveBlock(fixtures), devAuthAssets(), devMailView(fixtures), devOnly(), kitPure(), pageBootStrings(), hubLanguages({ translations: true, designer }), searchIndexPlugin({ __HUB_DESIGNER__: designer }), vitestCacheKeys(define, tsconfig), pageGroups(), forgetFailedStyles(), flagCredit(), drawingPlaces(), sampleData(), pageChunkMap(), askEnginePreload(), askEngine.plugin],
    define,
    resolve: {
      alias: [
        { find: '@kit', replacement: path.join(HUB, 'src/kit') },
        // '@core' itself: the fixture barrel only where fixtures run, the live barrel in a production build (coreBarrelFor);
        // '@core/<file>' is that file. The terminal ship build resolves '@core' to the live barrel too (scripts/term/resolve.ts).
        { find: /^@core$/, replacement: coreBarrelFor(HUB, fixtures) },
        { find: '@core', replacement: path.join(HUB, 'src/core') },
        { find: '@app', replacement: path.join(HUB, 'src/app') },
        { find: '@shell', replacement: path.join(HUB, 'src/shell') },
        // The one read-only way a page reaches Ask's agent IO (src/ask/io.ts: data.ts + logic.ts).
        { find: '@ask/io', replacement: path.join(HUB, 'src/ask/io.ts') },
      ],
    },
    css: {
      modules: {
        // Dev names keep the readable <file>-module__<class> prefix (specs select with [class*=...]) and add a hash of
        // the file's path and the class: many pages share parts.module.css and a class name, and one dev server loads
        // them all, so without it one page's rule applied to another's element. Production names are unchanged.
        generateScopedName: command === 'build' ? 'h[hash:base64:6]' : '[name]__[local]_[hash:base64:5]',
      },
    },
    server: {
      host: '127.0.0.1',
      strictPort: true,
      fs: { allow: [HUB, ...(mode === 'test' ? testFsAllow() : [])] },
    },
    build: {
      outDir: HUB_OUT_DIR,
      emptyOutDir: true,
      assetsDir: 'assets',
      // The programs' logos, the realistic signs and the painted Bots stay files: a page fetches only the ones it shows, and none lies in
      // Home's program. One rule for all of them; the one-file Hub sets its own.
      assetsInlineLimit: (file: string) => (/[\\/](?:pages[\\/]apps[\\/]logos|kit[\\/]pro[\\/]family|kit[\\/]botart)[\\/]/.test(file) ? false : undefined),
      sourcemap: false,
      target: 'es2022',
      reportCompressedSize: false,
      chunkSizeWarningLimit: 4096,
      rolldownOptions: {
        preserveEntrySignatures: false,
        output,
      },
    },
    test: {
      root: HUB,
      environment: 'happy-dom',
      globals: true,
      setupFiles: [path.join(HUB, 'src/app/test-setup.ts')],
      css: { modules: { classNameStrategy: 'non-scoped' } },
      testTimeout: 15000,
      // The persistent module cache: a module whose key matches a stored transform (vitestCacheKeys says what joins the
      // key and which modules are never stored, vitestCachePath where it lives) is not transformed again. Only
      // HUB_FS_CACHE=1 turns it on, and a tsconfig set tsconfigDigest can not establish keeps it off.
      fsModuleCache: fsCache,
      ...(fsCache ? { fsModuleCachePath: vitestCachePath(cacheDir) } : {}),
      maxWorkers: vitestWorkers(),
      // Terminal tests (`*.term.test.*`) run under bun test (scripts/term/check.ts), never in vitest. Every project
      // extends this, so none of the three can pick one up.
      exclude: [...configDefaults.exclude, '**/*.term.test.*'],
      // Three projects (vitest.lists.mts says which file goes where and how a file moves; `extends: true` concatenates
      // include/exclude arrays, so the web include lives in its project, never here): pure-logic
      // files skip happy-dom's window (about 0.2-1 s per file under load), and the proven ones also share one worker's
      // module graph instead of a fresh worker per file. Everything else stays in happy-dom, one worker per file, as before.
      projects: [
        { extends: true, test: { name: 'web', include: ['src/**/*.test.{ts,tsx}'], exclude: [...configDefaults.exclude, ...NODE_SHARED, ...NODE_ISOLATED] } },
        { extends: true, test: { name: 'node', environment: 'node', include: [...NODE_ISOLATED] } },
        { extends: true, test: { name: 'node-shared', environment: 'node', isolate: false, include: [...NODE_SHARED] } },
      ],
    },
  };
});
