// Static pins for the made-theme modules of kit/theme. They are reached by tests only until the batch that applies a
// theme: no source file outside kit/theme imports them (but the colour sliders, tune.ts), and inside kit/theme the token-check modules (colour,
// geometry, rules) do not either. A made-theme module is every other non-test .ts or .json file in kit/theme, so a
// new one is pinned the day it is added. Theme text is read only by scanBounded (json.ts): no source in kit/theme
// calls JSON.parse, eval or Function, and the document kind strings are written in schema.ts alone. No file in
// kit/theme holds an invisible or unassigned character, a space other than U+0020 or a tab written raw.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', '..');
const THEME = join(SRC, 'kit', 'theme');

/** The kit/theme modules that check Hoody's own tokens; they came before made themes and must not import one. */
const TOKEN_CHECK_MODULES = ['colour', 'geometry', 'rules'];
/** Made-theme modules that must exist (a renamed one must be renamed here). */
const PINNED_MADE = ['json', 'schema'];

/** The one module here the Hub itself loads: the colours a person sets with the sliders of a look (kit/look/TuneSliders.tsx).
 *  It reads no made theme: of this folder it imports the colour arithmetic alone (colour.ts, lab.ts and
 *  the text of a colour, css-colour-text.ts), which a test
 *  below holds it to. */
const USED_BY_THE_HUB: readonly string[] = ['tune'];

const isTest = (f: string) => /\.(test|spec)\.tsx?$/.test(f) || f.endsWith('.d.ts');
const moduleName = (f: string) => f.replace(/\.ts$/, '');

/** Made-theme module names as imported: "schema" for schema.ts, "data.json" for data.json. */
const MADE_MODULES = readdirSync(THEME)
  .filter((f) => (f.endsWith('.ts') || f.endsWith('.json')) && !isTest(f) && !TOKEN_CHECK_MODULES.includes(moduleName(f)))
  .map(moduleName);
const alternativesOf = (names: readonly string[]) => names.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
/** The quoted module path, either quote style, with or without a .ts or .js ending. */
const quoted = (prefix: string, names: readonly string[]) => `(['"])${prefix}(?:${alternativesOf(names)})(?:\\.ts|\\.js)?\\1`;
/** Block comments that may stand between the keyword and the path. */
const COMMENTS = '(?:\\/\\*[\\s\\S]*?\\*\\/\\s*)*';
/** Any import or re-export of a made-theme module: from a static import or export (default, named, namespace or
 *  type), a bare side-effect import or a dynamic import(), with or without comments before the path. */
const importOf = (prefix: string, names: readonly string[] = MADE_MODULES) => new RegExp(`(?:\\bfrom\\s*|\\bimport\\s*\\(?\\s*)${COMMENTS}${quoted(prefix, names)}`);

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') out.push(...sources(p));
    } else if (/\.(ts|tsx|js|mjs)$/.test(e.name) && !isTest(e.name)) out.push(p);
  }
  return out;
}

function everyFile(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? everyFile(p) : [p];
  });
}

const rel = (p: string) => relative(SRC, p).split(sep).join('/');

/** Refused raw in any kit/theme file: format, separator, private-use, surrogate, unassigned and default-ignorable
 *  characters, every control but the newline (a tab too), and every space but U+0020. */
const INVISIBLE = /[\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}\p{Cn}\p{Default_Ignorable_Code_Point}]|[^\P{Cc}\n]|[^\P{Zs} ]/u;

describe('made-theme modules', () => {
  it('the import pattern catches every way of naming a module', () => {
    const outside = importOf('[^\'"]*\\btheme/');
    const inside = importOf('\\./');
    const withData = (prefix: string) => importOf(prefix, [...MADE_MODULES, 'data.json']);
    for (const line of [`import "./data.json";`, `import data from './data.json';`, `const d = await import(/* inline */ "./data.json");`]) expect(withData('\\./').test(line), line).toBe(true);
    expect(withData('[^\'"]*\\btheme/').test(`import data from "../kit/theme/data.json";`)).toBe(true);
    expect(withData('\\./').test(`import data from './data.jsonc';`)).toBe(false);
    for (const line of [
      `import { readSeeds } from "../kit/theme/schema";`,
      `import { readSeeds } from '../kit/theme/schema';`,
      `import * as S from '../kit/theme/schema.ts';`,
      `import type { ThemeSeeds } from "./kit/theme/schema.js";`,
      `export { scanBounded } from '../theme/json';`,
      `import '../kit/theme/json';`,
      `const m = await import( "../kit/theme/schema" );`,
      `const m = await import(/* webpackChunkName: "theme" */ "../kit/theme/schema");`,
      `const m = await import(\n  /* one */ /* two */\n  '../kit/theme/json.ts'\n);`,
    ])
      expect(outside.test(line), line).toBe(true);
    for (const line of [`import { readSeeds } from "./schema";`, `import {\n  readSeeds,\n} from './schema';`, `export * from "./json";`, `import("./schema")`, `import(/* comment */ "./schema")`])
      expect(inside.test(line), line).toBe(true);
    for (const line of [`import { x } from './schemas';`, `import { x } from "./colour";`, `// see theme/schema for the rule`, `const s = "./schema'`])
      expect(inside.test(line) || outside.test(line), line).toBe(false);
  });

  it('no source outside kit/theme imports one, but the colour sliders (tune.ts), which the Hub draws its looks with', () => {
    const made = MADE_MODULES.filter((m) => !USED_BY_THE_HUB.includes(m));
    expect(MADE_MODULES.length - made.length, 'each named module exists').toBe(USED_BY_THE_HUB.length);
    const named = importOf('[^\'"]*\\btheme/', made);
    const bad = sources(SRC)
      .filter((p) => !p.startsWith(THEME + sep))
      .filter((p) => named.test(readFileSync(p, 'utf8')))
      .map(rel);
    expect(bad).toEqual([]);
  });

  it('inside kit/theme, the token-check modules import none, and the colour sliders only the colour arithmetic', () => {
    const named = importOf('\\./');
    const bad = TOKEN_CHECK_MODULES.map((m) => `${m}.ts`).filter((f) => named.test(readFileSync(join(THEME, f), 'utf8')));
    expect(bad).toEqual([]);
    const from = (m: string) => [...readFileSync(join(THEME, `${m}.ts`), 'utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]*)['"]/g)].map((x) => x[1]!);
    expect(USED_BY_THE_HUB.flatMap(from).sort()).toEqual(['./colour', './lab']);
    expect([...new Set(from('lab'))].sort()).toEqual(['./colour', './css-colour-text']);
    expect(['colour', 'css-colour-text'].flatMap(from).filter((x) => x !== './colour')).toEqual([]);
  });

  it('no source in kit/theme (sub-folders too, so v3) parses text another way', () => {
    // Comments may name what is not used; code may not use it.
    const code = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const all = sources(THEME).filter((p) => p.endsWith('.ts'));
    expect(all.map(rel)).toContain('kit/theme/v3/read.ts');
    const bad = all.filter((p) => /\bJSON\.parse\b|\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(/.test(code(p))).map(rel);
    expect(bad).toEqual([]);
  });

  it('the document kind strings are written in schema.ts alone', () => {
    const bad = sources(SRC)
      .filter((p) => rel(p) !== 'kit/theme/schema.ts')
      .filter((p) => /hub_theme_proposal|hoody-hub-theme/.test(readFileSync(p, 'utf8')))
      .map(rel);
    expect(bad).toEqual([]);
  });

  it('no kit/theme file holds an invisible character, an odd space or a tab written raw (they are made from their code points)', () => {
    const files = everyFile(THEME);
    expect(files.map(rel)).toContain('kit/theme/corpus/documents.json');
    // French puts a space that never breaks (the usual or the narrow one) before its high signs, inside its quotes and before a
    // currency, and between the thousands of a number: there, and only in a French string file, it is the right character. Anywhere else in that file it is refused
    // as in every other.
    const NBSP = String.fromCodePoint(0xa0);
    const fixed = `[${NBSP}${String.fromCodePoint(0x202f)}]`;
    const french = (text: string) => text.replace(new RegExp(`(?<=\\S)${fixed}(?=[:;!?»$€%])|(?<=«)${fixed}(?=\\S)|(?<=\\d)${fixed}(?=\\d{3}(?!\\d))`, 'gu'), ' ');
    const read = (p: string) => (/(?:^|\/)(?:panel\.)?strings\.fr\.json$/.test(rel(p)) ? french(readFileSync(p, 'utf8')) : readFileSync(p, 'utf8'));
    expect(files.filter((p) => INVISIBLE.test(read(p))).map(rel)).toEqual([]);
    expect(INVISIBLE.test(french(`Menu${NBSP}: «${NBSP}un${NBSP}», 1${NBSP}000${NBSP}$`))).toBe(false);
    for (const wrong of [`un${NBSP}mot`, `Menu${NBSP}${NBSP}: un`, `Menu:${NBSP}un`, `1${NBSP}00`]) expect(INVISIBLE.test(french(wrong)), wrong).toBe(true);
  });

  it('the invisible-character pattern catches each kind', () => {
    for (const cp of [0x09, 0x0d, 0x00a0, 0x00ad, 0x034f, 0x2007, 0x200b, 0x200d, 0x2028, 0x2029, 0x202e, 0x3000, 0x3164, 0xe000, 0xfe0f, 0xfeff, 0x0378, 0xe0041])
      expect(INVISIBLE.test(`a${String.fromCodePoint(cp)}b`), cp.toString(16)).toBe(true);
    for (const s of ['a b', 'a\nb', 'Café', 'ليل', String.fromCodePoint(0x1f600)]) expect(INVISIBLE.test(s), s).toBe(false);
  });

  it('every pinned made-theme module exists and the token-check modules are where they were', () => {
    for (const m of PINNED_MADE) expect(MADE_MODULES).toContain(m);
    for (const m of TOKEN_CHECK_MODULES) expect(readdirSync(THEME)).toContain(`${m}.ts`);
  });
});
