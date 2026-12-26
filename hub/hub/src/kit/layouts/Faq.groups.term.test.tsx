// The open questions in the terminal: under their small headings, each heading once and in the order of its first question;
// an answer's blocks (paragraphs, a list, steps) one blank row apart, its **bold** words bold with no star on screen, in
// the section and in a FaqLink's peek alike.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, Text } from '../../term/prim';
import { act, getAllByRole, getByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { Faq, FaqLink, type FaqItem } from './Faq';
import { QuestionsAsideContext } from './questionsAside';
import { routed } from './termHarness';
import { PageBody } from './termScroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const tree = () => semanticsOf(t!.renderer as unknown as SemRoot);
const press = async (role: 'button' | 'link', name: string): Promise<string[]> => {
  act(getByRole(tree(), role, { name }), 'press');
  await t!.settle();
  return (await t!.settle()).split('\n').map((l) => l.trimEnd());
};

const KEEP: FaqItem = { id: 'keep', q: 'How long is it kept?', a: 'For **30 days**, then it is gone.\n\n- a file: 5 * 3\n- a **folder**\n\n1. Open it.\n2. Save it.', group: 'Files' };
const items: FaqItem[] = [
  { id: 'who', q: 'Who can open it?', a: 'Only you.', group: 'Access' },
  KEEP,
  { id: 'share', q: 'Can I share it?', a: 'Yes.', group: 'Access' },
];

test('groups: each heading once, its questions under it, one level below the title', async () => {
  t = await drawTest(routed(() => <Box dir="column" height={30}><PageBody><Faq faq={{ items }} /></PageBody></Box>).element, { width: 80, height: 30 });
  await t.settle();
  const f = await press('button', 'Questions');
  const rows = f.map((l) => l.trim()).filter(Boolean);
  expect(rows).toEqual(['▾ Questions  3', 'Access', '▸ Who can open it?', '▸ Can I share it?', 'Files', '▸ How long is it kept?']);
  expect(getAllByRole(tree(), 'heading').map((h) => [h.level, h.name])).toEqual([[2, 'Questions'], [3, 'Access'], [3, 'Files']]);
});

test('an answer: blocks one blank row apart, a list and steps with their marks, bold without stars', async () => {
  t = await drawTest(routed(() => <Box dir="column" height={30}><PageBody><Faq faq={{ items: [KEEP] }} /></PageBody></Box>).element, { width: 80, height: 30 });
  await t.settle();
  await press('button', 'Questions');
  const f = await press('button', KEEP.q);
  const from = f.findIndex((l) => l.includes('For 30 days'));
  expect(f.slice(from, from + 7).map((l) => l.trim())).toEqual(['For 30 days, then it is gone.', '', '• a file: 5 * 3', '• a folder', '', '1. Open it.', '2. Save it.']);
  expect(f.join('\n')).not.toContain('**');
});

test('what the shell puts at the end of the row stands at its right end, only while the questions are open', async () => {
  const page = () => <QuestionsAsideContext.Provider value={<Text>Ask</Text>}><Box dir="column" height={30}><PageBody><Faq faq={{ items }} /></PageBody></Box></QuestionsAsideContext.Provider>;
  t = await drawTest(routed(page).element, { width: 80, height: 30 });
  await t.settle();
  expect((await t.settle())).not.toContain('Ask');
  const row = (await press('button', 'Questions')).find((l) => l.includes('▾ Questions'))!;
  expect(row).toMatch(/▾ Questions {2}3 {20,}Ask$/);
  expect((await press('button', 'Questions')).join('\n')).not.toContain('Ask');
});

test('in a pane too narrow for both, it takes a line of its own, uncut', async () => {
  const page = () => <QuestionsAsideContext.Provider value={<Text>Ask the whole team</Text>}><Box dir="column" height={30}><PageBody><Faq faq={{ items }} /></PageBody></Box></QuestionsAsideContext.Provider>;
  t = await drawTest(routed(page).element, { width: 28, height: 30 });
  await t.settle();
  const f = await press('button', 'Questions');
  const at = f.findIndex((l) => l.includes('▾ Questions  3'));
  expect(f[at]).not.toContain('Ask');
  expect(f[at + 1]).toContain('Ask the whole team');
});

test('the peek draws the same answer', async () => {
  t = await drawTest(routed(() => <Box dir="column" height={30}><PageBody><FaqLink item={KEEP}>How long?</FaqLink></PageBody></Box>).element, { width: 80, height: 30 });
  await t.settle();
  const f = (await press('link', 'How long?')).join('\n');
  expect(f).toContain('For 30 days, then it is gone.');
  expect(f).toContain('• a folder');
  expect(f).toContain('2. Save it.');
  expect(f).not.toContain('**');
});
