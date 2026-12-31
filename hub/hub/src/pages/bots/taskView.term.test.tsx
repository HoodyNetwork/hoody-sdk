// Terminal: a Bot's open task shows its conversation, with the approval it waits on, and it is answered right there (TaskView; the
// web's twin is tasks.open.spec.ts). The window was empty between the facts and the buttons: a person sent there by
// "1 task needs an answer" found nothing to answer.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, getByRole, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { withGateArm } from '../../kit/agent/gateArm';
import K from '../../kit/agent/Conversation.strings.en.json';
import S from './strings.en.json';

let s: PageSession | null = null;
let restore: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; restore?.(); restore = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = async (task: string, cols: number, rows: number): Promise<string> => {
  restore = withGateArm(0);
  s = await renderPage({ page: 'bots', fx: 'tasksLive', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=work&wsel=${task}`, cols, rows });
  return s.settle();
};
/** What the window itself shows: the Bot's page behind it has a card and a task list of its own. */
const windowOf = (title: string): SemNode => getByRole(tree(), 'dialog', { name: title });
const linesOf = (frame: string, w: SemNode): string => {
  const [x, y, width, height] = w.box;
  return frame.split('\n').slice(y, y + height).map((l) => [...l].slice(x, x + width).join('')).join('\n');
};
const ALLOW = /^Allow once/;

for (const [cols, rows] of [[80, 24], [100, 40], [120, 40], [200, 60]] as const) {
  test(`${cols}x${rows}: a waiting task shows its facts, its conversation and the whole approval, without a scroll`, async () => {
    const f = await open('s-wait', cols, rows);
    const text = linesOf(f, windowOf('Deploy the staging site'));
    expect(text).toContain(S['task.view.factRunsOn']);
    expect(text).toContain('Ready to deploy the staging site.');
    expect(text).toContain('./deploy.sh staging');
    expect(text).toContain('Allow once');
    expect(text).toContain('Deny');
    // The window's own buttons stay under it.
    expect(text).toContain(S['task.message']);
    expect(s!.failures).toEqual([]);
  }, 240_000);
}

test('80x24: Tab reaches Allow once in the window, and the answer is taken there', async () => {
  await open('s-wait', 80, 24);
  const w = (): SemNode => windowOf('Deploy the staging site');
  expect(queryAllByRole([w()], 'button', { name: ALLOW })).toHaveLength(1);
  for (let i = 0; i < 40 && !ALLOW.test(focusedNode([w()])?.name ?? ''); i++) await s!.keys.press('tab');
  expect(focusedNode([w()])?.name).toMatch(ALLOW);
  await s!.keys.press('return');
  const f = await s!.settle();
  expect(queryAllByRole([w()], 'button', { name: ALLOW })).toHaveLength(0);
  expect(linesOf(f, w())).toContain(K['agent.d.once']);
  expect(s!.failures).toEqual([]);
}, 240_000);

test('80x24: a task that waits for nothing shows its report and the end of its conversation; what came before is a page up', async () => {
  let f = await open('s-old', 80, 24);
  const text = (): string => linesOf(f, windowOf('Plan the backup job'));
  expect(text()).toContain('the backup job runs every night at 02:00');
  expect(text()).toContain(S['task.message']);
  expect(text()).toContain('This conversation got too long');
  expect(text()).toContain('Open AI models');
  expect(text()).not.toContain('context_overflow');
  for (let i = 0; i < 6 && !text().includes('Run it once now'); i++) { await s!.keys.press('pageup'); f = await s!.settle(); }
  expect(text()).toContain('Run it once now');
}, 240_000);
