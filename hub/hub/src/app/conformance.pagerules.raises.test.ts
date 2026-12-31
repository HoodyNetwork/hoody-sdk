import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished, vi } from 'vitest';

const rules = createRequire(import.meta.url)('../../scripts/lint/page-rules.cjs') as {
  main(args: string[]): void;
  checkRaises(file: string, baseline: string, root: string, page?: string): void;
};
const hub = join(import.meta.dirname, '../..');
const root = existsSync(join(hub, 'src/pages')) ? hub : process.env.HUB_PAGE_RULES_SOURCE || hub;
const lint = 'scripts/lint/page-rules.';
it('checks every agreed raise against its file', () => {
  rules.checkRaises(join(hub, lint + 'raises.json'), join(hub, lint + 'baseline.json'), root, process.env.HUB_CHECK_PAGE);
});

const a = 'src/pages/p/a.css', b = 'src/pages/p/b.css', c = 'src/pages/p/c.css';
const rule = 'page.ownLayout';
const raise = { path: a, rule, kind: 'gap', by: 1, reason: 'Fixed drawing', reader: 'Sam', date: '2026-12-28' };
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'page-count-'));
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const exit = process.exitCode;
  onTestFinished(() => {
    process.exitCode = exit;
    log.mockRestore();
    err.mockRestore();
    rmSync(dir, { recursive: true, force: true });
  });
  for (const folder of ['src/pages/p', 'scripts/lint']) mkdirSync(join(dir, folder), { recursive: true });
  const base = join(dir, lint + 'baseline.json'), raises = join(dir, lint + 'raises.json');
  const old = join(dir, 'old.json');
  const css = (file: string, n: number) => writeFileSync(join(dir, file), '.a{' + 'gap:1em;'.repeat(n) + '}');
  const list = (counts: Record<string, number>) => {
    const rows = { [rule]: Object.fromEntries(Object.entries(counts).map(([file, gap]) => [file, { gap }])) };
    const checksum = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
    writeFileSync(base, JSON.stringify({ ...rows, checksum }));
  };
  const run = (...args: string[]) => {
    process.exitCode = 0;
    log.mockClear();
    err.mockClear();
    try { rules.main(['--hub', dir, ...args]); }
    catch (error) { return { status: 1, output: String(error) }; }
    return { status: Number(process.exitCode), output: [...log.mock.calls, ...err.mock.calls].flat().join('\n') };
  };
  writeFileSync(join(dir, lint + 'exceptions.json'), '[]');
  writeFileSync(join(dir, lint + 'kit.baseline.json'), '{}');
  writeFileSync(raises, '[]');
  list({ [a]: 2 });
  writeFileSync(old, readFileSync(base));
  return { old, base, raises, css, list, run, dir };
}

it.each([2, 3])('rejects hand edits with %i actual sites', (n) => {
  const { css, base, run } = fixture();
  css(a, n);
  const edit = readFileSync(base, 'utf8').replace('"gap":2', '"gap":3');
  writeFileSync(base, edit);
  for (const args of [['--pages'], ['--page', 'p'], ['--files', a], ['--pages', '--lower']]) {
    expect(run(...args)).toMatchObject({ status: 1, output: expect.stringMatching(/changed by hand.*--lower.*--move.*raise/) });
  }
  expect(readFileSync(base, 'utf8')).toBe(edit);
});

it.each([
  ['reason', [{ ...raise, reason: ' ' }]], ['reader', [{ ...raise, reader: '' }]],
  ['date', [{ ...raise, date: '2027-02-29' }]], ['early date', [{ ...raise, date: '2026-12-27' }]],
  ['six files', Array.from({ length: 6 }, (_, i) => ({ ...raise, path: `src/pages/p/${i}.css` }))],
  ['duplicate', [raise, raise]], ['hint', [{ ...raise, rule: 'part.labelTwice' }]],
  ['fraction', [{ ...raise, by: 1.5 }]], ['missing file', [{ ...raise, path: b }]],
  ['unused', [raise]], ['partly used', [{ ...raise, by: 2 }]],
] as const)('rejects a raise with a problem in %s', (name, rows) => {
  const { css, raises, run } = fixture();
  css(a, name === 'unused' ? 2 : 3);
  writeFileSync(raises, JSON.stringify(rows));
  expect(run('--pages')).toMatchObject({ status: 1, output: expect.stringMatching(/raise/i) });
});

it('counts a fully used raise without writing it into the list', () => {
  const { css, raises, base, old, run } = fixture();
  css(a, 3);
  writeFileSync(raises, JSON.stringify([raise]));
  expect(run('--pages', '--lower')).toMatchObject({ status: 0, output: expect.stringMatching(/1 raise/) });
  expect(readFileSync(base)).toEqual(readFileSync(old));
});

it.each([['--pages'], [], ['--page', 'p'], ['--files', a]])('reports falls in scope %s', (...params) => {
  const { css, run } = fixture();
  css(a, 1);
  expect(run(...params.map(String))).toMatchObject({
    status: params.length > 1 ? 0 : 1, output: expect.stringMatching(/gap fell from 2 to 1.*--pages --lower/),
  });
});

it('lowers after a fall and compares the result', () => {
  const { css, run, old, base } = fixture();
  css(a, 1);
  expect(run('--pages', '--lower').status).toBe(0);
  expect(run('--pages').status).toBe(0);
  expect(run('--compare', old, base).status).toBe(0);
});
it.each([2, 3])('compares a signed list with %i sites', (n) => {
  const { run, list, old, base } = fixture();
  list({ [a]: n });
  const result = run('--compare', old, base);
  if (n === 3) expect(result.output).toMatch(/p.*gap.*2.*3/);
  expect(result.status).toBe(n === 3 ? 1 : 0);
});
it.each([[2, 0], [1, 1], [2, 1]])('moves to files with %i and %i sites', (x, y) => {
  const { css, run, base, old } = fixture();
  css(b, x);
  if (y) css(c, y);
  const result = run('--move', a, b, ...y ? [c] : []);
  if (x + y > 2) {
    expect(result).toMatchObject({ status: 1, output: expect.stringMatching(/gap.*2.*3/) });
    expect(readFileSync(base)).toEqual(readFileSync(old));
  } else {
    expect(result.status).toBe(0);
    expect(run('--pages').status).toBe(0);
    expect(run('--compare', old, base).status).toBe(0);
  }
});
it('joins two old files into one in two moves', () => {
  const { css, list, run } = fixture();
  list({ [a]: 2, [b]: 1 });
  css(c, 3);
  expect(run('--move', a, c).status).toBe(0);
  expect(run('--move', b, c).status).toBe(0);
  expect(run('--pages').status).toBe(0);
});

it('allows a legacy list only on the old side and never adds a raise to the stored number', () => {
  const { old, base, run, raises, css, dir, list } = fixture();
  writeFileSync(old, JSON.stringify({ [rule]: { [a]: { gap: 2 } } }));
  expect(run('--compare', old, base).status).toBe(0);
  expect(run('--compare', base, old).status).toBe(1);
  writeFileSync(raises, JSON.stringify([raise]));
  expect(run('--compare', old, base, '--raises', raises)).toMatchObject({ status: 0, output: expect.stringMatching(/1 raise\nNew raise: .*a\.css may have 1 more .*gap.*Sam/) });
  mkdirSync(join(dir, 'live/scripts/lint'), { recursive: true });
  writeFileSync(join(dir, 'live', lint + 'baseline.json'), readFileSync(old));
  list({ [a]: 3 });
  css(a, 4);
  for (const args of [['--compare', old, base, '--raises', raises], ['--against', join(dir, 'live')]]) {
    expect(run(...args)).toMatchObject({ status: 1, output: expect.stringMatching(/p.*gap.*2.*3/) });
  }
});
it('moves only the missing sites of an existing source and drops spare target counts', () => {
  const { run, css, list } = fixture();
  list({ [a]: 2, [b]: 2 });
  css(a, 1);
  css(b, 1);
  css(c, 1);
  expect(run('--move', a, b, c).status).toBe(0);
  expect(run('--pages').status).toBe(0);
});
it('takes six kinds of one file as one raise', () => {
  const { dir, raises, run } = fixture();
  const kinds = ['gap', 'padding', 'margin', 'font-size', 'inline-size', 'block-size'];
  writeFileSync(join(dir, a), '.a{gap:1em;gap:1em;' + kinds.map(k => k + ':1em').join(';') + '}');
  writeFileSync(raises, JSON.stringify(kinds.map(kind => ({ ...raise, kind }))));
  expect(run('--pages')).toMatchObject({ status: 0 });
});
it('keeps the list when a lower run ends red, so that the file can still be moved', () => {
  const { css, run, base, old } = fixture();
  css(b, 2);
  expect(run('--pages', '--lower')).toMatchObject({ status: 1, output: expect.stringMatching(/list was left as it is.*--move first/) });
  expect(readFileSync(base)).toEqual(readFileSync(old));
  expect(run('--move', a, b).status).toBe(0);
  expect(run('--pages').status).toBe(0);
});
it.each([[2, 0, 0], [3, 0, 1], [2, 2, 1]])('moves %i sites to another page with %i left behind', (there, left, status) => {
  const { css, run, dir, base, old } = fixture();
  const q = 'src/pages/q/a.css';
  mkdirSync(join(dir, 'src/pages/q'));
  css(q, there);
  if (left) css(a, left);
  expect(run('--move', a, q).status).toBe(status);
  if (status) { expect(readFileSync(base)).toEqual(readFileSync(old)); return; }
  expect(run('--pages').status).toBe(0);
  expect(run('--compare', old, base)).toMatchObject({ status: 0, output: expect.stringMatching(/From another page: 2 .*pages\/p to src\/pages\/q/) });
});
it('compares no page as moved while its old file is still listed, nor more than the file had', () => {
  const { list, run, old, base } = fixture();
  const q = 'src/pages/q/a.css';
  list({ [a]: 2, [b]: 2 });
  writeFileSync(old, readFileSync(base));
  list({ [a]: 1, [b]: 2, [q]: 1 });
  expect(run('--compare', old, base).status).toBe(1);
  list({ [b]: 2, [q]: 3 });
  expect(run('--compare', old, base).status).toBe(1);
  // The other file on the old page took it: it is spent.
  list({ [b]: 4, [q]: 2 });
  expect(run('--compare', old, base).status).toBe(1);
});
it('asks an exception for a reader and a date, and names each new one', () => {
  const { css, dir, run } = fixture();
  const file = join(dir, lint + 'exceptions.json');
  const row = { path: a, rule, reason: 'Drawn from data', reader: 'Sam', date: '2026-12-28' };
  css(a, 2);
  for (const bad of [{ ...row, reader: undefined }, { ...row, date: '2027-02-29' }, { ...row, reason: '' }]) {
    writeFileSync(file, JSON.stringify([bad]));
    expect(run('--page', 'p')).toMatchObject({ status: 1, output: expect.stringMatching(/reader.*date/) });
  }
  writeFileSync(file, JSON.stringify([row]));
  expect(run('--pages', '--lower')).toMatchObject({ status: 0, output: expect.stringMatching(/1 exception/) });
  mkdirSync(join(dir, 'live/scripts/lint'), { recursive: true });
  const live = join(dir, 'live', lint + 'baseline.json');
  writeFileSync(live, readFileSync(join(dir, 'old.json')));
  const named = { status: 0, output: expect.stringMatching(/New exception: .*a\.css.*Sam/) };
  expect(run('--compare', live, join(dir, lint + 'baseline.json'))).toMatchObject(named);
  expect(run('--against', join(dir, 'live'))).toMatchObject(named);
});
it('rejects a missing destination or an unchanged source without writing', () => {
  const { run, css, base, old } = fixture();
  css(a, 2);
  expect(run('--move', a, b).status).toBe(1);
  css(b, 1);
  expect(run('--move', a, b).status).toBe(1);
  expect(readFileSync(base)).toEqual(readFileSync(old));
});
