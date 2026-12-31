// What a person waits for before the first page stands, in KB packed (brotli): Home's own view, and the small parts the
// shell loads on every page (menu counts, top bar). vite.config.mts joins small files; a wrong join once put
// all of Home's widgets before Home (179 -> 641 KB) and large pages' code into the shell's parts (79 -> 599 KB), and
// nothing but a slow line showed it. build.ts refuses a build over a limit.
import fs from 'node:fs';
import path from 'node:path';

/** Measured 28 Dec 2026: Home 196, shell 78. Raise a limit only with a measurement on a slow line. */
export const LIMITS = { home: 240, shell: 110 };

/** The files of the menu counts and top bar parts, as the page manifests name them (`navCount`, `topBar`). */
export function shellParts(pagesDir: string): string[] {
  return fs.readdirSync(pagesDir).flatMap((id) => {
    const file = path.join(pagesDir, id, 'page.ts');
    if (!fs.existsSync(file)) return [];
    return [...fs.readFileSync(file, 'utf8').matchAll(/^ {2}(?:navCount|topBar): \{.*?\bload: \(\) => import\((['"])(\.\/[\w./-]+)\1\)/gm)].map((m) => path.basename(m[2]!));
  });
}

/** KB of `code` files (name -> source) that Home's view and the shell's parts need beyond the start. `kb` gives a file's packed size. */
export function pageWeight(code: ReadonlyMap<string, string>, template: string, parts: readonly string[], kb: (name: string) => number): { home: number; shell: number } {
  const linked = (name: string) => [...(code.get(name) ?? '').matchAll(/(?:from|import)\s*["']\.\/([\w.-]+\.js)["']/g)].map((m) => m[1]!);
  const walk = (name: string, into: Set<string>) => {
    if (into.has(name) || !code.has(name)) return into;
    into.add(name);
    for (const next of linked(name)) walk(next, into);
    return into;
  };
  const start = new Set<string>();
  for (const name of code.keys()) if (/^(?:boot|engine)-/.test(name)) walk(name, start);
  const sum = (roots: string[]) => {
    const need = new Set<string>();
    for (const root of roots) walk(root, need);
    return Math.round([...need].filter((name) => !start.has(name)).reduce((n, name) => n + kb(name), 0));
  };
  const block = /id="hub-page-chunks">(.*?)<\/script>/s.exec(template)?.[1];
  const map = JSON.parse(block ?? '{}') as { files?: string[]; pages?: Record<string, number[]> };
  // A page's list starts with its own view (page-chunks.ts); other pages' views may follow when it shares code with them.
  const home = (map.pages?.home ?? []).map((i) => map.files![i]!).find((name) => name.endsWith('.js'));
  if (!home?.startsWith('view-')) throw new Error(`page weight: Home's view is not first in the page list (${home ?? 'no list'})`);
  // Two pages may call their part the same (navCount), so count names, not only find them.
  const loaded = new Set([...start].flatMap((name) => [...code.get(name)!.matchAll(/import\(\s*[`"']\.\/([\w.-]+\.js)[`"']\s*\)/g)].map((m) => m[1]!)));
  const shell = [...new Set(parts)].flatMap((part) => {
    const found = [...loaded].filter((name) => name.startsWith(part + '-') && name.length === part.length + 12);
    const wanted = parts.filter((p) => p === part).length;
    if (found.length !== wanted) throw new Error(`page weight: ${wanted} shell part(s) named ${part} in the manifests, ${found.length} in the build`);
    return found;
  });
  if (!shell.length) throw new Error('page weight: no shell part found in the manifests');
  return { home: sum([home]), shell: sum(shell) };
}

export function weightProblems(w: { home: number; shell: number }): string[] {
  const what = { home: "Home's view needs", shell: "the shell's parts (menu counts, top bar) need" };
  return (['home', 'shell'] as const).filter((k) => w[k] > LIMITS[k]).map((k) => `${what[k]} ${w[k]} KB packed before they can draw, limit ${LIMITS[k]}`);
}
