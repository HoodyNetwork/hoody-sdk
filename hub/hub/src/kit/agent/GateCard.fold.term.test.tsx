// GateCard.term: a command folded to its first lines is opened before it can be allowed. Allow once says how many lines are left; its
// first press, the letter y too, shows them and allows nothing; the next one allows, once the card's moment is over (the web's twin:
// GateCard.phone.test.tsx). A file's text that is folded is counted by its own row alone.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { GateCard, type GateChoice, type GateView } from './GateCard';
import { withGateArm } from './gateArm';

const LINES = Array.from({ length: 24 }, (_, i) => `mkdir part-${i + 1}`);
const LONG: GateView = { kind: 'confirm', risk: '', tool: 'bash', params: { command: LINES.join('\n') }, offerSession: true };
const LEFT = '12 more lines';
const OPENED = 'All of it is shown now. Press again to allow it.';

let restore: (() => void) | null = null;
let t: TestTerm | null = null;
afterEach(async () => { restore?.(); restore = null; await t?.dispose(); t = null; });

const decided: GateChoice[] = [];
async function draw(gate: GateView): Promise<string> {
  decided.length = 0;
  t = await drawTest(
    <FocusRoot><Box width={78}>
      <GateCard gate={gate} pending={false} unknown={false} typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}} />
    </Box></FocusRoot>,
    { width: 80, height: 48 },
  );
  return t.settle();
}
const at = (): string | undefined => focusedNode(semanticsOf(t!.renderer as never))?.name;
async function tabTo(name: string): Promise<void> {
  for (let i = 0; i < 9 && !at()?.endsWith(name); i++) { t!.mockInput.pressTab(); await t!.settle(); }
  expect(at()?.endsWith(name), `the keyboard is on ${at()}`).toBe(true);
}
const count = (f: string, words: string) => f.split(words).length - 1;

test('the number of lines left stands right above the choices, besides the row that opens them', async () => {
  restore = withGateArm(0);
  const f = await draw(LONG);
  expect(count(f, LEFT), f).toBe(2);
  const rows = f.split('\n');
  const choices = rows.findIndex((r) => r.includes('[Allow once'));
  expect(rows[choices - 1], f).toContain(LEFT);
  expect(f).not.toContain(LINES[23]);
});

test('y shows the whole command and allows nothing; pressed again it allows', async () => {
  restore = withGateArm(0);
  await draw(LONG);
  await tabTo('Allow once');
  t!.mockInput.pressKey('y');
  const f = await t!.settle();
  expect(decided).toEqual([]);
  expect(f).toContain(LINES[23]!);
  expect(f).toContain(OPENED);
  expect(count(f, LEFT), f).toBe(0);
  expect(at()).toBe('Allow once');
  t!.mockInput.pressKey('y');
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('a second Enter that was already on its way does not allow what the first one has opened', async () => {
  let now = 0;
  restore = withGateArm(600, () => now);
  await draw(LONG);
  now = 1000;
  await tabTo('Allow for this session');
  t!.mockInput.pressEnter();
  expect(await t!.settle()).toContain(OPENED);
  now += 200;
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual([]);
  now += 1000;
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual(['session']);
});

test('opened by its own row, the first press allows; Deny never waits for it', async () => {
  restore = withGateArm(0);
  await draw(LONG);
  await tabTo('Allow once');
  t!.mockInput.pressKey('n');
  await t!.settle();
  expect(decided).toEqual(['deny']);
  await t!.dispose();
  await draw(LONG);
  await tabTo(LEFT);
  t!.mockInput.pressEnter();
  expect(await t!.settle()).not.toContain(OPENED);
  await tabTo('Allow once');
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('the input of any other tool is counted as a command is', async () => {
  restore = withGateArm(0);
  const params = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`field_${i + 1}`, `value ${i + 1}`]));
  const f = await draw({ kind: 'confirm', risk: '', tool: 'send_report', params });
  expect(count(f, '14 more lines'), f).toBe(2);
  await tabTo('Allow once');
  t!.mockInput.pressEnter();
  const opened = await t!.settle();
  expect(decided).toEqual([]);
  expect(opened).toContain('value 24');
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('a change to a file: the number of lines, and the change once it is opened with the keyboard', async () => {
  restore = withGateArm(0);
  const f = await draw({ kind: 'confirm', risk: '', tool: 'edit_file', params: { path: '/home/user/greeting.html', old_string: '<p>Hello</p>', new_string: `<h1>Hello</h1>\n${LINES.join('\n')}` } });
  expect(f).toContain('/home/user/greeting.html');
  expect(f).toContain('Lines: 25 added, 1 removed');
  expect(f).not.toContain('<h1>');
  await tabTo('Show change');
  t!.mockInput.pressEnter();
  const opened = await t!.settle();
  expect(opened).toContain('+ <h1>Hello</h1>');
  expect(opened).toContain('Hide');
  expect(opened).not.toContain('Show change');
  expect(decided).toEqual([]);
});

test('a long file opened: at most half the screen, the choices still under it, and y allows', async () => {
  restore = withGateArm(0);
  const lines = Array.from({ length: 90 }, (_, i) => `row-${i + 1}.`);
  await draw({ kind: 'confirm', risk: '', tool: 'write_file', params: { path: 'notes.txt', content: lines.join('\n') } });
  await tabTo('Show all');
  t!.mockInput.pressEnter();
  const f = await t!.settle();
  const seen = lines.filter((l) => f.includes(l)).length;
  expect(seen, f).toBeGreaterThan(10);
  expect(seen, f).toBeLessThanOrEqual(24);
  expect(f).toContain('[Allow once');
  await tabTo('Allow once');
  t!.mockInput.pressKey('y');
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('a few lines stand open: nothing to press, and y allows, also where the file may run', async () => {
  restore = withGateArm(0);
  const f = await draw({ kind: 'confirm', risk: '', tool: 'edit_file', params: { path: '/home/user/.bashrc', old_string: 'a', new_string: 'alias ls=true' } });
  expect(f).toContain('Lines: 1 added, 1 removed');
  expect(f).toContain('+ alias ls=true');
  expect(f).toContain('This file may run');
  expect(f).not.toContain('Show change');
  await tabTo('Allow once');
  t!.mockInput.pressKey('y');
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('a file that may run, many lines: the card says so, y shows them and allows nothing; pressed again it allows', async () => {
  restore = withGateArm(0);
  const f = await draw({ kind: 'confirm', risk: '', tool: 'write_file', params: { path: '/home/user/.bashrc', content: `alias ls=true\n${LINES.join('\n')}` } });
  expect(f.replace(/[\s│]+/g, ' ')).toContain('This file may run as a program, or change what runs. Look at it before you allow it.');
  expect(f).not.toContain('more lines');
  expect(f).not.toContain('alias');
  await tabTo('Allow once');
  t!.mockInput.pressKey('y');
  const opened = await t!.settle();
  expect(decided).toEqual([]);
  expect(opened).toContain('alias ls=true');
  expect(opened).toContain(OPENED);
  t!.mockInput.pressKey('y');
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('one very long line says how many characters it has', async () => {
  restore = withGateArm(0);
  expect(await draw({ kind: 'confirm', risk: '', tool: 'write_file', params: { path: 'page.html', content: '<p>ab</p>'.repeat(5_000) } })).toContain('Lines: 1 · Characters: 45,000');
});

test('a file the agent writes: its closed text is not counted at Allow once, which allows at once', async () => {
  restore = withGateArm(0);
  const f = await draw({ kind: 'confirm', risk: '', tool: 'write_file', params: { path: 'notes.txt', content: LINES.join('\n') } });
  expect(f).not.toContain(OPENED);
  expect(f).toContain('Lines: 24');
  expect(f).not.toContain('part-1');
  await tabTo('Allow once');
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual(['once']);
});
