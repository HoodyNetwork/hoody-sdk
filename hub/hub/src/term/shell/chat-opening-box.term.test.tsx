// Terminal: an agent's chat opened has the keyboard in its message box, so what is typed goes into it (pages/ai/parts/openingFocus.term.ts).
// While a request of it waits it does not, and typed words decide nothing.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { FakeAgent } from '../../ask/fake';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const inBox = (): boolean => { const n = focusedNode(tree()); return n?.role === 'textbox' && /^Message /.test(n.name); };
const chat = (sid: string): string => `/ai/c/${sid}?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1`;

/** The chat by its address, read, and the opening's own delay (80 ms) let pass. */
async function open(sid: string, cols: number, rows: number): Promise<void> {
  s = await renderPage({ page: 'ai', path: chat(sid), cols, rows, settleMs: 5000 });
  await s.settle();
  await new Promise((r) => setTimeout(r, 300));
  await s.settle();
}

for (const [cols, rows] of [[80, 24], [120, 40], [200, 60]] as const) {
  test(`the keyboard starts in the message box, and Tab leaves it for good, ${cols}x${rows}`, async () => {
    await open('s-old', cols, rows);
    expect(inBox(), s!.frame).toBe(true);
    // A word of its own: the box keeps what the case before typed.
    expect(s!.frame).not.toContain(`hello${cols}`);
    await s!.keys.type(`hello${cols}`);
    expect(s!.frame).toContain(`hello${cols}`);
    await s!.keys.press('tab');
    await new Promise((r) => setTimeout(r, 300));
    await s!.settle();
    expect(inBox()).toBe(false);
  }, 240_000);
}

test('while a request waits the box does not take the keyboard, and typed words decide nothing', async () => {
  await open('s-wait', 120, 40);
  expect(inBox()).toBe(false);
  const allow = (): number => queryAllByRole(tree(), 'button').filter((b) => /^Allow once/.test(b.name)).length;
  const before = allow();
  expect(before).toBeGreaterThan(0);
  await s!.keys.type('yes');
  await s!.settle();
  expect(allow()).toBe(before);
}, 240_000);

test('the agent answers late what it is doing: the box leaves the keyboard to a request that comes with it, and else takes it', async () => {
  const state = FakeAgent.prototype.state;
  let held = 0;
  FakeAgent.prototype.state = async function (this: FakeAgent, sid: string) { held++; await new Promise((r) => setTimeout(r, 600)); return state.call(this, sid); };
  try {
    for (const [sid, box] of [['s-wait', false], ['s-old', true]] as const) {
      held = 0;
      await open(sid, 120, 40);
      await new Promise((r) => setTimeout(r, 1200));
      await s!.settle();
      expect(held).toBeGreaterThan(0);
      expect(queryAllByRole(tree(), 'button').some((b) => /^Allow once/.test(b.name))).toBe(!box);
      expect(inBox(), sid).toBe(box);
      s!.close();
      s = null;
    }
  } finally { FakeAgent.prototype.state = state; }
}, 240_000);
