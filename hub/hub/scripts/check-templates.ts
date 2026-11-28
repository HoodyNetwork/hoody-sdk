// bun hub/scripts/check-templates.ts [--agent <name>] [--tests] [--run] [--write-anatomy-baseline]
// (--write-anatomy-baseline only lowers or drops rows of template-anatomy-baseline.json; it never records a new hit.)
// Keeps hub/templates/* compiling and lint-clean as the kit moves: each template is filled in as a
// probe page under hub/.check/<name>/tpl-<layout>/ and type-checked there, then removed. Lint and anatomy judge each
// filled file as the page file it becomes (template-probe.ts: src/pages/<zz-id>/<file>, never written there), so every
// page-scoped rule a scaffolded page meets applies, warnings included, and a manifest the anatomy ratchet would refuse
// (no screens) fails here.
// --tests (in a copy of the tree only, like --run) fills each template in as a page under src/pages/zz<layout>/ (the
// fixture loader and the page router only see pages there) and runs its page.test.ts through vitest: the templates'
// interaction tests are proved by a run, and a failing one fails the gate, as does a template with no page.test.ts.
// The pages are removed whatever happens (a SIGINT/SIGTERM stops vitest, waits for it, and goes through that cleanup).
// --run (for changes that touch templates/ or app/e2e-search.ts, in a copy of the tree only) then runs
// the templates' Playwright specs, so the search-proof inventory's templates/ rows are proved by a run, not only by the
// lint. Each template is filled in as a page under src/pages/zz<layout>/, the only
// place both the router's page glob and Playwright's testMatch see; the specs run on a dev server that serves every
// page; the gate checks the templates/ rows against that run through a fileMap (report file -> template spec), and
// every template the inventory holds rows for must be there. The pages this run made are removed whatever happens
// (finally; a SIGINT/SIGTERM stops Playwright, slot wait included, and goes through the same cleanup). An entry already at
// src/pages/zz<layout> is refused and never touched.
import fs from 'node:fs';
import path from 'node:path';
import { templatePageId, templateRowFiles } from '../src/app/search-proofs-run';
import { API_ROOT, HUB, agentName, pageDir, parseArgs, playwrightReport, runPlaywright, runTool, searchProofGate, startDevServer, workDir } from './lib';
import { BASELINE_FILE, MANIFEST_RULES, anatomyDebt, anatomyHits, lintAsPages, probeFiles, readBaseline, shrunkBaseline } from './template-probe';

/** Copies one template into dir with its id and title filled in (the same fill as hub:new-page, title "Probe"). */
function fill(layout: string, dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, text] of Object.entries(probeFiles(layout))) fs.writeFileSync(path.join(dir, f), text);
}

async function checkStatic(agent: string, layouts: readonly string[], writeBaseline = false): Promise<number> {
  const base = path.join(HUB, '.check', agent);
  const dirs: string[] = [];
  for (const t of layouts) {
    const dir = path.join(base, `tpl-${t.slice(5)}`);
    fill(t, dir);
    dirs.push(dir);
  }
  const tsconfig = path.join(base, 'tsconfig.templates.json');
  fs.writeFileSync(tsconfig, JSON.stringify({ extends: path.join(HUB, 'tsconfig.json'), include: [...dirs, path.join(HUB, 'src', 'app', 'env.d.ts')] }, null, 2));
  try {
    const tsc = await runTool('tsc', ['-p', tsconfig, '--noEmit']);
    const probes = Object.fromEntries(layouts.map((t) => [t, probeFiles(t)]));
    const lint = await lintAsPages(probes);
    const hits = anatomyHits(probes);
    const anatomy = hits.filter((h) => MANIFEST_RULES.includes(h.rule)).map((h) => h.line);
    // Every other hit is judged against the shrink-only baseline: a new one fails, a fixed one asks for the row lowered.
    // --write-anatomy-baseline lowers and drops rows from this run and nothing else (shrunkBaseline, read against the
    // record as it was): a hit above its row is still judged below, against the record written.
    if (writeBaseline) fs.writeFileSync(BASELINE_FILE, JSON.stringify(shrunkBaseline(readBaseline(), anatomyDebt(hits, {}).counts), null, 2) + '\n');
    const debt = anatomyDebt(hits, readBaseline());
    for (const l of [...lint, ...anatomy, ...debt.grew.map((g) => `new layout debt: ${g}`), ...debt.stale.map((s) => `stale baseline row: ${s}`)]) console.log(`  ${l}`);
    const debtBad = debt.grew.length + debt.stale.length;
    console.log(`templates: tsc ${tsc === 0 ? 'ok' : 'FAIL'}, eslint as pages ${lint.length ? `FAIL (${lint.length})` : 'ok'}, manifest anatomy ${anatomy.length ? `FAIL (${anatomy.length})` : 'ok'}, layout debt ${debtBad ? `FAIL (${debt.grew.length} grew, ${debt.stale.length} stale)` : 'at its baseline'} (${layouts.join(', ')})`);
    return tsc || lint.length || anatomy.length || debtBad ? 1 : 0;
  } finally {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    fs.rmSync(tsconfig, { force: true });
  }
}

/** A SIGINT/SIGTERM during the gate, owned for the whole run (the page-test step and the spec step alike): the signal
 *  never exits mid-run. It is remembered (`hit`), `signal` aborts so a running tool is stopped and waited for, no new
 *  step starts, and the run goes through its own cleanup (the pages it made removed) before the exit. */
export interface Interrupt { readonly signal: AbortSignal; readonly hit: boolean; release(): void }
export function ownInterrupt(proc: { on(e: 'SIGINT' | 'SIGTERM', cb: () => void): unknown; off(e: 'SIGINT' | 'SIGTERM', cb: () => void): unknown } = process): Interrupt {
  const abort = new AbortController();
  const onSignal = (): void => { abort.abort(); };
  proc.on('SIGINT', onSignal);
  proc.on('SIGTERM', onSignal);
  return {
    signal: abort.signal,
    get hit() { return abort.signal.aborted; },
    release: () => { proc.off('SIGINT', onSignal); proc.off('SIGTERM', onSignal); },
  };
}

/** What the page-test step reaches the tree and vitest through (a test gives its own: a throwaway pages folder and a
 *  stand-in runner; terminal tests may not spawn). */
export interface TestSeams {
  /** Whether the template has its interaction suite (templates/<layout>/page.test.ts). */
  hasTest(layout: string): boolean;
  pageDir(id: string): string;
  fill(layout: string, dir: string): void;
  /** Runs vitest on exactly `files` (never empty); settles only once the runner has exited, also after an abort. */
  vitest(files: readonly string[], signal: AbortSignal): Promise<number>;
}
const REAL: TestSeams = {
  hasTest: (t) => fs.existsSync(path.join(HUB, 'templates', t, 'page.test.ts')),
  pageDir,
  fill,
  vitest: (files, signal) => runTool('vitest', ['run', '--maxWorkers=4', '--config', path.relative(API_ROOT, path.join(HUB, 'vite.config.mts')), '--configLoader', 'runner', ...files.map((f) => path.relative(API_ROOT, f))], { NODE_ENV: 'test' }, { signal }),
};

/** Fills each template in as its page under src/pages (refusing an entry already there, never touching it), runs `fn`
 *  on the pages made, and removes them whatever happens. The one place both page-writing steps (the page tests and
 *  --run's specs) make and remove their pages: only the folders this run made, recorded once made, are removed; mkdir
 *  without `recursive` fails on any entry already there (a page, another run's page, a dangling symlink), and then
 *  nothing of it is touched. `who` names the step in the refusal. */
async function withTemplatePages(layouts: readonly string[], fn: (dirs: ReadonlyMap<string, string>) => Promise<number>, seams: Pick<TestSeams, 'pageDir' | 'fill'> = REAL, who = 'the gate'): Promise<number> {
  const made = new Map<string, string>();
  try {
    for (const t of layouts) {
      const dir = seams.pageDir(templatePageId(t));
      try {
        fs.mkdirSync(dir);
      } catch (e) {
        console.error(`templates: cannot make ${path.relative(HUB, dir)} (${(e as NodeJS.ErrnoException).code ?? (e as Error).message}); ${who} never writes into a page it did not make`);
        return 2;
      }
      made.set(t, dir);
      seams.fill(t, dir);
    }
    return await fn(made);
  } finally {
    for (const d of made.values()) fs.rmSync(d, { recursive: true, force: true });
  }
}

/**
 * The templates' page.test.ts files, run by vitest on the filled-in pages: 0 only when every one passes.
 * EVERY selected template must have its suite: a deleted or renamed page.test.ts fails here, before vitest starts
 * (a template silently left out would pass on the others, and with no file at all vitest would be given no file
 * filter and run something else). An interrupt (`stop`) stops vitest, waits for it, removes the pages and answers 130.
 */
export async function runTests(layouts: readonly string[], stop: Interrupt, seams: TestSeams = REAL): Promise<number> {
  const missing = layouts.filter((t) => !seams.hasTest(t));
  if (missing.length || layouts.length === 0) {
    for (const t of missing) console.error(`templates: templates/${t}/page.test.ts is not there to run (every template has its interaction suite)`);
    if (layouts.length === 0) console.error('templates: no template to test');
    return 1;
  }
  if (stop.hit) return 130;
  return withTemplatePages(layouts, async (dirs) => {
    if (stop.hit) return 130;
    const code = await seams.vitest([...dirs.values()].map((d) => path.join(d, 'page.test.ts')), stop.signal);
    if (stop.hit) return 130;
    console.log(`templates: page tests ${code === 0 ? 'ok' : 'FAIL'} (${layouts.join(', ')})`);
    return code;
  }, seams);
}

async function runSpecs(agent: string, layouts: readonly string[], stop: Interrupt): Promise<number> {
  const withSpec = layouts.filter((t) => fs.existsSync(path.join(HUB, 'templates', t, 'page.spec.ts')));
  // Every template the inventory holds rows for must run: a deleted or renamed spec is red, never a
  // row skipped as out of scope.
  const required = templateRowFiles();
  const missing = required.filter((f) => !withSpec.some((t) => f === `templates/${t}/page.spec.ts`));
  if (missing.length) {
    for (const f of missing) console.error(`templates: ${f} holds search proof rows but is not there to run`);
    return 1;
  }
  // A signal never exits mid-run (ownInterrupt, shared with the page-test step): it is remembered, no new step starts,
  // a running Playwright is stopped, its slot wait included (runPlaywright's signal stops every process of that run,
  // browsers included, and settles when none is left), and the run goes through its own cleanup (the dev server
  // stopped, the pages removed) before the exit.
  // The pages are made, and removed whatever happens, by withTemplatePages.
  return withTemplatePages(withSpec, async (dirs) => {
    const fileMap: Record<string, string> = {};
    for (const [t, dir] of dirs) fileMap[path.relative(HUB, path.join(dir, 'page.spec.ts'))] = `templates/${t}/page.spec.ts`;
    if (stop.hit) return 130;
    const server = await startDevServer({ page: '*', agent });
    const out = path.join(workDir(agent), 'playwright-templates');
    const report = playwrightReport(out);
    let code: number;
    try {
      code = stop.hit
        ? 130
        : await runPlaywright(['test', '--config', path.join(HUB, 'playwright.config.ts'), ...Object.keys(fileMap).map((f) => path.relative(API_ROOT, path.join(HUB, f)))], {
            HUB_BASE_URL: server.url,
            HUB_PAGE: '*',
            HUB_PW_OUT: out,
            HUB_PW_REPORT: report,
          }, { signal: stop.signal });
    } finally {
      await server.stop();
    }
    try {
      if (stop.hit) return 130;
      const gate = searchProofGate(report, [...new Set([...required, ...Object.values(fileMap)])], undefined, fileMap);
      console.log(`templates: specs ${code === 0 ? 'ok' : 'FAIL'}, search proofs ${gate === 0 ? 'ok' : 'FAIL'} (${withSpec.join(', ')})`);
      return gate || code;
    } finally {
      fs.rmSync(report, { force: true });
    }
  }, REAL, '--run');
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const agent = agentName(args);
  const layouts = fs.readdirSync(path.join(HUB, 'templates')).filter((d) => d.startsWith('page-'));
  const lint = await checkStatic(agent, layouts, args['write-anatomy-baseline'] === true);
  if (lint) return lint;
  if (args.tests !== true && args.run !== true) return 0;
  // One owner of SIGINT/SIGTERM for both steps that write pages into src/pages.
  const stop = ownInterrupt();
  try {
    const tests = await runTests(layouts, stop);
    if (tests || stop.hit) return tests || 130;
    return args.run === true ? await runSpecs(agent, layouts, stop) : 0;
  } finally {
    stop.release();
  }
}

if (import.meta.main) {
  main()
    .then((c) => process.exit(c))
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
