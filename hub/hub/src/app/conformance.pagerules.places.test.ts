// The page rules started from a folder without packages: they find the parsers through HUB_LINT_MODULES, or say that
// nothing was checked and end with an error. They never pass without having looked.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';

const script = join(import.meta.dirname, '../../scripts/lint/page-rules.cjs');
const packages = dirname(dirname(createRequire(import.meta.url).resolve('typescript/package.json')));

/** A copy of the script alone, as `<dir>/hub/scripts/lint/page-rules.cjs`, and a way to run it. */
function lone() {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'page-places-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const lint = join(dir, 'hub/scripts/lint');
  mkdirSync(lint, { recursive: true });
  copyFileSync(script, join(lint, 'page-rules.cjs'));
  const run = (modules: string | undefined, ...args: string[]) => {
    const { HUB_LINT_MODULES: _, ...env } = process.env;
    const r = spawnSync(process.execPath, [join(lint, 'page-rules.cjs'), ...args], { cwd: dir, encoding: 'utf8', env: modules === undefined ? env : { ...env, HUB_LINT_MODULES: modules } });
    return { status: r.status, output: r.stdout + r.stderr };
  };
  return { dir, lint, run };
}

it('says that nothing was checked when the parsers are missing', () => {
  const { dir, run } = lone();
  const none = run(undefined, '--pages');
  expect(none.status).toBe(2);
  expect(none.output).toMatch(/^Nothing was checked: .*HUB_LINT_MODULES/);
  // A folder with only one of the three is no better.
  mkdirSync(join(dir, 'some'));
  symlinkSync(join(packages, 'typescript'), join(dir, 'some/typescript'));
  expect(run(join(dir, 'some'), '--pages').status).toBe(2);
});

it('finds the parsers through HUB_LINT_MODULES, and stops at a folder without page files', () => {
  const { dir, run } = lone();
  // A half-copied tree: the folder is there, its files are not.
  mkdirSync(join(dir, 'empty/src/pages/home'), { recursive: true });
  // One page is empty beside one that has a file.
  mkdirSync(join(dir, 'half/src/pages/home'), { recursive: true });
  mkdirSync(join(dir, 'half/src/pages/keys'));
  writeFileSync(join(dir, 'half/src/pages/keys/view.tsx'), 'export const View = () => null;\n');
  // The last one names the packages from the current folder, as a person may type it.
  for (const [modules, ...args] of [
    [packages, '--pages'],
    [packages, '--pages', '--hub', join(dir, 'gone')],
    [packages, '--pages', '--hub', join(dir, 'empty')],
    [packages, '--pages', '--lower', '--hub', join(dir, 'empty')],
    [packages, '--table', '--page', 'home', '--hub', join(dir, 'half')],
    [relative(dir, packages), '--pages', '--hub', join(dir, 'empty')],
  ] as const) {
    const r = run(modules, ...args);
    expect(r.output).toContain('Nothing was checked: no page files in');
    expect(r.status).toBe(1);
  }
});

it('compares two lists without any parser', () => {
  const { lint, run } = lone();
  const list = join(lint, 'page-rules.baseline.json');
  copyFileSync(join(dirname(script), 'page-rules.baseline.json'), list);
  writeFileSync(join(lint, 'page-rules.exceptions.json'), readFileSync(join(dirname(script), 'page-rules.exceptions.json')));
  const r = run(undefined, '--compare', list, list);
  expect(r.output).not.toContain('Nothing was checked');
  expect(r.status).toBe(0);
});
