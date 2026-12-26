// Where the drawings stand in a finished build (vite.config.mts drawingPlaces; HUB-GUIDE.md "Drawings and scenes"):
//   - what the Hub loads first holds no drawing and no scene;
//   - what a page loads to open holds no scene, not even its own: the words come first;
//   - a file with a scene comes along with nothing but its own page.
// The sources are checked by app/conformance.scenes.test.ts; this reads what the build made of them, because the build
// decides which modules share a file. Test: kit/drawings/buildDrawings.test.ts.

/** One JavaScript file of the build: what it holds and which files it loads, at once (`imports`) and on demand. */
export interface BuiltFile {
  readonly fileName: string;
  readonly isEntry: boolean;
  readonly imports: readonly string[];
  readonly dynamicImports: readonly string[];
  /** The sources in it, as paths. */
  readonly modules: readonly string[];
}

const DRAWING = /\/src\/kit\/drawings\/(?:art\/[^/]+|ShellArt)\.tsx?(?:\?|$)/;
const SCENE = /\/src\/pages\/([^/]+)\/(?:.*\/)?[^/]+\.scene\.tsx?(?:\?|$)/;
const PAGE = /\/src\/pages\/([^/]+)\//;
const short = (id: string): string => id.replace(/^.*\/src\//, '').replace(/\?.*$/, '');

/** What is in the wrong place, one line each ([] when all is well). The one-file Hub has no places: everything is one file. */
export function drawingProblems(files: readonly BuiltFile[]): string[] {
  if (files.every((f) => f.isEntry)) return [];
  const byName = new Map(files.map((f) => [f.fileName, f]));
  /** A file and all it loads at once. */
  const together = (names: readonly string[]): BuiltFile[] => {
    const seen = new Set<string>();
    const walk = (name: string): void => {
      if (seen.has(name)) return;
      seen.add(name);
      for (const next of byName.get(name)?.imports ?? []) walk(next);
    };
    names.forEach(walk);
    return [...seen].flatMap((name) => byName.get(name) ?? []);
  };
  const scenes = (list: readonly BuiltFile[]): string[] => list.flatMap((f) => f.modules).filter((m) => SCENE.test(m));
  const start = together(files.filter((f) => f.isEntry).map((f) => f.fileName));
  const inStart = new Set(start.map((f) => f.fileName));

  const out: string[] = [];
  for (const m of start.flatMap((f) => f.modules)) if (DRAWING.test(m) || SCENE.test(m)) out.push(`${short(m)} loads with the start of the Hub`);

  // What the start loads on demand is what opens a page (page.ts `load`) or a part of the shell.
  for (const name of new Set(start.flatMap((f) => f.dynamicImports))) {
    if (inStart.has(name)) continue;
    for (const m of scenes(together([name]).filter((f) => !inStart.has(f.fileName)))) out.push(`${short(m)} loads when ${name} opens, before its words`);
  }

  for (const f of files) {
    if (inStart.has(f.fileName)) continue;
    const pages = new Set(f.modules.flatMap((m) => PAGE.exec(m)?.[1] ?? []));
    for (const m of scenes(together([f.fileName]))) {
      const page = SCENE.exec(m)![1]!;
      if (!pages.has(page)) out.push(`${short(m)} loads with ${f.fileName}, which is not of the page ${page}`);
    }
  }
  return [...new Set(out)];
}
