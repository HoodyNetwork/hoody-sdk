// GateCard.term: the moment in which a new request takes no answer starts when the request has been drawn, not when it was made. The
// first drawing is held back here by a second on the guard's own clock, so nothing depends on how fast the machine is.
import { afterEach, expect, test } from 'bun:test';
import { Activity, useLayoutEffect, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { withArrival } from '../../term/prim/arrival';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { GateCard, type GateChoice, type GateView } from './GateCard';
import { withGateArm } from './gateArm';

const GATE: GateView = { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'npm run build' } };
const SLOW = 1000;
const undo: Array<() => void> = [];
let now = 1_000;
let t: TestTerm | null = null;
/** Hides the page and shows it again, as the shell does with a page it keeps. */
let page: (mode: 'visible' | 'hidden') => void = () => {};
afterEach(() => { t?.renderer.destroy(); t = null; for (const f of undo.splice(0)) f(); });

/** A request comes while the page is slow: it is made, and its first frame is drawn a second later. The clock then stands at that frame. */
async function arrives(before: () => void = () => {}): Promise<{ decided: GateChoice[]; frame: string }> {
  undo.push(withGateArm(600, () => now), withArrival(0));
  const decided: GateChoice[] = [];
  let show: () => void = () => {}, made = false, held = false;
  function Card() {
    useLayoutEffect(() => { made = true; }, []);
    return <GateCard gate={GATE} pending={false} unknown={false} typing={false} onDecide={(c) => decided.push(c)} onAnswer={() => {}} onCheck={() => {}} />;
  }
  function Host() {
    const [on, setOn] = useState(false);
    const [mode, setMode] = useState<'visible' | 'hidden'>('visible');
    show = () => setOn(true);
    page = setMode;
    return <Activity mode={mode}><Box width={78} dir="column">{on ? <Card /> : null}</Box></Activity>;
  }
  t = await drawTest(<FocusRoot><Host /></FocusRoot>, { width: 80, height: 22 });
  const slow = (): void => { if (made && !held) { held = true; now += SLOW; } };
  t.renderer.addPostProcessFn(slow);
  before();
  show();
  const frame = await t.settle();
  expect(held).toBe(true);
  expect(frame).toContain('Allow once');
  return { decided, frame };
}

const at = (): string | undefined => focusedNode(semanticsOf(t!.renderer as never))?.name;
async function toAllow(): Promise<void> {
  for (let i = 0; i < 8 && at() !== 'Allow once'; i++) { t!.mockInput.pressTab({ shift: true }); await t!.settle(); }
  expect(at()).toBe('Allow once');
}
async function clickAllow(): Promise<void> {
  const rows = (await t!.settle()).split('\n'), y = rows.findIndex((r) => r.includes('[Allow once'));
  await t!.mockMouse.click(rows[y]!.indexOf('[Allow once') + 2, y);
  await t!.settle();
}

for (const resized of [false, true]) {
  test(`frames that never reach the terminal lock nothing for good${resized ? ', the window resized meanwhile' : ''}: the answers count 600 ms after the next one that does`, async () => {
    let lost = true;
    const { decided } = await arrives(() => {
      const emit = t!.renderer.emit.bind(t!.renderer);
      t!.renderer.emit = ((name: string, ...rest: unknown[]) => (name === 'frame' && lost ? false : (emit as (...a: unknown[]) => boolean)(name, ...rest))) as never;
    });
    await toAllow();
    now += 60_000;
    await clickAllow();
    expect(decided).toEqual([]);
    if (resized) t!.resize(60, 20);
    lost = false;
    await t!.settle();
    now += 550;
    await clickAllow();
    expect(decided).toEqual([]);
    now += 100;
    if (resized) await clickAllow();
    else { t!.mockInput.pressEnter(); await t!.settle(); }
    expect(decided).toEqual(['once']);
  });
}

test('a page hidden before its request was drawn and shown again: the answers count 600 ms after it is drawn, for Enter too', async () => {
  let lost = true;
  const { decided } = await arrives(() => {
    const emit = t!.renderer.emit.bind(t!.renderer);
    t!.renderer.emit = ((name: string, ...rest: unknown[]) => (name === 'frame' && lost ? false : (emit as (...a: unknown[]) => boolean)(name, ...rest))) as never;
  });
  await toAllow();
  page('hidden');
  await t!.settle();
  lost = false;
  now += 60_000;
  page('visible');
  expect(await t!.settle()).toContain('Allow once');
  now += 550;
  await clickAllow();
  expect(decided).toEqual([]);
  now += 100;
  await toAllow();
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual(['once']);
});

for (const [after, answers] of [[50, false], [300, false], [550, false], [650, true]] as const) {
  test(`Shift+Tab to Allow once and Enter ${after} ms after the request is drawn: ${answers ? 'answers' : 'answers nothing'}`, async () => {
    const { decided } = await arrives();
    await toAllow();
    now += after;
    t!.mockInput.pressEnter();
    await t!.settle();
    expect(decided).toEqual(answers ? ['once'] : []);
  });

  test(`a click on Allow once ${after} ms after the request is drawn: ${answers ? 'answers' : 'answers nothing'}`, async () => {
    const { decided } = await arrives();
    now += after;
    await clickAllow();
    expect(decided).toEqual(answers ? ['once'] : []);
  });
}

for (const [key, press] of [['Space', () => t!.mockInput.pressKey(' ')], ['y', () => t!.mockInput.pressKey('y')]] as const) for (const [after, answers] of [[550, false], [650, true]] as const) {
  test(`${key} on Allow once ${after} ms after the request is drawn: ${answers ? 'answers' : 'answers nothing'}`, async () => {
    const { decided } = await arrives();
    await toAllow();
    now += after;
    press();
    await t!.settle();
    // A letter answers once nothing has followed it for a moment.
    await new Promise((r) => { setTimeout(r, 800); });
    await t!.settle();
    expect(decided).toEqual(answers ? ['once'] : []);
  });
}

test('a click that came too early puts the keyboard on the button: an Enter right behind it answers nothing, one after the button was drawn so does', async () => {
  let lost = false;
  const { decided } = await arrives(() => {
    const emit = t!.renderer.emit.bind(t!.renderer);
    t!.renderer.emit = ((name: string, ...rest: unknown[]) => (name === 'frame' && lost ? false : (emit as (...a: unknown[]) => boolean)(name, ...rest))) as never;
  });
  now += 550;
  // The button's focus is not on the screen from here on.
  lost = true;
  await clickAllow();
  expect(at()).toBe('Allow once');
  now += 100;
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual([]);
  lost = false;
  await t!.settle();
  now += 650;
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(decided).toEqual(['once']);
});

test('a frame that did not reach the terminal is asked for again, where nothing else on the page moves', async () => {
  let lost = true, asked = 0;
  await arrives(() => {
    const emit = t!.renderer.emit.bind(t!.renderer), ask = t!.renderer.requestRender.bind(t!.renderer);
    t!.renderer.emit = ((name: string, ...rest: unknown[]) => (name === 'frame' && lost ? false : (emit as (...a: unknown[]) => boolean)(name, ...rest))) as never;
    t!.renderer.requestRender = () => { asked++; ask(); };
  });
  asked = 0;
  await new Promise((r) => { setTimeout(r, 900); });
  expect(asked).toBeGreaterThanOrEqual(2);
  lost = false;
  await t!.settle();
  asked = 0;
  await new Promise((r) => { setTimeout(r, 600); });
  expect(asked, 'once it is on the screen nothing is asked for').toBe(0);
});

test('an Enter that comes in one burst with the key that leads to the button answers nothing, however long the request stands', async () => {
  const { decided } = await arrives();
  now += 60_000;
  for (let i = 0; i < 8; i++) { t!.mockInput.pressTab({ shift: true }); t!.mockInput.pressEnter(); }
  await t!.settle();
  expect(decided).toEqual([]);
});
