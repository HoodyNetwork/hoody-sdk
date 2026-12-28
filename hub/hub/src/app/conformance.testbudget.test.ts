// @vitest-environment node
// The tests may not grow dearer unseen: drawn tests take about three quarters of a complete run's time. Per folder three
// counts may only fall (conformance/testBudget.ts): test files that draw, waits of a fixed length, limits in
// milliseconds. A drawn file that gives its reason in a line `// drawn: …` is not counted.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { judge, lowerOnDisk, readTable, strict } from './conformance/ratchet';
import { BUDGET_FIX, BUDGET_RULES, budgetCounts, folderOf, REASON_LENGTH, reasonOf, type BudgetRule } from './conformance/testBudget';

const SRC = join(import.meta.dirname, '..');
const TABLE = join(import.meta.dirname, 'conformance', 'testbudget.allow.json');
/** Every unit and terminal test but this one, whose own examples would count. */
const tests = Object.fromEntries(
  readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((f) => f.split(sep).join('/'))
    .filter((f) => /\.test\.tsx?$/.test(f) && f !== 'app/conformance.testbudget.test.ts')
    .map((f) => [f, readFileSync(join(SRC, f), 'utf8')]),
);

describe('test budget', () => {
  const { counts, files } = budgetCounts(tests);
  const rows = readTable(TABLE);
  const where = (rule: string, folder: string) =>
    `\n      ${BUDGET_FIX[rule as BudgetRule]}\n      the folder's files that count (yours is among them): ${Object.keys(files[rule] ?? {}).filter((f) => folderOf(f) === folder).join(', ')}`;
  const verdict = judge(counts, rows, where);

  it('the scan sees the tests', () => {
    expect(Object.keys(tests).length).toBeGreaterThan(5000);
    expect(Object.keys(files.drawnFiles ?? {}).length).toBeGreaterThan(1000);
  });
  it('no folder has more drawn test files, fixed waits or limits in milliseconds than its row', () => {
    expect(verdict.grew, 'rows in hub/src/app/conformance/testbudget.allow.json never rise').toEqual([]);
  });
  it('the table holds every rule and no other', () => expect(Object.keys(rows).sort()).toEqual([...BUDGET_RULES].sort()));
  it('a reason is a sentence, not a word', () => {
    expect(Object.entries(tests).filter(([, text]) => (reasonOf(text)?.length ?? REASON_LENGTH) < REASON_LENGTH).map(([f]) => f)).toEqual([]);
  });
  it.runIf(strict() || process.env.HUB_RATCHET_LOWER === '1')('no row is stale (integration gate)', () => {
    if (lowerOnDisk(TABLE, counts, rows)) return;
    expect(verdict.stale).toEqual([]);
  });
});

describe('test budget: what counts', () => {
  const NONE = { drawnFiles: {}, fixedWaits: {}, clockLimits: {} };
  const one = (text: string) => budgetCounts({ 'pages/x/a.test.tsx': text }).counts;
  it.each([
    ["renderPage('/x');", { drawnFiles: { 'pages/x': 1 } }],
    ['render(<A />); render(<B />);', { drawnFiles: { 'pages/x': 1 } }],
    ['const m = mountPage<Props>(x);', { drawnFiles: { 'pages/x': 1 } }],
    ['await sleep(300); await new Promise((r) => setTimeout(r, 1_000));', { fixedWaits: { 'pages/x': 2 } }],
    ['expect(performance.now() - t0).toBeLessThan(200);', { clockLimits: { 'pages/x': 1 } }],
    ['await sleep(0); await new Promise((r) => setTimeout(r, 0)); await wait(20);', {}],
    ['expect(rows.length).toBeLessThan(200); rerender(<A />);', {}],
    ['t = await drawTest(() => <A />, { width: 80 });', { drawnFiles: { 'pages/x': 1 } }],
    ["expect(mountPathOk('/srv')).toBe(true); mountsOf(rows);", {}], // a folder of a computer, not a drawing
    ["await Promise.race([p, new Promise((r) => setTimeout(() => r('waited'), 150))]);", { fixedWaits: { 'pages/x': 1 } }],
    ['const pause = (ms = 300) => new Promise((r) => setTimeout(r, ms));\nawait pause(); await pause(); await pause(10);', { fixedWaits: { 'pages/x': 2 } }],
    ['const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });\nawait wait(5000);', {}],
    ['async function settle(n = 600) { for (let i = 0; i < n; i++) await Promise.resolve(); }\nawait settle();', {}],
    ['expect(Date.now() - seenAt()).toBeLessThan(60_000); expect(Date.parse(at) - Date.now()).toBeLessThanOrEqual(0);', {}],
  ])('%s', (text, want) => expect(one(text)).toEqual({ ...NONE, ...want }));
  it('a drawn file with a reason is not counted, its waits are; a word is no reason', () => {
    const text = "renderPage('/x'); await sleep(300);";
    expect(one(`// drawn: the focus ring of the first field is only known to the browser's own tree\n${text}`)).toEqual({ ...NONE, fixedWaits: { 'pages/x': 1 } });
    expect(one(`// drawn: needed\n${text}`)).toEqual({ ...NONE, drawnFiles: { 'pages/x': 1 }, fixedWaits: { 'pages/x': 1 } });
  });
  it('a page counts for itself, everything else for its first folder', () => {
    expect(['pages/bots/parts/a.test.ts', 'kit/data/b.test.ts', 'shell/c.test.tsx', 'pages/plainwords.test.ts'].map(folderOf)).toEqual(['pages/bots', 'kit', 'shell', 'pages']);
  });
});
