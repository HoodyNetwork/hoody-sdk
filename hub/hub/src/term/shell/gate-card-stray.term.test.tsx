// The approval card under the shell keymap. The card holds the keyboard itself when it arrives, and words typed there decide
// nothing. On its buttons, after Tab, `y` (Allow once) and `n` (Deny) answer when they stand alone; in a word, before Enter,
// or in one read with the Tab they answer nothing. A paste at the card is text too.
import { afterEach, expect, test } from 'bun:test';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { useState } from 'react';
import strings from '../../kit/agent/Conversation.strings.en.json';
import { drawTest, type TestTerm } from '../prim/testing';
import { focusedNode, semanticsOf } from '../prim/semantics';
import { Box, FocusRoot, Text, TextInput, useKeys } from '../prim';
import { Layer, OverlayHost, useGlobalKey } from '../prim/Overlay';
import { GateCard, type GateChoice, type GateView } from '../../kit/agent/GateCard';
import { GATE_ARM, withGateArm } from '../../kit/agent/gateArm';
import { createShellKeymap, type ShellActions, type ShellKeymap } from './keymap';
import { KeyCapture } from './TermShell';
import { hubKey } from './hubKey';
import { JUMP_MS } from '../../shell/keys.pure';

const GATE: GateView = { kind: 'confirm', risk: 'writes files', tool: 'bash', params: { command: 'npm run build', cwd: '/home/ada/dash' }, offerSession: true };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The card's moment in the cases that need one; `over` is well past it. */
const MOMENT = 250;
const over = async (): Promise<void> => { await wait(MOMENT * 2.4); await t!.settle(); };

let t: TestTerm | null = null;
let restore: (() => void) | null = null;
afterEach(async () => { restore?.(); restore = null; await t?.dispose(); t = null; });

function Bubble({ keymap }: { keymap: ShellKeymap }) {
  useKeys((k) => keymap.bubble(hubKey(k), false));
  return null;
}

const went: string[] = [];
let message = '';
interface Shown { pending?: boolean; command?: string; shut?: boolean }
let show: (o: Shown) => void = () => {};
/** An open tip, and notices that F6 goes to: both take their key before the page. */
let above: { tip: () => void; notices: () => void } | null = null;
function Above({ tip, notices }: { tip: () => void; notices: () => void }) {
  useGlobalKey((k) => { if (k.name !== 'f6') return false; notices(); return true; });
  return <Layer open kind="tip" onEscape={tip} place={{ at: 'center', width: 12 }}><Text>A tip</Text></Layer>;
}
function Page({ decided }: { decided: GateChoice[] }) {
  const [text, setText] = useState('');
  const [o, setO] = useState<Shown>({});
  message = text;
  show = setO;
  return (
    <Box dir="column" width={78}>
      <GateCard gate={o.command ? { ...GATE, params: { command: o.command } } : GATE} pending={o.pending === true} unknown={false} typing={false}
        {...(o.shut ? { unavailable: 'Not now.' } : {})}
        onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}} />
      <TextInput value={text} onChange={setText} sem={{ name: 'Message' }} />
      {above ? <Above {...above} /> : null}
    </Box>
  );
}
async function draw(decided: GateChoice[], ms = 0): Promise<void> {
  restore = withGateArm(ms);
  went.length = 0;
  const keymap = createShellKeymap({ settleMs: ms > 0 ? 100 : 0 });
  const a: ShellActions = {
    palette: () => {}, search: () => false, help: () => {}, sidebar: () => {}, realm: () => {}, computer: () => {},
    go: (p) => went.push(p), quit: () => { went.push('quit'); }, interrupt: () => {}, suspend: () => {}, cancelSwitch: () => false,
    pages: () => [{ id: 'logs', path: '/logs' }, { id: 'notifications', path: '/notifications' }] as never, locked: () => false,
  };
  keymap.setActions(a);
  t = await drawTest(
    <>
      <KeyCapture keymap={keymap} />
      <FocusRoot guard={keymap.guard}>
        <OverlayHost>
          <Bubble keymap={keymap} />
          <Page decided={decided} />
        </OverlayHost>
      </FocusRoot>
    </>,
    { width: 80, height: 24 },
  );
  await t.settle();
}
const at = (): string | undefined => focusedNode(semanticsOf(t!.renderer as never))?.name;
/** Tab from the card to one of its buttons. */
async function to(name: string): Promise<void> {
  for (let i = 0; i < 8 && at() !== name; i++) { t!.mockInput.pressTab(); await t!.settle(); }
  expect(at()).toBe(name);
}
/** The card drawn, past its first moment, with the keyboard on the button `name`. */
async function on(name: string, decided: GateChoice[]): Promise<void> {
  await draw(decided, MOMENT);
  await to(name);
  await over();
}
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
const paste = (s: string): string => `\x1b[200~${s}\x1b[201~`;
const SHIFT_TAB = '\x1b[Z';

// A new card for each: after one stray key the keymap holds the next ones back for a second, which would hide a card that
// lets them through.
for (const words of ['yes, but', 'gy', 'guy', 'gl', 'q']) {
  test(`"${words}" typed at the card as it arrives allows nothing and goes nowhere`, async () => {
    const decided: GateChoice[] = [];
    await draw(decided);
    oneRead(words);
    await wait(40);
    await t!.settle();
    expect(decided).toEqual([]);
    expect(went).toEqual([]);
  });
}

for (const words of ['yes', 'gy', 'guy', 'any', 'no', 'gun', 'say yes', 'yes, but not now', 'quy']) {
  test(`"${words}" typed on Allow once, with and without Enter, answers nothing and goes nowhere`, async () => {
    const decided: GateChoice[] = [];
    await on('Allow once', decided);
    oneRead(words);
    await over();
    expect(decided).toEqual([]);
    oneRead(words + '\r');
    await over();
    expect(decided).toEqual([]);
    expect(went).toEqual([]);
    expect(at()).toBe('Allow once');
  });
}

test('a word typed key by key answers nothing', async () => {
  const decided: GateChoice[] = [];
  await on('Deny', decided);
  for (const c of ['y', 'e', 's', ' ', 'n', 'o', 'w', '\r']) { oneRead(c); await wait(15); }
  await over();
  expect(decided).toEqual([]);
});

test('a deliberate y on one of its buttons allows once', async () => {
  const decided: GateChoice[] = [];
  await draw(decided);
  await to('Deny');
  oneRead('y');
  await wait(40);
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('y alone answers when its moment is over, and its button says so while it waits', async () => {
  const decided: GateChoice[] = [];
  await on('Deny', decided);
  oneRead('y');
  expect(await t!.settle()).toContain('[… Allow once y]');
  expect(decided).toEqual([]);
  await over();
  expect(decided).toEqual(['once']);
});

test('n alone denies, a held key counts once', async () => {
  const decided: GateChoice[] = [];
  await on('Allow once', decided);
  oneRead('nnnn');
  await over();
  expect(decided).toEqual(['deny']);
});

test('after a word and a pause, y and Enter answer again', async () => {
  const decided: GateChoice[] = [];
  await on('Deny', decided);
  oneRead('yes');
  expect(await t!.settle()).toContain('Keys wait a moment here');
  await over();
  expect(await t!.settle()).not.toContain('Keys wait a moment here');
  oneRead('y');
  await over();
  expect(decided).toEqual(['once']);
  // With the answer the keyboard went from the button to the card itself: one more press answers nothing until the person goes back.
  expect(at()).toBe(strings['agent.needsApproval']);
  oneRead('\r');
  await over();
  expect(decided).toEqual(['once']);
  await to('Deny');
  await over();
  oneRead('\r');
  await over();
  expect(decided).toEqual(['once', 'deny']);
});

for (const [name, next] of [['Enter', '\r'], ['Tab', '\t'], ['an arrow', '\x1b[A'], ['a paste', paste('npm test')]] as const) {
  test(`y and then ${name}: nothing is answered`, async () => {
    const decided: GateChoice[] = [];
    await on('Deny', decided);
    oneRead('y');
    await wait(15);
    oneRead(next);
    await over();
    expect(decided).toEqual([]);
  });
}

for (const [name, o] of [['shows another command', { command: 'npm run release' }], ['is being answered', { pending: true }]] as const) {
  test(`y, and the card ${name} a moment later: nothing is answered`, async () => {
    const decided: GateChoice[] = [];
    await on('Deny', decided);
    oneRead('y');
    await wait(15);
    show(o);
    await over();
    expect(decided).toEqual([]);
  });
}

for (const keys of ['\ty', '\t\r', '\t ', '\tyes\r', '\t' + paste('y') + '\r']) {
  test(`${JSON.stringify(keys)} in one read, from Deny to Allow once: nothing is answered`, async () => {
    const decided: GateChoice[] = [];
    await on('Deny', decided);
    oneRead(keys);
    await over();
    expect(decided).toEqual([]);
    expect(at()).toBe('Allow once');
    // The next press, with the button in view, counts.
    oneRead('\r');
    await over();
    expect(decided).toEqual(['once']);
  });
}

// The button was clicked before, while the card took no answer: a Tab back to it counts as any other.
for (const [name, key] of [['Enter', '\r'], ['Space', ' '], ['y', 'y']] as const) {
  test(`Shift+Tab back to a button clicked earlier and ${name}, in one read: nothing is answered`, async () => {
    const decided: GateChoice[] = [];
    await on('Deny', decided);
    GATE_ARM.textMs = MOMENT * 8;
    oneRead('x');
    const rows = (await t!.settle()).split('\n'), y = rows.findIndex((r) => r.includes('[Allow once'));
    await t!.mockMouse.click(rows[y]!.indexOf('[Allow once') + 3, y);
    await t!.settle();
    expect(at()).toBe('Allow once');
    expect(decided).toEqual([]);
    oneRead('\t');
    await t!.settle();
    expect(at()).not.toBe('Allow once');
    await wait(MOMENT * 9);
    GATE_ARM.textMs = MOMENT;
    oneRead(SHIFT_TAB + key);
    await over();
    expect(at()).toBe('Allow once');
    expect(decided).toEqual([]);
    // The next press, with the button in view, counts.
    oneRead('\r');
    await over();
    expect(decided).toEqual(['once']);
  });
}

test('a paste at a button, then Enter: nothing is answered', async () => {
  const decided: GateChoice[] = [];
  await on('Allow once', decided);
  oneRead(paste('npm test') + '\r');
  await over();
  expect(decided).toEqual([]);
  expect(await t!.settle()).not.toContain('npm test');
});

test('a paste in one read with the Tab out of a field to a button: it goes nowhere, and the card answers nothing', async () => {
  const decided: GateChoice[] = [];
  // Out of the message field below the card, to its last button.
  await on('Message', decided);
  await t!.mockInput.typeText('hello');
  await t!.settle();
  oneRead(SHIFT_TAB + paste('PASTED'));
  await over();
  expect(at()).toBe('Add a reason');
  expect(message).toBe('hello');
  expect(await t!.settle()).not.toContain('PASTED');
  // Out of the reason field, to the button before it.
  oneRead('\r');
  await t!.settle();
  await t!.mockInput.typeText('later');
  expect(await t!.settle()).toContain('later');
  oneRead(SHIFT_TAB + paste('PASTED') + '\r');
  await over();
  expect(at()).toBe('Allow for this session');
  expect(await t!.settle()).toContain('later');
  expect(await t!.settle()).not.toContain('PASTED');
  expect(decided).toEqual([]);
});

for (const [keys, path] of [['gl', '/logs'], ['gn', '/notifications']] as const) {
  test(`${[...keys].join(' ')} jumps from one of its buttons too, and decides nothing`, async () => {
    const decided: GateChoice[] = [];
    await on('Deny', decided);
    oneRead(keys);
    await over();
    expect(went).toEqual([path]);
    expect(decided).toEqual([]);
  });
}

test('g, a pause and n jumps from Deny as well; once the time of the jump is over, n is the card\'s', async () => {
  const decided: GateChoice[] = [];
  await on('Deny', decided);
  oneRead('g');
  await wait(JUMP_MS / 2);
  oneRead('n');
  await over();
  expect(went).toEqual(['/notifications']);
  expect(decided).toEqual([]);
  oneRead('g');
  await wait(JUMP_MS + 200);
  oneRead('n');
  await over();
  expect(went).toEqual(['/notifications']);
  expect(decided).toEqual(['deny']);
});

// Keys other parts of the Hub take before a button sees them: the shell's chords, the moves of the focus.
for (const [name, keys] of [
  ['Ctrl+C', ['\x03']], ['Ctrl+Z', ['\x1a']], ['Alt+R', ['\x1br']], ['F6', ['\x1b[17~']], ['Tab and Shift+Tab', ['\t', SHIFT_TAB]],
] as const) {
  test(`y and then ${name}: nothing is answered`, async () => {
    const decided: GateChoice[] = [];
    await on('Deny', decided);
    oneRead('y');
    for (const k of keys) { await wait(20); oneRead(k); }
    await over();
    expect(decided).toEqual([]);
    expect(await t!.settle()).not.toContain('[…');
  });
}

for (const keys of ['y\ty', 'n\tn', 'y\t' + SHIFT_TAB + 'y']) {
  test(`${JSON.stringify(keys)} in one read, from Deny: nothing is answered`, async () => {
    const decided: GateChoice[] = [];
    await on('Deny', decided);
    oneRead(keys);
    await over();
    expect(decided).toEqual([]);
  });
}

/** A key held down for `ms`, as a terminal repeats it. */
async function held(key: string, ms: number): Promise<void> {
  const end = performance.now() + ms;
  while (performance.now() < end) { oneRead(key); await wait(30); }
}

for (const [name, from, first] of [['a word', 'Allow once', 'yes'], ['y', 'Allow once', 'y'], ['the Tab, in one read', 'Deny', '\t']] as const) {
  for (const [key, code] of [['Enter', '\r'], ['Space', ' ']] as const) {
    test(`${name} and then ${key} held down: nothing is answered until it is let go and pressed again`, async () => {
      const decided: GateChoice[] = [];
      await on(from, decided);
      oneRead(first + code);
      await held(code, MOMENT * 3);
      expect(decided).toEqual([]);
      await over();
      expect(decided).toEqual([]);
      oneRead(code);
      await over();
      expect(decided).toEqual(['once']);
    });
  }
}

test('a word taken back with Backspace, then Enter: nothing is answered', async () => {
  const decided: GateChoice[] = [];
  await on('Allow once', decided);
  oneRead('yes');
  await held('\x7f', MOMENT * 1.5);
  oneRead('\r');
  await over();
  expect(decided).toEqual([]);
});

test('y, and its moment ends long after it was due (the program was stopped): nothing is answered', async () => {
  const decided: GateChoice[] = [];
  await on('Deny', decided);
  let later = 0;
  const back = withGateArm(MOMENT, () => performance.now() + later);
  oneRead('y');
  await wait(20);
  later = 60_000;
  await over();
  back();
  expect(decided).toEqual([]);
});

/** A real input: what is written to `send` waits in the system until this process reads it, as a terminal's keys do. */
async function input(onRead: (s: string) => void): Promise<{ send: Socket; close: () => void }> {
  const server = createServer((s) => { s.on('data', (b) => onRead(b.toString())); });
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', () => r()); });
  const send = connect((server.address() as AddressInfo).port, '127.0.0.1');
  await new Promise<void>((r) => { send.once('connect', () => r()); });
  return { send, close: () => { send.destroy(); server.close(); } };
}
test('y, then a busy moment in which the rest of the word arrives: nothing is answered', async () => {
  const decided: GateChoice[] = [];
  await on('Allow once', decided);
  const read: string[] = [];
  const keys = await input((s) => {
    read.push(s);
    oneRead(s);
    if (s !== 'y') return;
    // Busy from the key on, past the end of its moment: that end is due before the next read.
    keys.send.write('es\r');
    const end = performance.now() + MOMENT * 3;
    while (performance.now() < end) { /* busy */ }
  });
  keys.send.write('y');
  await wait(MOMENT * 3);
  await over();
  keys.close();
  expect(read).toEqual(['y', 'es\r']);
  expect(decided).toEqual([]);
});

test('text typed at the card, then the card can be answered again: the time after the text is not cut short', async () => {
  const decided: GateChoice[] = [];
  await on('Allow once', decided);
  GATE_ARM.textMs = MOMENT * 6;
  oneRead('x');
  show({ shut: true });
  await t!.settle();
  show({});
  await t!.settle();
  await to('Allow once');
  await wait(MOMENT * 1.5);
  oneRead('\r');
  await t!.settle();
  expect(decided).toEqual([]);
});

test('y and then Enter while Allow is shut: the card does not say that y answers', async () => {
  const decided: GateChoice[] = [];
  await on('Deny', decided);
  show({ command: 'echo a\u202eb' });
  await over();
  await to('Deny');
  for (const [key, says] of [['y', false], ['n', true]] as const) {
    await over();
    oneRead(key);
    await wait(20);
    oneRead('\r');
    const f = await t!.settle();
    expect(f.includes(strings['agent.gateAlone'].replace('{{key}}', key))).toBe(says);
  }
  expect(decided).toEqual([]);
});

for (const [key, choice] of [['y', 'once'], ['n', 'deny']] as const) {
  test(`${key} and then Enter: the card says how ${key} answers, until it does`, async () => {
    const decided: GateChoice[] = [];
    await on('Allow once', decided);
    const note = strings['agent.gateAlone'].replace('{{key}}', key);
    expect(await t!.settle()).not.toContain(note);
    oneRead(key);
    await wait(20);
    oneRead('\r');
    expect(await t!.settle()).toContain(note);
    await over();
    expect(decided).toEqual([]);
    expect(await t!.settle()).toContain(note);
    oneRead(key);
    expect(await t!.settle()).not.toContain(note);
    await over();
    expect(decided).toEqual([choice]);
  });
}

// Something above the page takes the key: an open tip its Escape, the notices F6.
for (const [name, key] of [['Escape, which closes an open tip', '\x1b'], ['F6, which goes to the notices', '\x1b[17~']] as const) {
  test(`y and then ${name}: nothing is answered`, async () => {
    const decided: GateChoice[] = [];
    await on('Allow once', decided);
    const taken: string[] = [];
    above = { tip: () => taken.push('tip'), notices: () => taken.push('notices') };
    show({});
    await t!.settle();
    oneRead('y');
    await wait(20);
    oneRead(key);
    await over();
    above = null;
    expect(taken).toEqual([key === '\x1b' ? 'tip' : 'notices']);
    expect(at()).toBe('Allow once');
    expect(decided).toEqual([]);
  });
}
