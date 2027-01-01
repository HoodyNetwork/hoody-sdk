// The check of the finished build for sample data (scripts/build-samples.ts, run by vite.config.mts sampleData).
import { describe, expect, it } from 'vitest';
import { isSampleFile, onlyFetches, sampleProblems, unseenProblems, type KeptFile } from '../../scripts/build-samples';

const file = (name: string, o: Partial<KeptFile> = {}): KeptFile => ({ file: name, length: 500, exports: ['thing'], used: ['thing'], ...o });
const text = (rows: Record<string, string>) => new Map(Object.entries(rows));

describe('sample data in a finished build', () => {
  it('knows a sample file by its name or place', () => {
    for (const f of ['src/core/world.ts', 'src/core/world.crowded.ts', 'src/pages/bots/fixtures.ts', 'src/pages/vms/fixtures.panels.ts', 'src/pages/files/places.fixtures.ts', 'src/pages/computers/fixtures/one.ts', 'src/app/DevToolbar.tsx', 'src/kit/gallery/table.tsx']) expect(isSampleFile(f), f).toBe(true);
    for (const f of ['src/kit/pick/world.ts', 'src/core/worldwide.ts', 'src/pages/bots/view.tsx', 'src/pages/realms/account.ts']) expect(isSampleFile(f), f).toBe(false);
  });

  it('refuses a sample file the build kept, and lets one go of which nothing is left', () => {
    const src = text({ 'src/app/main.tsx': '' });
    expect(sampleProblems([file('src/app/main.tsx'), file('src/core/world.crowded.ts')], src)).toEqual(['src/core/world.crowded.ts: a sample file']);
    expect(sampleProblems([file('src/app/main.tsx'), file('src/core/world.crowded.ts', { length: 0 })], src)).toEqual([]);
  });

  it('refuses a file with an ordinary name that only samples and tests use; a barrel that passes it on is no user', () => {
    const src = text({
      'src/core/many.ts': 'export const manyThings = [1];',
      'src/core/index.ts': "export { manyThings } from './many';\nexport const own = 1;",
      'src/pages/a/fixtures.ts': "import { manyThings } from '@core';",
      'src/pages/a/view.tsx': "import { own } from '@core';",
    });
    const kept = [file('src/core/many.ts', { exports: ['manyThings'], used: ['manyThings'] }), file('src/core/index.ts', { exports: ['own'], used: ['own'] }), file('src/pages/a/fixtures.ts', { length: 0 }), file('src/pages/a/view.tsx', { exports: ['default'], used: ['default'] })];
    expect(sampleProblems(kept, src)).toEqual(['src/core/many.ts: no file of the live Hub uses what it exports, only samples or tests']);
    src.set('src/pages/a/view.tsx', "import { manyThings, own } from '@core';");
    expect(sampleProblems(kept, src)).toEqual([]);
  });

  it('finds the user of a file the build lists under two of its parts, and still refuses one without a user', () => {
    const src = text({ 'src/pages/a/on.ts': 'export const useOn = 1;', 'src/pages/b/view.tsx': "import { useOn } from '../a/links';" });
    const on = file('src/pages/a/on.ts', { exports: ['useOn'], used: ['useOn'] });
    const view = file('src/pages/b/view.tsx', { exports: ['default'], used: ['default'] });
    expect(sampleProblems([on, on, view], src)).toEqual([]);
    src.set('src/pages/b/view.tsx', '');
    expect(new Set(sampleProblems([on, on, view], src))).toEqual(new Set(['src/pages/a/on.ts: no file of the live Hub uses what it exports, only samples or tests']));
  });

  it('refuses a file that stayed although the branch that used it was folded away', () => {
    const src = text({ 'src/pages/a/samples.ts': 'export const samplePage = 1;', 'src/pages/a/Live.tsx': 'const x = __HUB_FIXTURES__ ? samplePage : null; export default x;' });
    const live = file('src/pages/a/Live.tsx', { exports: ['default'], used: ['default'] });
    expect(sampleProblems([live, file('src/pages/a/samples.ts', { exports: ['samplePage'], used: [] })], src)).toEqual(['src/pages/a/samples.ts: kept, but no built code uses anything it exports']);
  });

  it('counts no comment as a use, but keeps what stands in quotes and behind an address', () => {
    const kept = [file('src/pages/a/play.ts', { exports: ['samplePlay'], used: ['samplePlay'] }), file('src/pages/a/view.tsx', { exports: ['default'], used: ['default'] })];
    const src = (view: string) => text({ 'src/pages/a/play.ts': 'export const samplePlay = 1;', 'src/pages/a/view.tsx': view });
    const refused = ['src/pages/a/play.ts: no file of the live Hub uses what it exports, only samples or tests'];
    for (const view of ['// see samplePlay', 'const a = 1; // samplePlay', '/** like samplePlay\n * and samplePlay */', '<b>{/* samplePlay */}</b>']) expect(sampleProblems(kept, src(view)), view).toEqual(refused);
    for (const view of ['samplePlay()', "glob('src/**/x'); samplePlay(); /* end */", "const u = 'https://hoody.com'; samplePlay()", '<b>https://hoody.com {samplePlay}</b>', 'const t = `// ${samplePlay}`']) expect(sampleProblems(kept, src(view)), view).toEqual([]);
  });

  it('refuses a test helper by its name, and a file that exports nothing', () => {
    const src = text({ 'src/app/main.tsx': 'fill()', 'src/pages/a/fill.ts': 'rows.push(1);' });
    const main = file('src/app/main.tsx', { exports: [], used: [] });
    for (const f of ['src/pages/a/rows.testkit.ts', 'src/pages/a/rows.cases.ts', 'src/pages/a/rows.fake.ts', 'src/pages/a/rows.vectors.ts', 'src/pages/a/rows.test.tsx']) expect(sampleProblems([main, file(f, { exports: ['default'], used: ['default'] })], src), f).toEqual([`${f}: a test or its helper`]);
    expect(sampleProblems([main, file('src/pages/a/fill.ts', { exports: [], used: [] })], src)).toEqual(['src/pages/a/fill.ts: kept, but it exports nothing, so nobody can say who uses it']);
    expect(sampleProblems([main], src)).toEqual([]);
  });

  it('takes a file that only passes on, and a row with a reason', () => {
    const src = text({ 'src/app/main.tsx': '', 'src/pages/a/portal.ts': "// the page's portal\nexport { createPortal as portal } from 'react-dom';", 'src/pages/a/odd.ts': 'export const odd = 1;' });
    const kept = [file('src/app/main.tsx'), file('src/pages/a/portal.ts', { exports: ['portal'], used: [] }), file('src/pages/a/odd.ts', { exports: ['odd'], used: [] })];
    expect(sampleProblems(kept, src)).toHaveLength(1);
    expect(sampleProblems(kept, src, false, { 'src/pages/a/odd.ts': 'a reason' })).toEqual([]);
  });

  it('counts the few starting lines of the one-file Hub for nothing, but not real data', () => {
    const src = text({ 'src/app/main.tsx': '' });
    expect(sampleProblems([file('src/app/main.tsx'), file('src/app/DevToolbar.tsx', { length: 263 })], src, true)).toEqual([]);
    expect(sampleProblems([file('src/app/main.tsx'), file('src/core/world.ts', { length: 11984 })], src, true)).toEqual(['src/core/world.ts: a sample file']);
  });

  it('takes the lines that only fetch React for no code of the file, and every other line for code', () => {
    const fetches = '// hub/src/kit/chat/TaskRow.tsx\nvar import_react = /* @__PURE__ */ __toESM(require_react());\nvar import_jsx_runtime = require_jsx_runtime();\n';
    for (const code of [null, '', fetches]) expect(onlyFetches(code), String(code)).toBe(true);
    for (const more of ["var names = ['ember'];", 'var import_x = "ember";', 'fill(require_react());', 'var import_a = require_a(), names = ["ember"];', "var import_a = require_a(); fill('ember');"]) expect(onlyFetches(fetches + more), more).toBe(false);
  });

  it('refuses a build in which a page’s own file is missing, and a part the bundler no longer describes', () => {
    const [files, mail, demo] = ['src/pages/files/view.tsx', 'src/pages/mail/view.tsx', 'src/pages/demo/view.tsx'];
    const part = (fileName: string, ids: string[], told = true) => ({ fileName, moduleIds: ids, modules: Object.fromEntries(told ? ids.map((id) => [id, {}]) : []) });
    const same = (id: string) => id.split('?')[0]!;
    const whole = [part('boot.js', ['src/app/boot.ts']), part('view-1.js', [files]), part('view-2.js', [`${mail}?x`])];
    expect(unseenProblems(whole, [files, mail, demo], same)).toEqual([]);
    // The page's file is in no part.
    expect(unseenProblems(whole.slice(0, 2), [files, mail, demo], same)).toEqual([`${mail}: a page's own file, and in no part of the build`]);
    // Wrong once: the Files page's part showed another part's list, and the check blamed a file only that page uses.
    const other = unseenProblems([whole[0]!, { ...whole[1]!, modules: whole[2]!.modules }, whole[2]!], [files, mail], same);
    expect(other).toEqual([`view-1.js: the build lists 1 files for it that are not in it (${mail}), so it was not checked`, `${files}: a page's own file, and in no part of the build`]);
    // A page that only passes another file on has no lines of its own: the part made for it counts.
    expect(unseenProblems([...whole.slice(0, 2), { ...part('view-2.js', ['src/pages/a/other.tsx']), facadeModuleId: mail }], [files, mail], same)).toEqual([]);
    // A plugin changed the part: the bundler lists nothing for it.
    const changed = unseenProblems([whole[0]!, part('view-1.js', [files, 'src/pages/files/x.ts'], false), whole[2]!], [files, mail], same);
    expect(changed).toEqual(['view-1.js: the build does not say what is in it (2 files), so it was not checked', `${files}: a page's own file, and in no part of the build`]);
    // A part with no file at all (it only passes on) is none of that.
    expect(unseenProblems([...whole, part('empty.js', [])], [files, mail], same)).toEqual([]);
  });

  it('says so when it read nothing', () => {
    expect(sampleProblems([], new Map())).toHaveLength(1);
  });
});
