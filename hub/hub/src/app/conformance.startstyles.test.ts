// The start of the Hub (app/main.tsx, and the assistant's engine it loads: ask/engineBoot.ts) reaches no page's styles by its static
// imports. One that does brings the whole page into the start, and the live build refuses it ("Page CSS at startup", vite.config.mts); a
// build with sample data does not check that. Here it is found by reading the imports, with the way that leads there.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
/** What app/pages.ts takes with an eager glob, which no import names: every page's manifest but the demo's. */
const PAGES = readdirSync(join(SRC, 'pages')).filter((id) => id !== 'demo').map((id) => `pages/${id}/page.ts`).filter((f) => existsSync(join(SRC, f)));
const ENDINGS =['', '.ts', '.tsx', '.live.ts', '/index.live.ts', '/index.ts', '/index.tsx'];

/** The modules a source brings with it: no `import type`, no import() call, no list of types alone. */
export function brought(source: string): string[] {
  // Line comments first: a path in one (parts/*) is no start of a block.
  const code = source.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...code.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:([^'";]*?)\sfrom\s+)?['"]([^'"]+)['"]/gm)].flatMap(([, names, from]) => {
    const list = names?.trim().match(/^\{([^}]*)\}$/)?.[1]?.split(',').map((x) => x.trim()).filter(Boolean);
    return list?.length && list.every((x) => x.startsWith('type ')) ? [] : [from!];
  });
}

/** The file an import names; null: a package. */
function fileOf(importer: string, name: string): string | null {
  const alias = /^@(core|kit|shell|app|ask)(\/.*)?$/.exec(name);
  const base = name.startsWith('.') ? join(dirname(importer), name) : alias ? join(SRC, alias[1]!, alias[2] ?? '') : null;
  return base === null ? null : ENDINGS.map((e) => base + e).find((f) => existsSync(f) && statSync(f).isFile()) ?? null;
}

/** The styles of pages that `starts` reach, each with the way to it, and how many files were read. */
function pageStyles(starts: readonly string[]): { ways: string[]; read: number } {
  const from = new Map<string, string | null>(starts.map((s) => [join(SRC, s), null]));
  const ways: string[] = [];
  for (const [file] of from) {
    if (/\.tsx?$/.test(file)) {
      for (const name of brought(readFileSync(file, 'utf8'))) {
        const next = fileOf(file, name);
        if (next && !from.has(next)) from.set(next, file);
      }
    } else if (file.endsWith('.css') && relative(SRC, file).startsWith('pages')) {
      const way: string[] = [];
      for (let f: string | null | undefined = file; f; f = from.get(f)) way.unshift(relative(SRC, f));
      ways.push(way.join(' > '));
    }
  }
  return { ways, read: from.size };
}

describe('the start of the Hub', () => {
  it('reaches no page’s styles', () => {
    const { ways, read } = pageStyles(['app/main.tsx', 'ask/engineBoot.ts', ...PAGES]);
    expect(ways).toEqual([]);
    // The reading itself works: the start is far more than its two files.
    expect(read).toBeGreaterThan(500);
    expect(PAGES.length).toBeGreaterThan(20);
  });

  it('is read as it is built: a page that is opened by itself is found with its styles', () => {
    expect(pageStyles(['pages/files/links.ts']).ways.length).toBeGreaterThan(0);
  });

  it('counts only imports that bring a module along', () => {
    expect(brought([
      "import a from './a';", "import './b.css';", "export * from './c';", "import {\n  d,\n  type D,\n} from './d';",
      "import type { E } from './e';", "import { type F } from './f';", "const g = () => import('./g');", "// import h from './h'; parts/*", "import i from './i'; /* */",
    ].join('\n'))).toEqual(['./a', './b.css', './c', './d', './i']);
  });
});
