// Scenes (HUB-GUIDE.md "Drawings and scenes"): the large pixel pictures of one page, in files named `<name>.scene.ts(x)`
// in that page's folder. Reads their size, who imports them and how the page brings them. What the build makes of it is
// read by scripts/build-drawings.ts. Test: app/conformance.scenes.test.ts.
import { posix } from 'node:path';
import ts from 'typescript';

/** Characters of source: one scene file, and all of them together. */
export const SCENE_MAX = 16 * 1024;
export const SCENES_MAX = 256 * 1024;

const SCENE = /\.scene\.tsx?$/;
/** Files that ship: no tests, no samples, no terminal twins (the terminal draws no picture). */
const SHIPS = (f: string): boolean => /\.tsx?$/.test(f) && !/\.(?:test|spec|scenario|term|d)\.|\.term\.|\/(?:fixtures|shots)\.tsx?$|^kit\/gallery\//.test(f);
const pageOf = (f: string): string | null => /^pages\/([^/]+)\//.exec(f)?.[1] ?? null;

interface Links {
  /** Files it needs at once. */
  readonly at: readonly string[];
  /** Files it loads on demand, and whether a lazyPanel with a `fallback` keeps their place meanwhile. */
  readonly later: readonly { readonly file: string; readonly kept: boolean }[];
}

function linksOf(file: string, files: ReadonlyMap<string, string>): Links {
  const text = files.get(file)!;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const find = (spec: string): string[] => {
    if (!spec.startsWith('.')) return [];
    const base = posix.join(posix.dirname(file), spec);
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].filter((f) => files.has(f)).slice(0, 1);
  };
  const at: string[] = [];
  const later: { file: string; kept: boolean }[] = [];
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && !st.importClause?.isTypeOnly && ts.isStringLiteral(st.moduleSpecifier)) at.push(...find(st.moduleSpecifier.text));
    if (ts.isExportDeclaration(st) && !st.isTypeOnly && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) at.push(...find(st.moduleSpecifier.text));
  }
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      let up: ts.Node = n;
      while (up.parent && !(ts.isCallExpression(up.parent) && ts.isIdentifier(up.parent.expression) && up.parent.expression.text === 'lazyPanel')) up = up.parent;
      const call = up.parent as ts.CallExpression | undefined;
      const options = call && call.arguments[0] === up ? call.arguments[2] : undefined;
      const kept = !!options && ts.isObjectLiteralExpression(options) && options.properties.some((p) => ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && p.name.text === 'fallback' && p.initializer.kind !== ts.SyntaxKind.NullKeyword);
      for (const f of find(n.arguments[0].text)) later.push({ file: f, kept });
    }
    ts.forEachChild(n, visit);
  };
  if (text.includes('import(')) visit(sf);
  return { at, later };
}

/** What breaks the rule for scenes, one line each. `sources`: every file under src, by its path from there. */
export function sceneProblems(sources: ReadonlyMap<string, string>): string[] {
  const files = new Map([...sources].filter(([f]) => SHIPS(f)));
  const scenes = [...files.keys()].filter((f) => SCENE.test(f)).sort();
  const out: string[] = [];
  if (scenes.length === 0) return out;

  let sum = 0;
  for (const f of scenes) {
    const size = files.get(f)!.length;
    sum += size;
    if (size > SCENE_MAX) out.push(`${f}: ${size} characters, over ${SCENE_MAX}`);
    if (!pageOf(f)) out.push(`${f}: a scene stands in the folder of its page`);
  }
  if (sum > SCENES_MAX) out.push(`all scenes together: ${sum} characters, over ${SCENES_MAX}`);

  const pages = new Set(scenes.flatMap((f) => pageOf(f) ?? []));
  const links = new Map([...files].filter(([f, text]) => pages.has(pageOf(f) ?? '') || /\.scene['"]/.test(text)).map(([f]) => [f, linksOf(f, files)] as const));

  for (const [f, l] of links) {
    for (const to of [...l.at, ...l.later.map((x) => x.file)]) {
      if (SCENE.test(to) && pageOf(to) !== pageOf(f)) out.push(`${f} imports ${to}: only its own page does`);
    }
  }

  // The scenes and every file that brings one along at once.
  const heavy = new Set(scenes);
  for (let grown = true; grown; ) {
    grown = false;
    for (const [f, l] of links) if (!heavy.has(f) && l.at.some((to) => heavy.has(to))) {
      heavy.add(f);
      grown = true;
    }
  }
  for (const [f, l] of links) for (const { file, kept } of l.later) {
    if (!heavy.has(file)) continue;
    if (/^pages\/[^/]+\/page\.ts$/.test(f)) out.push(`${f} opens with ${file}, which brings a scene along: load it with a lazyPanel, the words first`);
    else if (!kept) out.push(`${f} loads ${file}, which brings a scene, without a lazyPanel whose \`fallback\` keeps its place`);
  }
  return out;
}
