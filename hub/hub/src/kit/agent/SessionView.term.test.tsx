// SessionView.term: the transcript follows the end while the reader is there, never moves under a reader who scrolled
// up (a "New messages below" line instead), mounts only a window of a long chat, and wires gates to the source.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { Layer } from '@term/kit';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { chatEnd, endShown } from '../endShown';
import { SessionView } from './SessionView';
import { DEMO_SCRIPT, longScript, scriptedSource } from './scriptedSource.fixture';
import { estimateRows, windowOf } from './sessionWindow';
import { GATE_ARM, withGateArm } from './gateArm';

let restore: (() => void) | null = null;
afterEach(() => { restore?.(); restore = null; });

const mount = (src: ReturnType<typeof scriptedSource>, typing = true) => (
  <FocusRoot>
    <Box dir="column" width={80} height={24}><SessionView source={src} size="l" typing={typing} /></Box>
  </FocusRoot>
);

test('the demo chat: message, steps, reply with table and code, then the approval card in view', async () => {
  restore = withGateArm(0);
  const src = scriptedSource(DEMO_SCRIPT);
  const t = await drawTest(mount(src), { width: 80, height: 24 });
  src.drain();
  const f = await t.settle();
  // Followed to the end: the approval card is on screen.
  expect(f).toContain('! Needs you');
  expect(f).toContain('systemctl --user restart web');
  expect(f).not.toContain('New messages below');
  t.renderer.destroy();
});

test('scrolled up while it streams: the view stays put and says new messages are below; End comes back', async () => {
  const src = scriptedSource([...longScript(6, 6), { k: 'reply', text: 'streamed '.repeat(200), chunk: 30 }]);
  const t = await drawTest(mount(src, true), { width: 80, height: 24 });
  for (let i = 0; i < 13; i++) src.tick();
  await t.settle();
  t.mockInput.pressKey('pageup' as never);
  t.mockInput.pressKey('\x1b[5~' as never);
  let f = await t.settle();
  const before = f.split('\n').slice(0, 10).join('\n');
  for (let i = 0; i < 5; i++) src.tick();
  f = await t.settle();
  expect(f.split('\n').slice(0, 10).join('\n')).toBe(before);
  expect(f).toContain('New messages below');
  t.mockInput.pressKey('\x1b[6~' as never);
  for (let i = 0; i < 20; i++) t.mockInput.pressKey('\x1b[6~' as never);
  f = await t.settle();
  src.tick();
  f = await t.settle();
  expect(f).not.toContain('New messages below');
  t.renderer.destroy();
});

test('a long chat mounts a window only', async () => {
  const src = scriptedSource(longScript(200, 25));
  src.drain();
  const t = await drawTest(mount(src), { width: 80, height: 24 });
  const f = await t.settle();
  expect(f).toContain('answer 200');
  // Count drawn block boxes: far fewer than 400 blocks.
  let boxes = 0;
  const walk = (n: { getChildren?: () => unknown[] }) => { boxes++; for (const c of n.getChildren?.() ?? []) walk(c as never); };
  walk(t.renderer.root as never);
  expect(boxes).toBeLessThan(600);
  t.renderer.destroy();
});

test('windowOf / estimateRows', () => {
  expect(windowOf([10, 10, 10, 10, 10], 20, 10)).toEqual({ from: 1, to: 3 });
  expect(windowOf([], 0, 10)).toEqual({ from: 0, to: -1 });
  expect(windowOf([5, 5], 500, 10)).toEqual({ from: 0, to: 1 });
  expect(estimateRows({ k: 'line', key: 'x', text: 'a', tone: 'muted' }, 80)).toBe(2);
});

test('deciding from the transcript reaches the source', async () => {
  restore = withGateArm(0);
  const src = scriptedSource(DEMO_SCRIPT);
  src.drain();
  const t = await drawTest(mount(src, false), { width: 80, height: 24 });
  await t.settle();
  t.mockInput.pressEnter(); // the focus arrived on the card itself: Enter decides nothing
  await t.settle();
  expect(src.recorded.decide).toEqual([]);
  const at = (): string | undefined => focusedNode(semanticsOf(t.renderer as never))?.name;
  for (let i = 0; i < 6 && at() !== 'Deny'; i++) { t.mockInput.pressTab(); await t.settle(); }
  expect(at()).toBe('Deny');
  t.mockInput.pressEnter();
  await t.settle();
  expect(src.recorded.decide.map((d) => d.d.choice)).toEqual(['deny']);
  expect(await t.settle()).toContain('✗ Denied');
  t.renderer.destroy();
});

test('two approvals, one goes: a click on its way to it does not answer the one that moves to its place; one that arrives holds up nothing', async () => {
  let now = 1000;
  // No wait of the cards' own while they are drawn: they have stood there for long. After that, the real one.
  restore = withGateArm(0, () => now);
  const script = scriptedSource(DEMO_SCRIPT);
  script.drain();
  const base = script.snapshot(), first = base.gates[0]!;
  const other = (id: string) => ({ ...first, key: id, ref: { id, generation: 1 } });
  let s = { ...base, gates: [first, other('g2')] };
  const subs = new Set<() => void>(), decided: string[] = [];
  const src = {
    ...script, snapshot: () => s, subscribe: (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; },
    decide: (ref: { id: string }) => { decided.push(ref.id); return Promise.resolve({ k: 'done' as const }); },
  } as unknown as typeof script;
  const t = await drawTest(<FocusRoot><Box dir="column" width={80} height={70}><SessionView source={src} size="l" typing /></Box></FocusRoot>, { width: 80, height: 70 });
  const show = async (gates: typeof s.gates) => { s = { ...s, gates }; subs.forEach((f) => f()); await t.settle(); };
  const allow = async () => {
    const rows = (await t.settle()).split('\n'), y = rows.findIndex((r) => r.includes('[Allow once'));
    expect(y).toBeGreaterThan(-1);
    await t.mockMouse.click(rows[y]!.indexOf('[Allow once') + 3, y);
    await t.settle();
  };
  await t.settle();
  GATE_ARM.ms = 600;
  now += 5000;
  await show([other('g2')]);
  now += 100;
  await allow();
  expect(decided).toEqual([]);
  now += 600;
  await show([other('g2'), other('g3')]);
  now += 100;
  await allow();
  expect(decided).toEqual(['g2']);
  t.renderer.destroy();
});

/** The demo chat with its turn still running and what `o` says instead. */
const drawnWith = async (o: Record<string, unknown>, stop = false) => {
  const script = scriptedSource(DEMO_SCRIPT);
  script.drain();
  const base = script.snapshot();
  const s = { ...base, gates: [], facts: { ...base.facts, turn: true, gate: 'none', state: 'running' }, ...o };
  const src = { ...script, snapshot: () => s, subscribe: () => () => {} } as unknown as typeof script;
  const t = await drawTest(<FocusRoot><Box dir="column" width={80} height={24}><SessionView source={src} size="l" {...(stop ? { stop: { busy: false, onPress: () => {} } } : {})} /></Box></FocusRoot>, { width: 80, height: 24 });
  const rows = (await t.settle()).split('\n');
  t.renderer.destroy();
  return rows;
};

test('a workflow with a long name: its line ends in "…" and Stop stays whole at the end of the row', async () => {
  const name = 'quarterly-accounts-reconciliation-and-report-for-every-shop';
  const step = { k: 'steps', key: 't9', label: '1 step', state: 'running', rows: [{ id: 'a', state: 'running', verb: 'Run', summary: 'npm run test:checkout' }] };
  for (const blocks of [[], [step]]) {
    const row = (await drawnWith({ blocks, work: 'thinking', workOn: `Running ${name}, step 2 of 3` }, true)).find((r) => r.includes('Running quarterly'));
    expect(row).toContain('…');
    expect(row).toContain('[Stop]');
  }
  const short = (await drawnWith({ blocks: [], work: 'thinking', workOn: 'Running nightly-check, step 2 of 3' }, true)).find((r) => r.includes('Running nightly-check'));
  expect(short).toContain('Running nightly-check, step 2 of 3');
  expect(short).toContain('[Stop]');
});

test('your message whose text the page lost by a reload is its line alone, right under who wrote it: no empty row', async () => {
  const under = async (text: string) => {
    const rows = await drawnWith({ blocks: [{ k: 'user', key: 'u', text, at: 1000, note: { text: 'Reached the agent.' } }] });
    return rows.findIndex((r) => r.includes('Reached the agent.')) - rows.findIndex((r) => r.includes('You'));
  };
  expect(await under('')).toBe(1);
  expect(await under('Also add a README')).toBe(2);
});

test('a line that leads somewhere has its button beside it, under it only where both do not fit', async () => {
  const line = (text: string) => ({ k: 'line', key: 'r1', tone: 'muted', run: true, text, link: { label: 'Open run', href: '/ai/auto/workflows?view=runs&runsel=r1' } });
  const of = async (text: string) => { const rows = await drawnWith({ blocks: [line(text)] }); return [rows.findIndex((r) => r.includes('Workflow')), rows.findIndex((r) => r.includes('Open run'))]; };
  const [a, b] = await of('Workflow nightly-check finished in 42 s');
  expect(a).toBeGreaterThan(-1);
  expect(b).toBe(a!);
  const [c, d] = await of('Workflow quarterly-accounts-reconciliation-and-report-for-every-shop finished in 2 h 0 m');
  expect(c).toBeGreaterThan(-1);
  expect(d).toBeGreaterThan(c!);
});

test("two approvals wait: Stop stands at the end of the row that says so, and a click on it stops the turn", async () => {
  const script = scriptedSource(DEMO_SCRIPT);
  script.drain();
  const base = script.snapshot(), first = base.gates[0]!;
  const s = { ...base, gates: [first, { ...first, key: 'g2', ref: { id: 'g2', generation: 1 } }] };
  const src = { ...script, snapshot: () => s, subscribe: () => () => {} } as unknown as typeof script;
  let stops = 0;
  const t = await drawTest(<FocusRoot><Box dir="column" width={80} height={70}><SessionView source={src} size="l" typing stop={{ busy: false, onPress: () => { stops += 1; } }} /></Box></FocusRoot>, { width: 80, height: 70 });
  const rows = (await t.settle()).split('\n'), y = rows.findIndex((r) => r.includes('[Show]'));
  expect(y).toBeGreaterThan(-1);
  expect(rows[y]).toContain('[Stop]');
  expect(rows.filter((r) => r.includes('[Stop]'))).toHaveLength(1);
  await t.mockMouse.click(rows[y]!.indexOf('[Stop]') + 2, y);
  await t.settle();
  expect(stops).toBe(1);
  t.renderer.destroy();
});

test('a Stop is on its way while an approval waits: a click on Allow once decides nothing; a Stop without an answer gives the choice back, and it is sent once', async () => {
  // No wait of the cards' own: only the lock under test holds the click up.
  restore = withGateArm(0, () => 1000);
  const script = scriptedSource(DEMO_SCRIPT);
  script.drain();
  const base = script.snapshot(), first = base.gates[0]!;
  let s = { ...base, gates: [first] };
  const subs = new Set<() => void>();
  let decided = 0;
  const src = {
    ...script, snapshot: () => s, subscribe: (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; },
    decide: () => { decided += 1; s = { ...s, gates: [{ ...first, decision: 'sending' as const }] }; subs.forEach((f) => f()); return new Promise(() => undefined); },
  } as unknown as typeof script;
  let set: (v: { busy: boolean; unknown?: boolean }) => void = () => undefined;
  function Host() {
    const [stop, setStop] = useState<{ busy: boolean; unknown?: boolean }>({ busy: false });
    set = setStop;
    return <SessionView source={src} size="l" typing stop={{ ...stop, onPress: () => undefined }} />;
  }
  const t = await drawTest(<FocusRoot><Box dir="column" width={80} height={70}><Host /></Box></FocusRoot>, { width: 80, height: 70 });
  // Where the button Allow once stands now (the card's sentence names it too): the click is aimed there, whatever is drawn when it lands.
  const click = async () => {
    const rows = (await t.settle()).split('\n'), y = rows.findIndex((r) => /\[[^\]]*Allow once/.test(r));
    expect(y).toBeGreaterThan(-1);
    await t.mockMouse.click(rows[y]!.indexOf('Allow once') + 3, y);
    await t.settle();
  };
  await t.settle();
  set({ busy: true });
  await click();
  expect(decided).toBe(0);
  set({ busy: true, unknown: true });
  await click();
  expect(decided).toBe(1);
  await click();
  expect(decided).toBe(1);
  t.renderer.destroy();
});

test('the source says the turn is stopping: a click on Allow once decides nothing, but a helper\'s request is answered; once the source says so no longer the card is open', async () => {
  restore = withGateArm(0, () => 1000);
  const script = scriptedSource(DEMO_SCRIPT);
  script.drain();
  const base = script.snapshot(), first = base.gates[0]!;
  const decidedWith = async (gate: typeof first, phase?: 'stopping') => {
    let decided = 0;
    const s = { ...base, gates: [gate], ...(phase ? { activity: { phase } } : {}) };
    const src = { ...script, snapshot: () => s, subscribe: () => () => {}, decide: () => { decided += 1; return new Promise(() => undefined); } } as unknown as typeof script;
    // As after a chat is opened again: Stop is held, its outcome not known.
    const t = await drawTest(<FocusRoot><Box dir="column" width={80} height={70}><SessionView source={src} size="l" typing stop={{ busy: true, unknown: true, onPress: () => undefined }} /></Box></FocusRoot>, { width: 80, height: 70 });
    const rows = (await t.settle()).split('\n'), y = rows.findIndex((r) => /\[[^\]]*Allow once/.test(r));
    expect(y).toBeGreaterThan(-1);
    await t.mockMouse.click(rows[y]!.indexOf('Allow once') + 3, y);
    await t.settle();
    t.renderer.destroy();
    return decided;
  };
  expect(await decidedWith(first, 'stopping')).toBe(0);
  expect(await decidedWith({ ...first, helper: true, helperName: 'scout' }, 'stopping')).toBe(1);
  expect(await decidedWith(first)).toBe(1);
});

test('End from outside the transcript (nothing focused, or an empty composer) jumps to the newest in one press', async () => {
  const src = scriptedSource([...longScript(6, 6), { k: 'reply', text: 'streamed '.repeat(200), chunk: 30 }]);
  const t = await drawTest(mount(src, true), { width: 80, height: 24 });
  for (let i = 0; i < 13; i++) src.tick();
  await t.settle();
  for (let i = 0; i < 3; i++) t.mockInput.pressKey('\x1b[5~' as never);
  await t.settle();
  for (let i = 0; i < 3; i++) src.tick();
  expect(await t.settle()).toContain('New messages below');
  t.mockInput.pressKey('\x1b[F' as never);
  await t.settle();
  src.tick();
  expect(await t.settle()).not.toContain('New messages below');
  t.renderer.destroy();
});

test('its end counts as shown where it stands on the screen: on the page, also in a full-screen layer, not behind one', async () => {
  const src = scriptedSource(longScript(2, 2));
  src.drain();
  const name = chatEnd(src.ref as never);
  let cover: (on: 'no' | 'other' | 'itself' | 'under') => void = () => {};
  function Screen() {
    const [on, set] = useState<'no' | 'other' | 'itself' | 'under'>('no');
    cover = set;
    const chat = <SessionView source={src} size="l" typing={false} />;
    return (
      <FocusRoot>
        <Box dir="column" width={80} height={24}>{(on === 'no' || on === 'other') && chat}</Box>
        {on !== 'no' && <Layer open kind="modal" place={{ at: 'full' }} frame="none" onEscape={() => {}} initialFocus="none" sem={{ role: 'complementary', name: 'Ask' }}>{on === 'other' ? <Text>another chat</Text> : chat}</Layer>}
        {on === 'under' && <Layer open kind="modal" place={{ at: 'full' }} frame="none" onEscape={() => {}} initialFocus="none" sem={{ role: 'dialog', name: 'Too small' }}><Text>too small</Text></Layer>}
      </FocusRoot>
    );
  }
  const t = await drawTest(<Screen />, { width: 80, height: 24 });
  await t.settle();
  expect(endShown(name)).toBe(true);
  cover('other');
  expect(await t.settle()).toContain('another chat');
  expect(endShown(name)).toBe(false);
  cover('itself');
  await t.settle();
  expect(endShown(name)).toBe(true);
  cover('under');
  expect(await t.settle()).toContain('too small');
  expect(endShown(name)).toBe(false);
  cover('no');
  await t.settle();
  expect(endShown(name)).toBe(true);
  t.renderer.destroy();
});
