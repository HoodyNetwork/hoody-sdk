// A page drawn in parts is judged like a page drawn whole (goldens-parts.ts, goldens.ts judgePage), and a part that is
// missing never reads as a green page. Nothing is drawn here: the cases are records, as a part's file holds them.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { judgePage, pageRunCommand } from './goldens';
import { casesOfPart, joinParts, parsePart, type CaseSeen, type PageDrawn, type SeenProblem } from './goldens-parts';

const TMP = path.join(import.meta.dir, '..', '..', '.term-cache', 'tmp', `goldens-parts-${process.pid}`);
const dir = path.join(TMP, 'demo');
const allow = path.join(dir, 'allowance.json');
const EMPTY = { crashes: [], placeholders: [], holes: [], traps: [], domRefused: [], domUnsupported: [], consoleErrors: [], tableFaults: [] };
const NAMES = ['default', 'empty', 'error', 'shot-open', 'shot-link', 'shot-last'];
const STATES = 3;
const all = NAMES.map((name, i) => ({ name, ...(i < STATES ? { state: true as const } : {}) }));
const filesOf = (name: string): string[] => [`${name}.80x24.txt`, `${name}.120x40.txt`];

const seen = (at: number, more: Partial<CaseSeen> = {}): CaseSeen => {
  const name = more.name ?? NAMES[at]!;
  return { at, name, ...(at < STATES ? { state: true } : {}), frames: 2, changed: 0, problems: [], lists: EMPTY, untranslatable: [], tableHits: [], waitHits: [], waitJudged: false, layout: {}, timing: { boot: 1, mount: 1, settle: 1, settleFrames: 1 }, files: filesOf(name), unstored: {}, stateFrames: at < STATES ? { '80x24': name, '120x40': name } : {}, ...more };
};
/** The page in `n` parts, as `n` processes would return it; `change` plants a fault in what one case showed. */
const drawn = (n: number, change: Record<number, Partial<CaseSeen>> = {}, extra: CaseSeen[] = []): PageDrawn[] =>
  Array.from({ length: n }, (_, i) => ({ page: 'demo', part: { k: i + 1, n }, all, head: [], skipped: {}, closure: [`src/${i}.ts`], ms: 10,
    cases: [...casesOfPart(NAMES, { k: i + 1, n }).map(({ at }) => seen(at, change[at])), ...extra.filter((c) => c.at % n === i)] }));
const problem = (rule: string, message: string, once?: string): SeenProblem => ({ file: 'x', rule, message, fix: 'f', ...(once ? { once } : {}) });
const judged = async (parts: PageDrawn[]) => (await judgePage('demo', parts, { update: false, dir })).problems.map((p) => `${p.rule}: ${p.message}`);

beforeEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const n of NAMES) for (const f of filesOf(n)) fs.writeFileSync(path.join(dir, f), 'frame\n');
  fs.writeFileSync(allow, JSON.stringify({ ...EMPTY, untranslatable: 0 }));
});
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

test('a part is k of n, and every case is in exactly one part', () => {
  expect(parsePart('2/9')).toEqual({ k: 2, n: 9 });
  for (const bad of ['', '0/9', '10/9', '2/0', '2', '2/9/1', 'a/b', '-1/3', '1.5/3']) expect(parsePart(bad)).toBeNull();
  for (const n of [1, 2, 4, 9]) {
    const got = Array.from({ length: n }, (_, i) => casesOfPart(NAMES, { k: i + 1, n })).flat();
    expect(got.map((x) => x.at).sort((a, b) => a - b)).toEqual(NAMES.map((_, i) => i));
  }
  expect(casesOfPart(NAMES).length).toBe(NAMES.length);
  expect(pageRunCommand('bots', { part: { k: 2, n: 9 } }).slice(-4)).toEqual(['--page', 'bots', '--part', '2/9']);
});

test('all parts there: green, whatever their number and order', async () => {
  for (const n of [1, 2, 4, 9]) expect(await judged(drawn(n).reverse())).toEqual([]);
});

test('a fault gives the same verdict whole and in parts', async () => {
  const faults: Record<number, Partial<CaseSeen>> = {
    1: { changed: 1, problems: [problem('golden', 'frame changed'), problem('layout-cut', 'the bar, first at empty', 'cut|bar')] },
    2: { stateFrames: { '80x24': 'default', '120x40': 'default' } },
    3: { crash: 'threw: no', files: filesOf('shot-open') },
    4: { problems: [problem('layout-cut', 'the bar, again at shot-link', 'cut|bar')], lists: { ...EMPTY, consoleErrors: ['bad key'] }, untranslatable: ['a'] },
    5: { tableHits: [{ cols: 80, rows: 24, kind: 'table-cut', case: 'shot-last', path: 'p', detail: 'd' }], waitHits: [{ case: 'shot-last', text: 'Ready', file: 'x', size: '80x24' }] },
  };
  fs.writeFileSync(path.join(dir, 'gone.80x24.txt'), 'frame\n');
  const whole = await judged(drawn(1, faults));
  expect(whole.map((x) => x.split(':')[0]).sort()).toEqual(['golden', 'golden-stale', 'layout-cut', 'new-consoleErrors', 'new-crashes', 'shot-wait-text', 'state-same-as-default', 'table-cut', 'untranslatable-grew']);
  // The repeated layout fault is named once, at the page's first case that has it.
  expect(whole.filter((x) => x.includes('the bar'))).toEqual(['layout-cut: the bar, first at empty']);
  for (const n of [2, 3, 5, 9]) expect(await judged(drawn(n, faults).reverse())).toEqual(whole);
});

test('a listed row that no longer happens is stale, once the whole page was drawn', async () => {
  fs.writeFileSync(allow, JSON.stringify({ ...EMPTY, tableFaults: ['80x24|table-cut'], sameAsDefault: ['empty'], untranslatable: 0 }));
  const rules = async (parts: PageDrawn[]) => (await judged(parts)).map((x) => x.split(':')[0]).sort();
  expect(await rules(drawn(3))).toEqual(['same-as-default-stale', 'table-allowance-stale']);
  expect(await rules(drawn(3).slice(1))).toEqual(['golden-parts']);
});

test('a part that is missing, doubled or of another tree is red, and nothing is dropped on its word', async () => {
  const [a, b, c] = drawn(3) as [PageDrawn, PageDrawn, PageDrawn];
  expect((await judged([a, c]))[0]).toContain('2 of 6 cases were drawn by no part: empty, shot-link');
  expect((await judged([a, b, b, c]))[0]).toContain('drawn by more than one part: empty, shot-link');
  expect((await judged([a, b, { ...c, all: all.slice(1) }]))[0]).toContain('do not name the same cases');
  expect((await judged([a, b, { ...c, page: 'mail' }]))[0]).toContain('a part is of another page');
  expect((await judged([])).length).toBeGreaterThan(0);
  const before = fs.readFileSync(allow, 'utf8');
  fs.writeFileSync(path.join(dir, 'gone.80x24.txt'), 'frame\n');
  const r = await judgePage('demo', [a, c], { update: true, dir });
  expect(r.problems.map((p) => p.rule)).toContain('golden-parts');
  expect(fs.existsSync(path.join(dir, 'gone.80x24.txt'))).toBe(true);
  expect(fs.readFileSync(allow, 'utf8')).toBe(before);
  // With every part there, --update removes the frame no case draws.
  expect((await judgePage('demo', [a, b, c], { update: true, dir })).problems).toEqual([]);
  expect(fs.existsSync(path.join(dir, 'gone.80x24.txt'))).toBe(false);
});

test('the page keeps one -no-origin case, that of its first hand-off', async () => {
  const again = (at: number, more: Partial<CaseSeen> = {}): CaseSeen => seen(at, { name: `${NAMES[at]!}-no-origin`, noOrigin: true, stateFrames: {}, ...more });
  // Parts 2 and 3 each saw a first hand-off of their own: case 4 is later on the page than case 2.
  const parts = drawn(3, {}, [again(4, { problems: [problem('golden-missing', 'no golden for shot-link-no-origin')] }), again(2)]);
  parts[1]!.skipped = { 'shot-link-no-origin': 'no target' };
  const joined = joinParts('demo', parts, 'x');
  expect(joined.drawn.map((c) => c.name)).toEqual([...NAMES, 'error-no-origin']);
  expect(joined.skipped).toEqual({});
  for (const f of filesOf('error-no-origin')) fs.writeFileSync(path.join(dir, f), 'frame\n');
  expect(await judged(parts)).toEqual([]);
  // The stored frames of a hand-off case that is not the page's first are stale, as in a whole run.
  for (const f of filesOf('shot-link-no-origin')) fs.writeFileSync(path.join(dir, f), 'frame\n');
  expect((await judged(parts)).map((x) => x.split(':')[0])).toEqual(['golden-stale', 'golden-stale']);
});
