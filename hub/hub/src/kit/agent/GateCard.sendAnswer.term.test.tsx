// A question's buttons in a terminal: Enter or Space on Send answer, Decline or Cancel counts when it is a press of its own.
// One that ends text typed at the button, or that came in one read with the Tab, presses nothing, and the card says so.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import strings from './Conversation.strings.en.json';
import { GateCard, type GateView } from './GateCard';
import { withGateArm } from './gateArm';

const FREE: GateView = { kind: 'question', risk: '', question: 'Which port?' };
const LISTED: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
const NOTE = strings['agent.gateArming'].slice(0, 26);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The card's clock, moved by the test alone: a slow machine never ends a moment. */
let clock = 0;
const MOMENT = 60;
/** The moment is over: the clock says so, and the card's own timer has asked it. */
const over = async (): Promise<string> => { clock += MOMENT * 3; await wait(MOMENT * 2); return t!.settle(); };

let t: TestTerm | null = null;
let restore: (() => void) | null = null;
const end = async (): Promise<void> => { restore?.(); restore = null; await t?.dispose(); t = null; };
afterEach(end);

const at = (): string | undefined => focusedNode(semanticsOf(t!.renderer as never))?.name;
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
async function tabTo(name: string): Promise<void> {
  for (let i = 0; i < 8 && at() !== name; i++) { t!.mockInput.pressTab(); await t!.settle(); }
  expect(at()).toBe(name);
}
const enter = async (): Promise<string> => { t!.mockInput.pressEnter(); return t!.settle(); };

const sent: unknown[] = [];
const declined: string[] = [];
/** The question drawn, past its first moment. */
async function draw(gate: GateView): Promise<void> {
  sent.length = 0;
  declined.length = 0;
  restore = withGateArm(MOMENT, () => clock);
  t = await drawTest(
    <FocusRoot><OverlayHost><Box width={78}>
      <GateCard gate={gate} pending={false} unknown={false} typing={false} onDecide={() => {}} onAnswer={(a) => sent.push(a)} onCheck={() => {}}
        onDecline={async (text) => { declined.push(text); return { k: 'refused', code: 'not_sent' }; }} />
    </Box></OverlayHost></FocusRoot>,
    { width: 80, height: 24 },
  );
  await t.settle();
  await over();
}
/** The answer 8080 written in the card's field, with the keyboard on Send answer and nothing else pressed there. */
async function written(): Promise<void> {
  await draw(FREE);
  await t!.mockInput.typeText('8080');
  await t!.settle();
  await tabTo('Send answer');
}

test('an answer written in the field, Tab, Enter: it goes at once', async () => {
  await written();
  const f = await enter();
  expect(sent).toEqual(['8080']);
  expect(f).not.toContain(NOTE);
});

for (const [name, key] of [['Enter', '\r'], ['Space', ' ']] as const) {
  test(`a listed answer, Tab, ${name}: it goes at once`, async () => {
    await draw(LISTED);
    t!.mockInput.pressTab();
    await t!.settle();
    t!.mockInput.pressArrow('down');
    expect(await t!.settle()).toContain('(•) 8080');
    await tabTo('Send answer');
    oneRead(key);
    await t!.settle();
    expect(sent).toEqual(['8080']);
  });
}

for (const [what, text] of [
  ['a word', 'wait'], ['two words', 'not yet'], ['a word taken back with Backspace', 'wait\x7f\x7f\x7f\x7f'], ['a paste', '\x1b[200~9090\x1b[201~'],
] as const) {
  for (const [name, key] of [['Enter', '\r'], ['Space', ' ']] as const) {
    test(`${what} at Send answer, then ${name}: nothing goes, the card says so, and the next press counts`, async () => {
      await written();
      oneRead(text);
      await t!.settle();
      oneRead(key);
      expect(await t!.settle()).toContain(NOTE);
      expect(sent).toEqual([]);
      expect(at()).toBe('Send answer');
      expect(await over()).not.toContain(NOTE);
      expect(sent).toEqual([]);
      await enter();
      expect(sent).toEqual(['8080']);
    });
  }
}

test('a word and Enter in one read: nothing goes, the card says so', async () => {
  await written();
  oneRead('wait\r');
  expect(await t!.settle()).toContain(NOTE);
  await over();
  expect(sent).toEqual([]);
});

test('a click right after a word sends the answer', async () => {
  await written();
  oneRead('wait');
  const rows = (await t!.settle()).split('\n');
  const y = rows.findIndex((r) => r.includes('Send answer'));
  await t!.mockMouse.click(rows[y]!.indexOf('Send answer') + 2, y);
  await t!.settle();
  expect(sent).toEqual(['8080']);
});

test('letters alone at Send answer show no line and send nothing', async () => {
  await written();
  oneRead('wait');
  expect(await t!.settle()).not.toContain(NOTE);
  await over();
  expect(sent).toEqual([]);
});

test('the Tab and Enter in one read: nothing goes, the card says so, and the next press counts', async () => {
  await draw(FREE);
  await t!.mockInput.typeText('8080');
  await t!.settle();
  await tabTo('Cancel');
  oneRead('\t\r');
  expect(await t!.settle()).toContain(NOTE);
  expect(at()).toBe('Send answer');
  expect(sent).toEqual([]);
  await over();
  await enter();
  expect(sent).toEqual(['8080']);
});

test('Enter held down after a word: nothing goes until it is let go and pressed again', async () => {
  await written();
  oneRead('wait');
  for (let i = 0; i < 12; i++) { clock += MOMENT / 2; oneRead('\r'); }
  await t!.settle();
  expect(sent).toEqual([]);
  await over();
  await enter();
  expect(sent).toEqual(['8080']);
});

test('words typed at the card itself, then Enter on Cancel: the button is not pressed; the next press counts', async () => {
  await draw(LISTED);
  expect(at()).toBe(strings['agent.needsAnswer']);
  oneRead('not yet');
  await t!.settle();
  await tabTo('Cancel');
  let f = await enter();
  expect(f).toContain(NOTE);
  expect(f).not.toContain(strings['agent.comment']);
  await over();
  f = await enter();
  expect(f).toContain(strings['agent.comment']);
});

test('Decline: Enter after a word there declines nothing; alone it does', async () => {
  await draw(FREE);
  await tabTo('Cancel');
  await enter();
  await t!.mockInput.typeText('Not today');
  await t!.settle();
  await tabTo(strings['agent.decline']);
  oneRead('no');
  await t!.settle();
  await enter();
  expect(declined).toEqual([]);
  await over();
  await enter();
  expect(declined).toEqual([strings['agent.declineComment'].replace('{{comment}}', 'Not today')]);
});
