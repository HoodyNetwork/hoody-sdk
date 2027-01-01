// What Home loads of OTHER pages before its first drawing. A page's links.ts is meant to be light, but it brings whatever it imports:
// for the text "/board" that is the Board's model, for "/scripts" all of Scripts' logic, for one unread number every parser of Mail,
// about 85 KB packed for the three. So the files are named here: a new one turns this red as soon as it is imported.
// Red? Take the address or the one small reader from a light file (kit/path/pages.pure.ts, pages/mail/summary.ts), or load the part
// with import(). Add a name only for a small file that Home's first drawing really needs.
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';

const SRC = join(import.meta.dirname, '..');
const START = 'pages/home/view.tsx';

/** By page: what Home may load of it besides its links.ts. A list to shorten, not a list of what is right. */
const MAY: Record<string, readonly string[]> = {
  ai: ['folders/key.ts', 'new/draftKeep.ts', 'new/filesKeep.ts'],
  billing: ['servers/listing.ts', 'servers/logic.ts'],
  bots: ['parts/sentAnswers.ts', 'reportWords.ts', 'reports.strings.en.json'],
  computers: [
    // Reads one number again, on a press (1.3 KB).
    'countsAgain.ts',
    // Who can open a link: its two hooks stand in links.ts. What works the rules out (parts/access.logic.ts) is loaded when one is used.
    'access.data.ts', 'linkWho/index.ts', 'linkWho/strings.en.json', 'parts/access.own.ts',
    'beside.strings.en.json', 'beside.ts',
    // The words of the computer card (1.5 KB): the row of computers says "2 failed" as the card does.
    'parts/inside/all/card/strings.en.json',
  ],
  domains: [
    'addresses/entry.tsx', 'addresses/limits.ts', 'addresses/logic.ts', 'addresses/routes.ts', 'addresses/strings.en.json', 'addresses/words.tsx',
    'parts/ComputerChoice.tsx',
    // How many addresses a server may still have (4 KB with its words), for the address window of Computers: one hook, and a hook of
    // links.ts cannot be loaded later.
    'aliasRoom.strings.en.json', 'aliasRoom.ts',
  ],
  mail: ['navCount.ts', 'summary.ts'],
  // The first screens of a person without a computer.
  onboarding: [
    'FirstPicture.tsx', 'WaitPicture.tsx', // which picture stands there, by name; the drawings come later (kit/illus)
    'GetServer.module.css', 'GetServer.tsx', 'Included.tsx', 'Offers.tsx', 'OrLine.tsx', 'ServerCards.tsx', 'arrival.module.css', 'arrival.tsx',
    'data.ts', 'features.ts', 'logic.ts', 'offers.ts', 'options.tsx', 'routes.ts', 'strings.en.json',
  ],
  programs: ['goesTo.tsx'],
};

const PATHS: readonly (readonly [string, string])[] = Object.entries(
  (ts.readConfigFile(join(SRC, '..', 'tsconfig.json'), ts.sys.readFile).config as { compilerOptions?: { paths?: Record<string, string[]> } }).compilerOptions?.paths ?? {},
).map(([k, v]) => [k, join(SRC, '..', v[0] ?? '')] as const);

const isFile = (f: string): boolean => {
  try { return statSync(f).isFile(); } catch { return false; }
};

/** The source file an import names, or null for a package. */
function fileOf(from: string, spec: string): string | null {
  let base = spec.startsWith('.') ? join(dirname(from), spec) : null;
  for (const [pattern, target] of base === null ? PATHS : []) {
    if (pattern.endsWith('/*') && spec.startsWith(pattern.slice(0, -1))) base = join(target.slice(0, -1), spec.slice(pattern.length - 1));
    else if (spec === pattern) base = target;
    if (base !== null) break;
  }
  if (base === null) return null;
  return ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => `${base}${e}`).find(isFile) ?? null;
}

/** What a file loads with it: imports and re-exports, not import() and not `import type`. */
function loads(file: string): string[] {
  if (!/\.tsx?$/.test(file)) return [];
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  for (const s of source.statements) {
    const typeOnly = ts.isImportDeclaration(s) ? s.importClause?.isTypeOnly === true : ts.isExportDeclaration(s) ? s.isTypeOnly : true;
    if (typeOnly || !(ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) || !s.moduleSpecifier || !ts.isStringLiteral(s.moduleSpecifier)) continue;
    const f = fileOf(file, s.moduleSpecifier.text);
    if (f !== null) out.push(f);
  }
  return out;
}

/** Every file loaded with `start`, each with the file that brought it first. */
function closure(start: string): Map<string, string | null> {
  const seen = new Map<string, string | null>([[start, null]]);
  for (const [f] of seen) for (const d of loads(join(SRC, f))) {
    const r = relative(SRC, d);
    if (!seen.has(r)) seen.set(r, f);
  }
  return seen;
}

describe('Home loads only named files of other pages', () => {
  const seen = closure(START);
  const foreign = [...seen.keys()].filter((f) => /^pages\/[^/]+\//.test(f) && !f.startsWith('pages/home/'));
  const named = new Set(Object.entries(MAY).flatMap(([page, files]) => files.map((f) => `pages/${page}/${f}`)));

  it('follows the imports at all', () => {
    expect(seen.has('kit/index.ts')).toBe(true);
    expect(seen.has('core/index.ts')).toBe(true);
    expect(foreign.length).toBeGreaterThan(5);
  });

  it('nothing new', () => {
    const fresh = foreign.filter((f) => !named.has(f) && !/^pages\/[^/]+\/links\.ts$/.test(f)).map((f) => `${f} (through ${seen.get(f) ?? ''})`);
    expect(fresh.sort(), 'Home now loads this of another page before it can draw: see the head of this file').toEqual([]);
  });

  it('a name Home no longer loads is taken off the list', () => {
    expect([...named].filter((f) => !seen.has(f))).toEqual([]);
  });
});
