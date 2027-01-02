// No sample data in a finished build (vite.config.mts sampleData). A word list (e2e-live/fixture-markers.ts) finds only the words
// it knows, and the list of files a build drops (vite.config.mts DEV_ONLY) only helps for files somebody put on it. This reads what
// the build really kept, file by file, and refuses a file that
//   - is a sample file by its name or place (fixtures, core/world*, pages/demo, kit/gallery, the DevToolbar), or
//   - is a test or a test's helper by its name, or
//   - is used by nobody but sample files and tests: no file of the live Hub names one of its exports (a comment is no use), or
//   - is kept although no built code uses anything it exports (what used it was a branch for samples, which the build folded away), or
//   - exports nothing at all, so nobody can say who uses it.
// A file that belongs in the build all the same stands in STAYS with its reason. A new file is refused until somebody looked at it.
// Test: src/app/buildSamples.test.ts.

/** One source file of the build: its path under hub/, the length of the code the build kept, what it exports, and which of that built code uses. */
export interface KeptFile {
  readonly file: string;
  readonly length: number;
  readonly exports: readonly string[];
  readonly used: readonly string[];
}

/** Whether the code kept of a file is nothing but comments and the lines that fetch a library written the old way (React):
 *  `var import_react = __toESM(require_react());`. The bundler leaves them when all the file's own code is dropped. */
export const onlyFetches = (code: string | null): boolean =>
  (code ?? '').replace(/^[ \t]*\/\/.*$/gm, '').replace(/^[ \t]*var import_[\w$]+ = (?:\/\* @__PURE__ \*\/ )?(?:__toESM\(require_[\w$]+\(\)(?:, 1)?\)|require_[\w$]+\(\));[ \t]*$/gm, '').trim() === '';

const SAMPLE = /(?:^|\/)(?:fixtures?|[\w-]+[.-]fixtures?|fixtures?[.-][\w.-]+|fixture[A-Z]\w*|DevToolbar\w*)(?:\.tsx?|\.strings\.\w+\.json)$|\/fixtures?\/|^src\/core\/world(?:\.[\w-]+)?\.tsx?$|^src\/pages\/demo\/|^src\/kit\/gallery\//;
const TEST = /\.(?:test|spec|scenario|testkit|cases|fake|vectors)\.tsx?$|(?:^|\/)(?:testing|test-\w+|shots(?:\.types)?|e2e)\.tsx?$|\/(?:testing|e2e)\//;

export const isSampleFile = (file: string): boolean => SAMPLE.test(file);

export const STAYS: Readonly<Record<string, string>> = {
  'src/core/fixture-seam.ts': 'the door live code asks for sample data; it answers nothing in a production build',
  'src/pages/notes/fixtureApiSeam.ts': 'the same door for Notes',
  'src/app/fixtures.ts': 'only its empty shell is left, every loader stands behind __HUB_FIXTURES__',
  'src/pages/demo/strings.en.json': 'the words of a page only the preview shows; no data',
  'src/core/registry.ts': 'the list of what the Hub keeps in the browser; the build writes its use in place',
  'src/core/shell.ts': 'one line that runs at load',
  'src/shell/myThemes.ts': 'one line that runs at load',
  'src/shell/myDashboards.ts': 'one line that runs at load',
  'src/ask/engineBoot.ts': 'hands the agent engine its three lists of chats at load; it exports nothing and holds no data',
  'src/pages/onboarding/door/Door.tsx': 'one line of the drawing board of the sign-in pages; it holds no data',
};

/** Files that run when they are loaded and export nothing another file names. */
const RUNS = /^src\/(?:app\/(?:main|boot|lang-boot|lang-later|core-boot)|standalone\/entry)\.tsx?$/;

/** The text without its comments. What stands in quotes stays whole ('src/**' starts no comment), and an address (https://) is none. */
const noComments = (text: string): string =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(^|[\s;,(){}[\]])(?:\/\*[\s\S]*?\*\/|\/\/.*)/gm, (_all, quoted: string | undefined, before: string | undefined) => quoted ?? `${before ?? ''} `);

const words = (text: string): Set<string> => new Set(noComments(text).match(/[A-Za-z_$][\w$]*/g));
/** The text without what it only passes on (`export { a } from './b'`): a barrel is no user. */
const ownText = (text: string): string => text.replace(/export\s+(?:type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s+from\s+['"][^'"]+['"];?/g, '');

/** A file that only passes on what others export holds nothing of its own. */
const onlyPasses = (text: string): boolean => ownText(text).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').trim() === '';

/** A part of the build as this check needs it: the files the bundler put into it, and what it says about each. */
export interface BuiltPart {
  readonly fileName: string;
  readonly moduleIds: readonly string[];
  readonly modules: Readonly<Record<string, unknown>>;
  /** The file this part was made for (a page that only passes another file on may have no lines of its own in it). */
  readonly facadeModuleId?: string | null;
}

/** What the check could not see ([] when all is well). `moduleIds` is the bundler's own list of a part's files; `modules`, which the check reads,
 *  can be empty (the bundler's, once a plugin has changed the part) or another part's (Vite's, vite.config.mts pageGroups): a sample would go
 *  unseen, and what only a file in it uses would look unused. And every page's own file (`views`) must be in some part, or the page would open empty; the sample
 *  pages are not in a finished build. */
export function unseenProblems(parts: readonly BuiltPart[], views: readonly string[], nameOf: (id: string) => string): string[] {
  const listed = new Set(parts.flatMap((p) => [...Object.keys(p.modules), ...(p.facadeModuleId ? [p.facadeModuleId] : [])].map(nameOf)));
  return [
    ...parts.filter((p) => p.moduleIds.length > 0 && Object.keys(p.modules).length === 0).map((p) => `${p.fileName}: the build does not say what is in it (${p.moduleIds.length} files), so it was not checked`),
    ...parts.flatMap((p) => {
      const own = new Set(p.moduleIds);
      const odd = Object.keys(p.modules).filter((id) => !own.has(id));
      return odd.length > 0 ? [`${p.fileName}: the build lists ${odd.length} files for it that are not in it (${nameOf(odd[0]!)}), so it was not checked`] : [];
    }),
    ...views.filter((v) => !isSampleFile(v) && !listed.has(v)).map((v) => `${v}: a page's own file, and in no part of the build`),
  ];
}

/** In the one-file Hub every file keeps a few lines that would start it, also when nothing else of it is left. */
const SHELL = 400;

/** One line per file that must not be there ([] when all is well). `source` gives the text of every source file of the Hub. */
export function sampleProblems(kept: readonly KeptFile[], source: ReadonlyMap<string, string>, oneFile = false, stays: Readonly<Record<string, string>> = STAYS): string[] {
  const problems: string[] = [];
  const refuse = (file: string, why: string): void => {
    if (!Object.hasOwn(stays, file)) problems.push(`${file}: ${why}`);
  };
  const all = kept.filter((k) => k.length > 0 && k.file.startsWith('src/'));
  const live = oneFile ? all.filter((k) => k.length > SHELL) : all;
  if (live.length === 0) return ['no source file was read from the build, so nothing was checked'];
  // word -> the live files that name it, at most two (a file names its own exports)
  const users = new Map<string, string[]>();
  for (const { file } of all) {
    if (isSampleFile(file) || TEST.test(file)) continue;
    for (const w of words(ownText(source.get(file) ?? ''))) {
      const at = users.get(w);
      if (!at) users.set(w, [file]);
      else if (at.length < 2 && !at.includes(file)) at.push(file); // the bundler may list a file under two parts of the build: it counts once
    }
  }
  for (const k of live) {
    if (isSampleFile(k.file)) refuse(k.file, 'a sample file');
    else if (TEST.test(k.file)) refuse(k.file, 'a test or its helper');
    else if (!/\.tsx?$/.test(k.file) || RUNS.test(k.file) || onlyPasses(source.get(k.file) ?? 'not read')) continue;
    else if (k.exports.length === 0) refuse(k.file, 'kept, but it exports nothing, so nobody can say who uses it');
    else if (k.used.length === 0) refuse(k.file, 'kept, but no built code uses anything it exports');
    else if (!k.exports.includes('default') && !k.exports.some((name) => users.get(name)?.some((f) => f !== k.file))) refuse(k.file, 'no file of the live Hub uses what it exports, only samples or tests');
  }
  return problems;
}
