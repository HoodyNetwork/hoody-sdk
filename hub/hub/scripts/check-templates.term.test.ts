// check-templates.ts --tests (runTests), driven on a throwaway pages folder with a stand-in vitest (terminal tests may
// not spawn, and the real step writes src/pages/zz<layout>):
//   - every selected template must have its page.test.ts: a missing suite fails BEFORE vitest starts and no page is made;
//   - an interrupt during vitest stops it, waits for it, removes the pages this run made and answers 130, and the next
//     run starts clean.
import { afterAll, expect, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ownInterrupt, runTests, type TestSeams } from './check-templates';

const top = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'tpl-tests-'));
afterAll(() => { fs.rmSync(top, { recursive: true, force: true }); });

function tree(name: string, o: { suites: readonly string[]; vitest: TestSeams['vitest'] }): { pages: string; seams: TestSeams; ran: string[][] } {
  const pages = path.join(top, name);
  fs.mkdirSync(pages, { recursive: true });
  const ran: string[][] = [];
  const seams: TestSeams = {
    hasTest: (t) => o.suites.includes(t),
    pageDir: (id) => path.join(pages, id),
    fill: (_t, dir) => { fs.writeFileSync(path.join(dir, 'page.test.ts'), '// filled\n'); },
    vitest: (files, signal) => { ran.push([...files]); return o.vitest(files, signal); },
  };
  return { pages, seams, ran };
}
const quiet = async <T>(fn: () => Promise<T>): Promise<{ value: T; said: string[] }> => {
  const said: string[] = [];
  const real = { log: console.log, error: console.error };
  console.log = (...a: unknown[]) => { said.push(a.join(' ')); };
  console.error = (...a: unknown[]) => { said.push(a.join(' ')); };
  try { return { value: await fn(), said }; } finally { console.log = real.log; console.error = real.error; }
};
const LAYOUTS = ['page-table', 'page-wizard'];

test('every template runs its suite: vitest gets exactly the filled pages\' test files, and the pages are removed', async () => {
  const t = tree('ok', { suites: LAYOUTS, vitest: async (files) => (files.every((f) => fs.existsSync(f)) ? 0 : 9) });
  const stop = ownInterrupt(new EventEmitter());
  const r = await quiet(() => runTests(LAYOUTS, stop, t.seams));
  expect(r.value).toBe(0);
  expect(t.ran).toEqual([[path.join(t.pages, 'zztable', 'page.test.ts'), path.join(t.pages, 'zzwizard', 'page.test.ts')]]);
  expect(fs.readdirSync(t.pages)).toEqual([]);
  // A failing run is the gate's failure.
  const bad = tree('bad', { suites: LAYOUTS, vitest: async () => 1 });
  expect((await quiet(() => runTests(LAYOUTS, stop, bad.seams))).value).toBe(1);
  expect(fs.readdirSync(bad.pages)).toEqual([]);
});

test('a template whose page.test.ts is gone fails the gate before vitest starts; so does an empty selection', async () => {
  const stop = ownInterrupt(new EventEmitter());
  const one = tree('missing-one', { suites: ['page-table'], vitest: async () => 0 });
  const r = await quiet(() => runTests(LAYOUTS, stop, one.seams));
  expect(r.value).toBe(1);
  expect(r.said.join('\n')).toContain('templates/page-wizard/page.test.ts is not there to run');
  expect(one.ran).toEqual([]);
  expect(fs.readdirSync(one.pages)).toEqual([]);
  const none = tree('missing-all', { suites: [], vitest: async () => 0 });
  expect((await quiet(() => runTests(LAYOUTS, stop, none.seams))).value).toBe(1);
  expect(none.ran).toEqual([]);
  const empty = tree('empty', { suites: LAYOUTS, vitest: async () => 0 });
  expect((await quiet(() => runTests([], stop, empty.seams))).value).toBe(1);
  expect(empty.ran).toEqual([]);
});

test('an interrupt during vitest stops it, waits for it, removes the pages and answers 130; the next run starts clean', async () => {
  const proc = new EventEmitter();
  const stop = ownInterrupt(proc);
  let pagesWhileRunning: string[] = [];
  let runnerExited = false;
  let pagesAtExit: string[] = [];
  const t = tree('interrupt', {
    suites: LAYOUTS,
    // The stand-in runner ends only some time after the abort, as a child that is being stopped does.
    vitest: (_files, signal) => new Promise<number>((res) => {
      pagesWhileRunning = fs.readdirSync(path.join(top, 'interrupt')).sort();
      signal.addEventListener('abort', () => { setTimeout(() => { runnerExited = true; pagesAtExit = fs.readdirSync(path.join(top, 'interrupt')).sort(); res(143); }, 30); });
      setTimeout(() => proc.emit('SIGTERM'), 10);
    }),
  });
  const r = await quiet(() => runTests(LAYOUTS, stop, t.seams));
  expect(pagesWhileRunning).toEqual(['zztable', 'zzwizard']);
  // The pages stayed until the runner had exited, then went.
  expect(runnerExited).toBe(true);
  expect(pagesAtExit).toEqual(['zztable', 'zzwizard']);
  expect(r.value).toBe(130);
  expect(stop.hit).toBe(true);
  expect(fs.readdirSync(t.pages)).toEqual([]);
  // Nothing new starts under a standing interrupt.
  expect((await quiet(() => runTests(LAYOUTS, stop, t.seams))).value).toBe(130);
  expect(t.ran.length).toBe(1);
  stop.release();
  expect(proc.listenerCount('SIGTERM') + proc.listenerCount('SIGINT')).toBe(0);
  // A clean retry: no leftover page refuses the start.
  const again = tree('interrupt', { suites: LAYOUTS, vitest: async () => 0 });
  expect((await quiet(() => runTests(LAYOUTS, ownInterrupt(new EventEmitter()), again.seams))).value).toBe(0);
});

test('one owner of the signals for both page-writing steps: main installs it before the tests and hands it to the specs', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'check-templates.ts'), 'utf8');
  expect(src).toContain('const stop = ownInterrupt();');
  expect(src).toContain('await runTests(layouts, stop)');
  expect(src).toContain('await runSpecs(agent, layouts, stop)');
  expect(src.match(/process\.on\(/g)).toBeNull();
  // The real runner is stopped through the same signal and waited for (lib.ts runTool).
  expect(src).toContain("{ NODE_ENV: 'test' }, { signal })");
});

test('one helper makes and removes the template pages for both steps (the page tests and --run\'s specs)', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'check-templates.ts'), 'utf8');
  // Only withTemplatePages makes a page folder (mkdir without `recursive`) and removes the folders it made.
  expect(src.match(/fs\.mkdirSync\(dir\);/g)?.length).toBe(1);
  expect(src.match(/for \(const d of made\.values\(\)\) fs\.rmSync\(d, \{ recursive: true, force: true \}\);/g)?.length).toBe(1);
  const specs = src.slice(src.indexOf('async function runSpecs('), src.indexOf('async function main('));
  expect(specs).toContain('return withTemplatePages(withSpec, ');
  expect(specs).toContain("}, REAL, '--run');");
  expect(specs).not.toContain('mkdirSync');
});
