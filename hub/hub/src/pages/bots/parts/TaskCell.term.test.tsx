// Bots Work, Task cell in the terminal: what a task waits on ("Waiting to: …", a Bot needs the user) is on
// the title's line, never a second line a one-line row drops: a clock in the gutter (its label the whole sentence), and
// the sentence after the title, cut at the end with it. No "Waiting" tag: the State column says it. The clock takes the
// keyboard: named by the whole sentence, focused it shows that sentence however much of the line is cut.
import { expect, test } from 'bun:test';
import { drawTest } from '../../../term/prim/testing';
import { Box, FocusRoot } from '../../../term/prim';
import { focusedNode, semanticsOf } from '../../../term/prim/semantics';
import { useStrings } from '@kit';
import { delegateOf, type Delegate } from '../data';
import strings from '../strings.en.json';
import { taskCell } from './TaskCell';

/** The cell as the Work tab's cell callback draws it: with the page's translator. */
function TaskCell({ task }: { task: Delegate }) {
  const t = useStrings(strings);
  return taskCell(task, t);
}

const ON = 'Run a command that changes files in the shop repository';
const WAIT = `Waiting to: ${ON}`;
const draw = async (width: number, waiting?: string, title = 'Draft reply to a reader') => {
  const t = await drawTest(<FocusRoot><Box width={width} height={1} dir="row" clip><TaskCell task={{ sessionId: 's1', title, state: waiting ? 'waiting' : 'working', computerId: 'c1', model: 'm', waitingOn: waiting ?? null, startedAt: '2026-11-06T10:00:00Z' } as never} /></Box></FocusRoot>, { width: width + 4, height: 3 });
  const f = await t.settle();
  const sem = JSON.stringify(semanticsOf(t.renderer as never));
  t.renderer.destroy();
  return { line: f.split('\n')[0]!.slice(0, width).trimEnd(), sem };
};

test('waiting: clock, title and what it waits on, on one line; no "Waiting" tag beside the State column', async () => {
  const { line, sem } = await draw(200, ON);
  expect(line).toBe(`◷ Draft reply to a reader · ${WAIT}`);
  expect(sem).toContain(WAIT);
  const cut = await draw(40, ON);
  expect(cut.line).toMatch(/^\S+ Draft reply to a reader · Waiting.*…$/);
  expect(cut.line).not.toMatch(/ {2,}Waiting$/);
});

test('narrow: the title gives way, the clock stays (the waiting is never lost)', async () => {
  const { line, sem } = await draw(16, ON);
  expect(line).toMatch(/^\S+ Draft/);
  expect(line).toContain('…');
  expect(sem).toContain(WAIT);
});

test('a task that runs a workflow says which one and its step, after the title', async () => {
  const run = delegateOf({ session_id: 's1', title: 'Check', state: 'open', open_gates: [], current_step: { kind: 'tool', tool: 'run_workflow', since: new Date(Date.now() - 4 * 60_000).toISOString(), workflow: { name: 'nightly-check', run_id: 'r1', step_id: 'test-step', step_idx: 2, total_steps: 3 } } });
  const t = await drawTest(<FocusRoot><Box width={120} height={1} dir="row" clip><TaskCell task={run} /></Box></FocusRoot>, { width: 124, height: 3 });
  const line = (await t.settle()).split('\n')[0]!.trimEnd();
  t.renderer.destroy();
  expect(line).toContain('Check · Running nightly-check, step 2 of 3 · 4 min');
});

test('not waiting: the title alone, no mark', async () => {
  const { line } = await draw(40);
  expect(line).toBe('  Draft reply to a reader');
});

test('the clock is a control named by the whole sentence; focused, it shows the sentence the cut line hides', async () => {
  const t = await drawTest(<FocusRoot><Box width={40} dir="column"><Box width={40} height={1} dir="row" clip><TaskCell task={{ sessionId: 's1', title: 'Draft reply to a reader', state: 'waiting', computerId: 'c1', model: 'm', waitingOn: ON, startedAt: '2026-11-06T10:00:00Z' } as never} /></Box></Box></FocusRoot>, { width: 60, height: 8 });
  expect((await t.settle())).not.toContain('shop repository');
  t.mockInput.pressTab();
  const f = await t.settle();
  const r = t.renderer as unknown as { root: never; stdin: never };
  expect(focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name).toBe(WAIT);
  // The tip wraps inside its frame: read it without the frame and the line ends.
  expect(f.replace(/[│┌┐└┘─]/g, ' ').replace(/\s+/g, ' ')).toContain(WAIT);
  t.renderer.destroy();
});
