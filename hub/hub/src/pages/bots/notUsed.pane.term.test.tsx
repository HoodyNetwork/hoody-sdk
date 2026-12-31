// Terminal: the Bot's own question, answered in another window a moment before this one. The page says that this answer was not used
// and keeps what was typed in its box until Close. The web's twin: notUsed.pane.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { withGateArm } from '../../kit/agent/gateArm';
import K from '../../kit/agent/Conversation.strings.en.json';
import KS from '../../kit/strings.en.json';

let s: PageSession | null = null;
let restore: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; restore?.(); restore = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const tabTo = async (name: string): Promise<void> => {
  for (let i = 0; i < 80 && focusedNode(tree())?.name !== name; i++) await s!.keys.press('tab');
  expect(focusedNode(tree())?.name).toBe(name);
};
const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const WORDS = 'release, after the tests';
// The first words of the line: they fit any width, so no wrap parts them.
const SAID = K['agent.d.notUsed'].slice(0, 24);

test('an answer that was not used: said once, the typed words stay until Close', async () => {
  restore = withGateArm(0);
  s = await renderPage({ page: 'bots', fx: 'answerNotUsed', path: `/bots?sel=${encodeURIComponent(CHIEF)}`, cols: 120, rows: 40 });
  await s.settle();
  await tabTo(K['agent.somethingElseField']);
  await s.keys.type(WORDS);
  await tabTo(K['agent.sendAnswer']);
  await s.keys.press('enter');
  let f = await s.settle();
  expect(f.split(SAID).length - 1).toBe(1);
  expect(f).toContain(WORDS);
  expect(f).not.toContain(K['agent.d.elsewhere']);
  expect(queryAllByRole(tree(), 'button', { name: K['agent.sendAnswer'] })).toHaveLength(0);
  // The keyboard is on the card that says so, not in the message box: Close is a few steps of Tab away.
  expect(focusedNode(tree())?.name).toBe(K['agent.d.notUsed']);
  await tabTo(KS['action.close']);
  await s.keys.press('enter');
  f = await s.settle();
  expect(f).not.toContain(WORDS);
  expect(s.failures).toEqual([]);
}, 240_000);
