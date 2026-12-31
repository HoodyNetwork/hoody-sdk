// Terminal: a Bot's waiting card is some sixty Tab stops down its page. The page key `w` (and Show on the "Waiting for you" bar) puts
// the keyboard on the card itself, from where its choices are a few presses away; it decides nothing. In a text field `w` is a letter.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { withGateArm } from '@kit/agent/gateArm';
import K from '@kit/agent/Conversation.strings.en.json';
import N from '@kit/agent/NeedsBar.strings.en.json';

let s: PageSession | null = null;
let unArm: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; unArm?.(); unArm = null; });

const PATH = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tree = () => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
async function open(extra: string, cols: number, rows: number): Promise<void> {
  unArm = withGateArm(600, () => performance.now());
  s = await renderPage({ page: 'bots', fx: 'waitingApprove', path: `${PATH}${extra}`, cols, rows, settleMs: 3000 });
  // Messages has the card; another tab names what waits in one line, with Show and no answer.
  const there = extra ? N['needs.show'] : 'Deny';
  for (let i = 0; i < 80 && !s.frame.includes(there); i++) { await sleep(250); await s.settle(); }
  expect(s.frame).toContain(there);
  if (extra) expect(s.frame).not.toContain('Deny');
}
/** The keyboard on a tab of the Bot's page: no text field, so page keys run. */
async function onTab(): Promise<void> {
  const tab = queryAllByRole(tree(), 'tab')[0];
  expect(tab, s!.frame).toBeDefined();
  act(tab!, 'focus');
  await s!.settle();
  expect(focusedNode(tree())?.role).toBe('tab');
}

for (const [where, extra, cols, rows] of [['in the chat', '', 120, 40], ['in the chat, small', '', 80, 24], ['on another tab', '&tab=work', 120, 40]] as const) {
  test(`w puts the keyboard on the card, and Deny is one Shift+Tab on, from the card and from the empty message box (${where})`, async () => {
    await open(extra, cols, rows);
    await onTab();
    await s!.keys.press('w');
    await sleep(100); await s!.settle();
    for (let i = 0; i < 40 && focusedNode(tree())?.role !== 'region'; i++) { await sleep(250); await s!.settle(); }
    const at = focusedNode(tree());
    expect(at?.role, s!.frame).toBe('region');
    expect(at?.name).toBe(K['agent.needsApproval']);
    expect(s!.frame, 'nothing is decided').toContain('Allow once');
    // From the card one Shift+Tab, as its line says; Tab goes on to the message box, and the empty box leads back the same way.
    expect(s!.frame).toContain(K['agent.toAnswer']);
    await s!.keys.press('tab', { shift: true });
    expect(focusedNode(tree())?.name, s!.frame).toStartWith('Deny');
    act(queryAllByRole(tree(), 'region').find((r) => r.name === K['agent.needsApproval'])!, 'focus');
    await s!.settle();
    await s!.keys.press('tab');
    expect(focusedNode(tree())?.role, s!.frame).toBe('textbox');
    await s!.keys.press('tab', { shift: true });
    expect(focusedNode(tree())?.name, s!.frame).toStartWith('Deny');
    expect(s!.failures).toEqual([]);
  }, 240_000);
}
