// Programs in the terminal: the failed states' header, the first focus, and the notes of a press.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A list that could not be read (failed, private, older version) has no Launch an app in its header, and the computer's name there is a link | 'state header' |
// | 2 | Older version: How to update has the focus when the page opens, so Enter opens it | 'state header' |
// | 3 | A Start that failed says the program could not start, never "was stopped but did not start again" (a restart's words) | 'failed start' |
// | 4 | A press under way names itself in the inspector ("Stopping web…"); a row keeps the short words | 'working' |
// | 5 | The problem line of a program has its own Logs button | 'logs' |
// | 6 | The system-range and receipt-done states answer the sandbox reads: no row says the sandbox could not be read | 'fixtures' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { FocusRoot } from '../../term/prim';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { OpNote } from './parts/OpNote';
import type { Op } from './parts/ops';
import strings from './strings.en.json';
import sb from './sandbox/strings.en.json';

let s: PageSession | null = null;
let t: TestTerm | null = null;
afterEach(() => { s?.close(); s = null; t?.renderer.destroy(); t = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const named = (k: keyof typeof strings, name: string) => strings[k].replace('{{name}}', name);

for (const fx of ['error', 'private', 'old'] as const) {
  test(`state header: ${fx}`, async () => {
    s = await renderPage({ page: 'programs', fx, cols: 80, rows: 24 });
    const f = await s.settle();
    expect(f).not.toContain(strings.runApp);
    expect(queryAllByRole(tree(), 'link', { name: 'atlas' }).length, f).toBe(1);
    if (fx === 'old') expect(focusedNode(tree())?.name, f).toBe(strings['st.oldGuide']);
  }, 240_000);
}

const note = async (op: Partial<Op>, compact = false): Promise<string> => {
  t = await drawTest(<FocusRoot><OpNote op={{ port: null, ...op } as Op} name="web" compact={compact} onCheck={() => undefined} onDismiss={async () => false} /></FocusRoot>, { width: 100, height: 8 });
  return t.settle();
};

test('failed start', async () => {
  const start = await note({ act: 'start', status: 'failed', code: 'START_FAILED' });
  expect(start).toContain(named('problem.start', 'web'));
  expect(start).not.toContain('was stopped');
  t!.renderer.destroy(); t = null;
  const restart = await note({ act: 'restart', status: 'failed', code: 'START_FAILED' });
  expect(restart).toContain(named('op.f.START_FAILED', 'web'));
}, 120_000);

test('working', async () => {
  const stop = await note({ act: 'stop', status: 'working' });
  expect(stop).toContain(named('op.w.stop', 'web'));
  expect(stop).not.toContain(strings['op.working']);
  t!.renderer.destroy(); t = null;
  const row = await note({ act: 'stop', status: 'working' }, true);
  expect(row).toContain(strings['op.working']);
  t!.renderer.destroy(); t = null;
  // A press on one port: the program's other ports keep running, so the note does not name the whole program.
  const port = await note({ act: 'stop', status: 'working', port: 8001 });
  expect(port).toContain(strings['op.working']);
  expect(port).not.toContain(named('op.w.stop', 'web'));
}, 120_000);

test('logs', async () => {
  s = await renderPage({ page: 'programs', path: '/programs?sel=prog%3A3', cols: 80, rows: 24 });
  const f = await s.settle();
  const line = f.split('\n').find((l) => l.includes(named('problem.start', 'worker'))) ?? '';
  expect(line, f).toContain(strings['action.logs']);
  expect(queryAllByRole(tree(), 'button', { name: strings['action.logs'] }).length).toBeGreaterThan(0);
}, 240_000);

for (const fx of ['system-range', 'receipt-done', 'press-proved', 'receipt-failed'] as const) {
  test(`fixtures: ${fx}`, async () => {
    // Wide enough for the table's Sandbox column, which shows every program's sandbox state.
    s = await renderPage({ page: 'programs', fx, cols: 200, rows: 50 });
    const f = await s.settle();
    expect(f).toContain('nightly-sync');
    expect(f).toContain(sb['sb.col']);
    expect(f).not.toContain(sb['sb.chip.unread']);
    expect(f).not.toContain(sb['sb.chip.noAnswer']);
    // Settled, with the answers the page's default world gives: not a column of "Checking…".
    expect(f.split('\n').find((l) => /! worker\b/.test(l)), f).toContain(sb['sb.chip.problem']);
    expect(f.split('\n').find((l) => /\bdocs-preview\b/.test(l)), f).toContain(sb['sb.chip.draining']);
  }, 240_000);
}
