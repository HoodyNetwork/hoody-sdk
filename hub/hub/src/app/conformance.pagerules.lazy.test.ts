import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

type Hit = { rule: string; level: string; kind: string; message: string };
type Rows = Record<string, Record<string, Record<string, number>>>;
const rules = createRequire(import.meta.url)('../../scripts/lint/page-rules.cjs') as {
  inspect(file: string, text: string): Hit[];
  count(hits: Hit[]): Rows;
  validate(rows: Rows): Rows;
  judge(now: Rows, rows: Rows): { errors: string[]; lower: Rows };
  applyExceptions(hits: Hit[], list: unknown[]): Hit[];
};
const rule = 'load.reactLazy';
const page = 'src/pages/p/view.tsx';
const head = "import { lazy } from 'react';\n";
const call = "lazy(() => import('./Panel'));";
const panel = "lazyPanel(() => import('./Panel'), 'default');";

it.each([
  ['{ lazy }', 'lazy'], ['{ lazy as later }', 'later'], ['React', 'React.lazy'], ['* as R', 'R.lazy'],
])('counts a React call through %s and ignores lookalikes', (binding, name) => {
  const text = `import ${binding} from 'react';
    // ${name}(load)
    const s = "${name}(load)";
    function local(${name.split('.')[0]}) { ${name}(load); }
    ${name}(() => import('./Panel')); ${panel}`;
  const hits = rules.inspect('src/root.ts', text);
  expect(hits).toEqual([expect.objectContaining({ rule, level: 'stop', kind: 'lazy' })]);
  expect(hits[0]?.message).toContain(" Use lazyPanel:\n    import { lazyPanel } from '@kit';\n    ");
});

it.each([page, 'src/pages/p/links.ts', 'src/shell/view.tsx', 'src/kit/view.tsx'])('stops growth and lowers %s', file => {
  const rows = { [rule]: { [file]: { lazy: 1 } } };
  const hits = rules.inspect(file, head + call + call);
  expect(rules.judge(rules.count(hits), rows).errors[0]).toContain('lazy rose from 1 to 2');
  expect(rules.validate(rows)).toEqual(rows);
  expect(rules.applyExceptions(hits, [{ path: file, rule, reason: 'Whole page' }])).toEqual([]);
  const check = (text: string) => rules.judge(rules.count(rules.inspect(file, head + text)), rows);
  expect(check(call)).toMatchObject({ errors: [], lower: rows });
  expect(check(panel).lower[rule]).toEqual({});
});

it('gives code for a named part and explains the limit for opaque loads and a switched page', () => {
  const hits = rules.inspect('src/app/main.tsx', head + `
    lazy(() => loadParts().then(m => ({ default: m.Panel })));
    lazy(load); lazy(() => opaque()); lazy(() => import(path));
    const Page = FLAG ? lazy(() => import('./Page')) : null;`);
  expect(hits).toHaveLength(5);
  expect(hits[0]?.message).toContain(' Use lazyPanel:\n');
  for (const hit of hits.slice(1)) {
    expect(hit.message).toMatch(/lazyPanel needs the part's name.*exceptions.*reason/);
    expect(hit.message).not.toContain('\n');
  }
});

it('checks the source and excludes types, other functions, tests and terminal files', () => {
  expect(rules.inspect(page, head + call)).toHaveLength(1);
  for (const code of ["import type { lazy } from 'react';", "import { type lazy } from 'react';",
    "import { lazy } from 'elsewhere';", 'function lazy() {}']) expect(rules.inspect(page, code + call)).toEqual([]);
  for (const file of ['term/x.ts', 'x.term.tsx', 'kit/lazyPanel.tsx', 'x.test.ts', 'x.spec.tsx',
    'pages/p/x.test.extra.tsx', 'fixtures/x.ts', '__tests__/x.ts', '__mocks__/x.ts']) {
    expect(rules.inspect('src/' + file, head + call)).toEqual([]);
  }
  expect(() => rules.validate({ 'page.inlineLayout': { 'src/shell/a.ts': { gap: 1 } } })).toThrow();
});
