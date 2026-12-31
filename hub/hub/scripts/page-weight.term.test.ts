// page-weight.ts: Home's view and the shell's small parts stay light. Planted: widgets joined into Home's view, page code
// joined into a shell part, a part that is missing from the build.
import { expect, test } from 'bun:test';
import path from 'node:path';
import { LIMITS, pageWeight, shellParts, weightProblems } from './page-weight';

const h = (name: string) => `${name}-AbCd1234.js`;
const page = (files: string[]) => `<script type="application/json" id="hub-page-chunks">${JSON.stringify({ base: '/', files, pages: { home: files.map((_, i) => i) } })}</script>`;
function build(over: { view?: string[]; count?: string[]; parts?: string[] } = {}) {
  const code = new Map<string, string>([
    [h('boot'), `import"./${h('react')}";import(\`./${h('navCount')}\`);import(\`./${h('widget')}\`)`],
    [h('react'), ''], [h('engine'), ''], [h('small'), ''], [h('widgets'), ''], [h('widget'), `import"./${h('widgets')}";`],
    [h('view'), (over.view ?? ['small']).map((x) => `import{a}from"./${h(x)}";`).join('')],
    [h('navCount'), (over.count ?? ['small']).map((x) => `import{a}from"./${h(x)}";`).join('')],
  ]);
  const kb = (name: string) => (name === h('widgets') ? 400 : name === h('react') || name === h('engine') ? 900 : 20);
  return pageWeight(code, page([h('view'), h('small'), h('widget'), h('widgets')]), over.parts ?? ['navCount'], kb);
}

test('counts what the view and the parts need beyond the start', () => {
  expect(build()).toEqual({ home: 40, shell: 40 });
  expect(weightProblems(build())).toEqual([]);
});

test('widgets joined into the view: refused, Home only', () => {
  const out = weightProblems(build({ view: ['small', 'widgets'] }));
  expect(out).toHaveLength(1);
  expect(out[0]).toContain(`440 KB packed before they can draw, limit ${LIMITS.home}`);
});

test("page code joined into a shell part: refused, the shell's parts only", () => {
  const out = weightProblems(build({ count: ['widgets'] }));
  expect(out).toHaveLength(1);
  expect(out[0]).toContain(`limit ${LIMITS.shell}`);
});

test('a part the build does not have, or no part at all, is an error and never a pass', () => {
  expect(() => build({ parts: ['navCount', 'gone'] })).toThrow('1 shell part(s) named gone in the manifests, 0 in the build');
  expect(() => build({ parts: ['navCount', 'navCount'] })).toThrow('2 shell part(s) named navCount in the manifests, 1 in the build');
  expect(() => build({ parts: [] })).toThrow('no shell part found');
});

test('the manifests name their parts in the form this reads', () => {
  expect(shellParts(path.join(import.meta.dir, '..', 'src', 'pages')).length).toBeGreaterThanOrEqual(5);
});
