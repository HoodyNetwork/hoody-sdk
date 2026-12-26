// The module cache's refusal rule (vitest-cache-scan.ts): every way Vite can expand a module from other files is
// refused, and words in strings, comments and regular expressions refuse nothing.
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { expandsFromDisk, lexRefuses } from './vitest-cache-scan';

const BS = String.fromCharCode(92); // a backslash, so no escape in this file is read as one

// `import.meta` followed by anything but `.`: TypeScript strips the assertion or cast and Vite reads a plain glob or env.
const ODD_META = [
  "const p = import.meta!.glob('./*.ts');",
  "const p = (import.meta as any).glob('./*.ts');",
  "const p = (import.meta).glob('./*.ts');",
  "const p = (<any>import.meta).glob('./*.ts');",
  'const v = import.meta!.env.VITE_X;',
  'const v = (import.meta as any).env.VITE_X;',
  'const m = { meta: import.meta };',
  'use(import.meta, 1);',
  'export default import.meta',
];

test('every spelling of a glob, a template import or a resolved URL is refused', () => {
  const refused = [
    "const p = import.meta.glob('./*.ts');",
    "const p = import.meta.glob<{ default: X }>('./*.ts');",
    "const p = import.meta . glob('./*.ts');",
    "const p = import /* c */ . meta\n// x\n . glob('./*.ts');",
    `const p = import.meta.${BS}u0067lob('./*.ts');`,
    `const p = import.meta.g${BS}u006cob('./*.ts');`,
    `const p = import.meta.${BS}u{67}lob('./*.ts');`,
    `const m = import.m${BS}u0065ta.glob('./*.ts');`,
    "const p = import.meta?.glob('./*.ts');",
    "const p = import.meta['glob']('./*.ts');",
    "const p = import.meta.globEager('./*.ts');",
    'const m = await import(`./locales/${lang}.json`);',
    'const m = await import(/* c */ `./locales/${lang}.json`);',
    "new Worker(new URL('./w.ts', import.meta.url));",
    'const u = new URL(`./a/${x}.png`, import.meta.url);',
    `const ${BS}u0061 = 1;`,
    'const s = `open',
    '/* open',
    ...ODD_META,
    // JSX text with an apostrophe before the code on the same line: the lexer reads the rest as a string, the raw
    // check still refuses.
    "const C = () => <p>Don't</p>; const g = (import.meta as any).glob('./x/*');",
    "const C = () => <p>Don't</p>; const v = (import.meta as any).env.VITE_X;",
    'const m = import((`./x/${n}.ts`));',
  ];
  for (const c of refused) expect([c, expandsFromDisk(c)]).toEqual([c, true]);
});

test('the lexer alone refuses the same set (the raw check is only a backstop)', () => {
  for (const c of ["const p = import.meta . glob('./*.ts');", `const p = import.meta.${BS}u0067lob('./*.ts');`, "const p = import.meta['glob']('x');",
    'const m = await import(`./locales/${lang}.json`);', "new Worker(new URL('./w.ts', import.meta.url));",
    "const p = import.meta?.glob('./*.ts');", 'const m = import((`./x/${n}.ts`));', ...ODD_META]) expect([c, lexRefuses(c)]).toEqual([c, true]);
});

test('words in strings, comments, templates and regular expressions refuse nothing', () => {
  const kept = [
    `const dash = '${BS}u2014'; const nl = "${BS}n";`,
    `const t = \`a ${BS}u2014 \${b} ${BS}\` c\`;`,
    `const re = /${BS}d+${BS}.${BS}u2014/g; const r2 = x.replace(/${BS}s+/g, '');`,
    "// the glob of files is listed in pages.ts; import.meta.env is read once",
    "/** A type-only import. */ type X = 1;",
    "if (import.meta.env.DEV) console.log(1);",
    "if (import.meta.hot) {}",
    "const here = fileURLToPath(import.meta.url);",
    "const m = await import('./x.ts');",
    'const m = await import(`./x.ts`);',
    "const a = b / c / d; const e = (f) / 2;",
    "export const v = { glob: 1, global: globalThis };",
    "const el = <p>Don't stop</p>;",
  ];
  for (const c of kept) expect([c, expandsFromDisk(c)]).toEqual([c, false]);
});

test('the real tree: every module the rule refuses holds one of the three expansions', () => {
  // Runs over hub/src. A wrong refusal is only a cache miss, so this guards against false positives creeping in: each
  // refused module must spell one of the expansions somewhere in its text.
  const src = path.resolve(import.meta.dir, '..', 'src');
  const refused: string[] = [];
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(m?[jt]sx?|json)$/.test(e.name) && expandsFromDisk(fs.readFileSync(p, 'utf8'))) refused.push(path.relative(src, p));
    }
  };
  walk(src);
  const why = /import\s*\.\s*meta\s*(?:\.\s*glob|[^\s.])|import\s*\(\s*`|new URL|\\u/;
  for (const f of refused) expect([f, why.test(fs.readFileSync(path.join(src, f), 'utf8'))]).toEqual([f, true]);
}, 120_000); // reads every file of hub/src
