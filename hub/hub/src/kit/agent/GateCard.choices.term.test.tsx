// GateCard.term: a question whose agent takes only its own choices (a workflow's: Accept, Modify, Reject). A choice is picked and
// then sent with Send answer; one that asks for the person's words shows a field while it is picked. A refused answer says why.
import { afterEach, expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { act, getByRole, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import strings from './Conversation.strings.en.json';
import { GateCard, type GateView } from './GateCard';
import { withGateArm } from './gateArm';

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });

const PLAN: GateView = {
  kind: 'question', risk: '', question: 'Review the plan above.', options: [],
  choices: [
    { title: 'Accept', description: 'Approve the plan and proceed to execution', input: false },
    { title: 'Modify', description: 'Provide feedback to refine the plan', input: true },
    { title: 'Reject', description: 'Reject the plan and stop the workflow', input: false },
  ],
};
const draw = async (got: unknown[], more: { answerRefused?: string; gate?: GateView; width?: number } = {}) => {
  const { width = 60, ...props } = more;
  return drawTest(
    <FocusRoot><Box width={width}><GateCard gate={PLAN} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={(a) => got.push(a)} onCheck={() => {}} {...props} /></Box></FocusRoot>,
    { width: width + 2, height: 40 },
  );
};
/** The screen as one line of words: without the card's frame, which stands between the words of a wrapped line. */
const words = (f: string): string => f.replace(/[│┃|]/g, ' ').replace(/\s+/g, ' ');

test('each choice shows what it does, and nothing is sent before one is picked', async () => {
  restore = withGateArm(0);
  const got: unknown[] = [];
  const t = await draw(got);
  const f = await t.settle();
  for (const c of PLAN.choices!) { expect(f).toContain(c.title); expect(f).toContain(c.description); }
  expect(f).not.toContain(strings['agent.somethingElse']);
  expect(queryAllByRole(semanticsOf(t.renderer as never), 'textbox')).toHaveLength(0);
  expect(getByRole(semanticsOf(t.renderer as never), 'button', { name: strings['agent.sendAnswer'] }).states.disabled).toBe(true);
  t.renderer.destroy();
});

test('by keyboard: an arrow picks, Tab and Enter send it', async () => {
  restore = withGateArm(0);
  const got: unknown[] = [];
  const t = await draw(got);
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressArrow('up');
  await t.settle();
  expect(got).toEqual([]);
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual([{ choice: 'Reject' }]);
  t.renderer.destroy();
});

test('Modify shows a field, and its words go with it', async () => {
  restore = withGateArm(0);
  const got: unknown[] = [];
  const t = await draw(got);
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressArrow('down');
  let f = await t.settle();
  expect(f).toContain(strings['agent.somethingElseField']);
  t.mockInput.pressTab();
  await t.settle();
  await t.mockInput.typeText('Use Postgres');
  f = await t.settle();
  expect(f).toContain('Use Postgres');
  act(getByRole(semanticsOf(t.renderer as never), 'button', { name: strings['agent.sendAnswer'] }), 'focus');
  // A button takes Enter once it was drawn with the keyboard on it.
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual([{ choice: 'Modify', text: 'Use Postgres' }]);
  t.renderer.destroy();
});

test('long descriptions wrap, none is cut', async () => {
  restore = withGateArm(0);
  const long = 'Keep the first version of the plan, write the open questions down, and ask again before anything on the computer is changed or removed';
  const t = await draw([], { gate: { ...PLAN, choices: Array.from({ length: 6 }, (_, i) => ({ title: `Way ${i + 1}`, description: `${long} (${i + 1})`, input: false })) } });
  const f = words(await t.settle());
  for (let i = 1; i <= 6; i++) expect(f).toContain(`${long} (${i})`);
  t.renderer.destroy();
});

test('a refused answer says why', async () => {
  restore = withGateArm(0);
  const t = await draw([], { answerRefused: 'the answer names none of the question\'s options (Accept, Modify, Reject)' });
  expect(words(await t.settle())).toContain('the answer names none of the question\'s options (Accept, Modify, Reject)');
  t.renderer.destroy();
});
