// GateCard.term: a request that takes the place of one just answered takes no answer for GATE_ARM.nextMs, by key or by click, and looks
// closed as long; the first request is as quick as ever. The keyboard goes on to the new card itself, where keys decide nothing.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Compose, useKeyScope, type BoxRenderable, type ComposeHandle } from '@term/kit';
import K from './Conversation.strings.en.json';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { OverlayHost, useEnteredKeys } from '../../term/prim/Overlay';
import { withArrival } from '../../term/prim/arrival';
import { act, focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { GateCard } from './GateCard';
import { withGateArm } from './gateArm';
import { addMessageBox, messageBoxChanged } from './waitingCard.pure';

const undo: Array<() => void> = [];
let term: TestTerm | null = null;
let now = 1_000;
afterEach(() => { term?.renderer.destroy(); term = null; for (const f of undo.splice(0)) f(); });

const name = (t: TestTerm) => focusedNode(semanticsOf(t.renderer as never))?.name;
/** The page: a card that says of itself that the person may be typing, as a Bot's page does, with the turn's Stop under it. */
async function draw() {
  now += 60_000;
  undo.push(withGateArm(600, () => now, 1200), withArrival(0));
  const said: string[] = [];
  let show: (id: string | null) => void = () => {}, opening: (on: boolean) => void = () => {};
  /** `on`: what changes is drawn two seconds after it was made. */
  const slow = { on: false, due: false };
  function Host() {
    const [id, setId] = useState<string | null>('one');
    const [loads, setLoads] = useState(false);
    show = setId;
    opening = setLoads;
    useLayoutEffect(() => { if (slow.on) slow.due = true; }, [id, loads]);
    return (
      <Box width={78} dir="column">
        {id ? <GateCard key={id} request={id} {...(loads ? { unavailable: 'Loading this conversation.' } : {})} gate={{ kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: `run ${id}` } }} pending={false} unknown={false} typing
          onDecide={(c) => said.push(`${id} ${c}`)} onAnswer={() => {}} onCheck={() => {}} /> : null}
        <Button onPress={() => said.push('stop')}>Stop</Button>
        <Button onPress={() => said.push('other')}>Other</Button>
      </Box>
    );
  }
  term = await drawTest(<FocusRoot><OverlayHost><Host /></OverlayHost></FocusRoot>, { width: 80, height: 22 });
  const t = term;
  t.renderer.addPostProcessFn(() => { if (slow.due) { slow.due = false; now += 2_000; } });
  await t.settle();
  const tabTo = async (want: string) => {
    for (let i = 0; i < 9; i++) { if (name(t) === want) return; t.mockInput.pressTab(); await t.settle(); }
    throw new Error(`Tab never reached "${want}"`);
  };
  const enter = async () => { t.mockInput.pressEnter(); await t.settle(); };
  const click = async (label: string) => {
    const rows = (await t.settle()).split('\n'), y = rows.findIndex((r) => r.includes(`[${label}`));
    await t.mockMouse.click(rows[y]!.indexOf(`[${label}`) + 2, y);
    await t.settle();
  };
  return { t, said, slow, tabTo, enter, click, show: async (id: string | null) => { show(id); return t.settle(); }, opening: async (on: boolean) => { opening(on); return t.settle(); } };
}

test('a next request whose conversation still opens has its whole moment from when it can be answered', async () => {
  const { said, click, show, opening } = await draw();
  now += 5_000;
  await click('Deny');
  await opening(true);
  await show('two');
  now += 3_000;
  expect(await opening(false)).toContain('Keys wait a moment');
  now += 1_000;
  await click('Deny');
  expect(said).toEqual(['one deny']);
  now += 250;
  await click('Deny');
  expect(said).toEqual(['one deny', 'two deny']);
}, 60_000);

test('a next request drawn two seconds after it came has its whole moment from the drawing', async () => {
  const { said, slow, click, show } = await draw();
  now += 5_000;
  await click('Deny');
  slow.on = true;
  await show('two');
  now += 1_150;
  await click('Deny');
  expect(said).toEqual(['one deny']);
  now += 100;
  await click('Deny');
  expect(said).toEqual(['one deny', 'two deny']);
}, 60_000);

test('a request that can be answered again, drawn so two seconds later, has its whole moment from the drawing', async () => {
  const { said, slow, click, opening } = await draw();
  now += 5_000;
  await opening(true);
  slow.on = true;
  await opening(false);
  now += 550;
  await click('Deny');
  expect(said).toEqual([]);
  now += 100;
  await click('Deny');
  expect(said).toEqual(['one deny']);
}, 60_000);

test('the first request is as quick as ever', async () => {
  const { said, click } = await draw();
  now += 650;
  await click('Deny');
  expect(said).toEqual(['one deny']);
}, 60_000);

test.each(['Allow once', 'Deny'])('a second click on %s one second later answers nothing, one after its moment does', async (label) => {
  const { said, click, show } = await draw();
  now += 5_000;
  await click(label);
  expect(said).toHaveLength(1);
  expect(await show('two')).toContain('Keys wait a moment');
  await click(label);
  now += 1_000;
  await click(label);
  expect(said).toHaveLength(1);
  now += 250;
  await click(label);
  expect(said).toHaveLength(2);
}, 60_000);

test('the keyboard goes on to the new card, where the same key does nothing, also with a moment between the two', async () => {
  const { t, said, tabTo, enter, show } = await draw();
  now += 5_000;
  await tabTo('Deny');
  await enter();
  expect(said).toEqual(['one deny']);
  expect(name(t), 'off the button at once').not.toMatch(/Deny|Stop/);
  await enter();
  await show(null);
  await new Promise((r) => { setTimeout(r, 150); });
  now += 500;
  await show('two');
  expect(name(t), 'on the card, on no choice').not.toMatch(/Allow|Deny|Stop/);
  now += 1_000;
  await enter();
  t.mockInput.pressKey('n');
  await t.settle();
  expect(said).toEqual(['one deny']);
  await tabTo('Deny');
  now += 1_500;
  await enter();
  expect(said).toEqual(['one deny', 'two deny']);
}, 60_000);

test('Enter in a question\'s one-line field sends the answer, and nothing while it is empty', async () => {
  now += 60_000;
  undo.push(withGateArm(600, () => now, 1200), withArrival(0));
  const sent: unknown[] = [];
  term = await drawTest(
    <FocusRoot><OverlayHost><Box width={78}><GateCard gate={{ kind: 'question', risk: '', question: 'Which branch?' }} pending={false} unknown={false} typing={false}
      onDecide={() => {}} onAnswer={(v) => sent.push(v)} onCheck={() => {}} /></Box></OverlayHost></FocusRoot>,
    { width: 80, height: 22 },
  );
  const t = term;
  await t.settle();
  now += 5_000;
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent).toEqual([]);
  await t.mockInput.typeText('main');
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(sent).toEqual(['main']);
}, 60_000);

/** The same page with a message box under the turn's Stop, as Composer.term.tsx tells of it. `ids`: the requests that wait, under each
 *  other. `beside`: a column of other stops left of the chat, one on every row, as the AI page's list. `pane`: another chat with a
 *  request and a box of its own, in a surface that is open and not entered (the Ask pane), drawn later than the page's. */
async function drawWithBox(ids: string[] = ['one'], { beside = false, pane = false, shut = false } = {}) {
  now += 60_000;
  undo.push(withGateArm(600, () => now, 1200), withArrival(0));
  const said: string[] = [];
  let show: (ids: string[]) => void = () => {};
  function MessageField({ label }: { label: string }) {
    const [text, setText] = useState('');
    const ed = useRef<ComposeHandle | null>(null), at = useRef(text), node = useRef<BoxRenderable | null>(null), { scope } = useKeyScope();
    at.current = text;
    useEffect(() => addMessageBox({ scope, node: () => node.current, focused: () => ed.current?.focused === true, focus: () => ed.current?.focus(), text: () => at.current }), [scope]);
    useEffect(messageBoxChanged, [text]);
    return <Box boxRef={node}><Compose value={text} onChange={setText} onSubmit={() => said.push(`sent ${at.current}`)} handle={ed} onFocusChange={messageBoxChanged} sem={{ name: label }} /></Box>;
  }
  const card = (id: string) => (
    <GateCard key={id} request={id} gate={{ kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: `run ${id}` } }} pending={false} unknown={shut} typing
      onDecide={(c) => said.push(`${id} ${c}`)} onAnswer={() => {}} onCheck={() => {}} />
  );
  function Pane() {
    const { wrap } = useEnteredKeys(false, () => {});
    return wrap(<Box width={38} dir="column">{card('pane')}<MessageField label="Pane message" /></Box>);
  }
  function Host() {
    const [waits, setWaits] = useState(ids);
    show = setWaits;
    return (
      <Box dir="row">
        {beside ? <Box width={10} dir="column">{Array.from({ length: 24 }, (_, i) => <Button key={i} onPress={() => said.push('beside')}>{`L${i}`}</Button>)}</Box> : null}
        <Box width={68} dir="column">
          {waits.map(card)}
          <Button onPress={() => said.push('stop')}>Stop</Button>
          <MessageField label="Message" />
        </Box>
        {pane ? <Pane /> : null}
      </Box>
    );
  }
  term = await drawTest(<OverlayHost><FocusRoot><Host /></FocusRoot></OverlayHost>, { width: 120, height: 44 });
  const t = term;
  await t.settle();
  // The moment of a first card ends by a real timer; the clock above only says what counts.
  now += 1_000;
  await new Promise((r) => { setTimeout(r, 700); });
  await t.settle();
  const tab = async (shift = false) => { t.mockInput.pressTab(shift ? { shift: true } : undefined); await t.settle(); };
  const toBox = async () => { for (let i = 0; i < 50 && name(t) !== 'Message'; i++) await tab(); expect(name(t)).toBe('Message'); };
  const enter = async () => { t.mockInput.pressEnter(); await t.settle(); };
  return { t, said, tab, toBox, enter, show: async (next: string[]) => { show(next); return t.settle(); } };
}
const CARD = K['agent.needsApproval'];

test('from the empty message box Shift+Tab goes to Deny, as the line says; with a text in it the line is gone and Shift+Tab goes one step back', async () => {
  const { t, said, tab, toBox } = await drawWithBox();
  now += 5_000;
  await toBox();
  expect(await t.settle()).toContain('Shift+Tab to answer');
  await tab(true);
  expect(name(t)).toBe('Deny');
  expect(await t.settle()).not.toContain('Shift+Tab to answer');
  await toBox();
  await t.mockInput.typeText('hello');
  expect(await t.settle()).not.toContain('Shift+Tab to answer');
  await tab(true);
  expect(name(t)).toBe('Stop');
  expect(said).toEqual([]);
}, 60_000);

test('after the last answer the keyboard is in the message box, and a request that comes then takes it from there', async () => {
  const { t, said, tab, toBox, enter, show } = await drawWithBox();
  now += 5_000;
  await toBox();
  await tab(true);
  await enter();
  expect(said).toEqual(['one deny']);
  await show([]);
  expect(name(t)).toBe('Message');
  now += 500;
  expect(await show(['two'])).toContain('Keys wait a moment');
  expect(name(t), 'on the card itself').toBe(CARD);
  now += 5_000;
  await tab();
  expect(name(t), 'Tab from the card').toBe('Message');
}, 60_000);

test('a request that comes in the same moment as the other one goes gets the keyboard, not the message box', async () => {
  const { t, said, tab, toBox, enter, show } = await drawWithBox();
  now += 5_000;
  await toBox();
  await tab(true);
  await enter();
  await show(['two']);
  expect(name(t)).toBe(CARD);
  await enter();
  expect(said).toEqual(['one deny']);
}, 60_000);

test('of several requests under each other the short way leads to the last; answered, the keyboard goes to one that still waits, locked as a next one', async () => {
  const { t, said, tab, toBox, enter, show } = await drawWithBox(['one', 'two', 'three']);
  now += 5_000;
  await toBox();
  await tab(true);
  await enter();
  expect(said).toEqual(['three deny']);
  expect(await show(['one', 'two'])).toContain('Keys wait a moment');
  expect(name(t)).toBe(CARD);
  now += 1_000;
  await tab(true);
  expect(name(t)).toBe('Deny');
  await enter();
  expect(said, 'too soon').toEqual(['three deny']);
  now += 1_300;
  await enter();
  expect(said).toEqual(['three deny', 'two deny']);
}, 60_000);

test('Shift+Tab reaches Deny although other stops stand beside the card, on every row', async () => {
  const { t, tab, toBox } = await drawWithBox(['one'], { beside: true });
  now += 5_000;
  await toBox();
  expect(await t.settle()).toContain('Shift+Tab to answer');
  await tab(true);
  expect(name(t)).toBe('Deny');
}, 60_000);

test('Tab on a card that cannot be answered now goes to what it offers instead, not past it to the message box', async () => {
  const { t, tab } = await drawWithBox(['one'], { shut: true });
  act(queryAllByRole(semanticsOf(t.renderer as never), 'region').find((r) => r.name === CARD)!, 'focus');
  await t.settle();
  expect(await t.settle()).not.toContain('Shift+Tab to answer');
  const way: string[] = [];
  for (let i = 0; i < 4 && !way.includes(K['agent.checkAgain']); i++) { await tab(); way.push(String(name(t))); }
  // Only the card's own things on the way there: the command's Copy, then Check again.
  expect(way).toEqual(['Copy', K['agent.checkAgain']]);
}, 60_000);

test('with another chat open beside the page, the page\'s request keeps to the page\'s own message box', async () => {
  const { t, said, tab, toBox, enter, show } = await drawWithBox(['one'], { pane: true });
  now += 5_000;
  await toBox();
  await tab(true);
  await enter();
  expect(said, 'the page\'s request, not the other chat\'s').toEqual(['one deny']);
  await tab();
  expect(name(t), 'Tab from the card').toBe('Message');
  await tab(true);
  await show([]);
  expect(name(t)).toBe('Message');
}, 60_000);

test('a text written since the last answer keeps the keyboard', async () => {
  const { t, tab, toBox, enter, show } = await drawWithBox();
  now += 5_000;
  await toBox();
  await tab(true);
  await enter();
  await show([]);
  await t.mockInput.typeText('next');
  await t.settle();
  await show(['two']);
  expect(name(t)).toBe('Message');
}, 60_000);

test('the keyboard stays where the person has put it since', async () => {
  const { t, tabTo, click, show } = await draw();
  now += 5_000;
  await click('Deny');
  await show(null);
  await new Promise((r) => { setTimeout(r, 150); });
  await tabTo('Other');
  await show('two');
  expect(name(t)).toBe('Other');
}, 60_000);
