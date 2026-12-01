// Focus rules that hold while a control is off, removed or focused by the page itself. Every case but 5 fails without
// its rule; case 5 guards a reveal the scroll also makes on its own today.
//  1. A field that turns off under the focus keeps the focus and takes no paste.
//  2. A control that turns off under the focus scrolls nothing: the page stays where the person left it.
//  3. A button that is off and keeps the focus shows both: the disabled look (faint, dimmed, no focus plate) and a
//     focus mark of its own (its brackets in the focus colour, bold), never the look of an enabled or an unfocused one.
//  4. A tab picked by a click carries the focus to the strip the next layout draws, so Right goes on from it.
//  5. focusFirst(…, 'asked') before the layout: the control is brought into view once it has its place.
//  6. focusFirst is the same move as focus(): an earlier ask that waits for a control to turn on ends with it.
//  7. A switch whose change is held keeps the focus while it is off (Space changes nothing), and takes Space again
//     once its change is done.
//  8. A control taller than the view whose top is in view (a tall editor a step opens on) is focused without a scroll:
//     the words above it stay; one whose top is below the fold is brought in at its top.
//  9. A strip of links: the carry outlives the route change (forget), so the next page's same strip takes the focus.
// 10. The focus a closing layer gives back: a layout that moves it before the person acts (a band drawn above it) is
//     followed, so it does not end below the fold (vms delete-pending: the band of a held delete above the table).
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useLayoutEffect, useState } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Pressable, Scroll, Text, useFocusControl, useFocusedNode, type FocusControl } from '../prim';
import { FieldInput } from '../prim/FieldInput';
import { TextAttributes } from '../prim/otui';
import { withArrival } from '../prim/arrival';
import { Button } from '../../kit/controls/Button';
import { Tabs, type TabItem } from '../../kit/controls/Tabs';
import { Switch } from '../../kit/forms/fields';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; });

function OffField({ api }: { api: { off: () => void; value: string } }) {
  const [v, set] = useState('');
  const [off, setOff] = useState(false);
  api.off = () => setOff(true);
  api.value = v;
  return <FocusRoot><FieldInput value={v} onChange={set} autoFocus width={30} disabled={off} /></FocusRoot>;
}
test('a field that turns off under the focus takes no paste', async () => {
  const api = { off: () => {}, value: '' };
  t = await drawTest(<OffField api={api} />, { width: 40, height: 3 });
  await t.mockInput.typeText('ab');
  await t.settle();
  await t.mockInput.pasteBracketedText('X');
  await t.settle();
  expect(api.value).toBe('abX');
  api.off();
  await t.settle();
  await t.mockInput.pasteBracketedText('pasted');
  await t.settle();
  expect(api.value).toBe('abX');
});

type Scrolls = { scrollTop: number; scrollTo(n: number): void };
function OffScroll({ api }: { api: { off: () => void; box: Scrolls | null } }) {
  const [off, setOff] = useState(false);
  api.off = () => setOff(true);
  useFocusedNode((node) => {
    for (let n = node as unknown as { parent?: unknown } | null; n; n = (n.parent as { parent?: unknown } | null | undefined) ?? null) {
      if (typeof (n as { scrollTo?: unknown }).scrollTo === 'function') { api.box = n as unknown as Scrolls; return; }
    }
  });
  return (
    <Scroll followFocus grow={1}>
      {Array.from({ length: 14 }, (_, i) => <Text key={i}>{`line ${i + 1} .`}</Text>)}
      <Pressable onPress={() => {}} disabled={off}>{({ focused }) => <Text inverse={focused}>[save]</Text>}</Pressable>
    </Scroll>
  );
}
test('a control that turns off under the focus scrolls nothing', async () => {
  const api = { off: () => {}, box: null as Scrolls | null };
  t = await drawTest(<FocusRoot><OffScroll api={api} /></FocusRoot>, { width: 40, height: 6 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  let f = await t.settle();
  // Tab brought the button into view.
  expect(f).toContain('[save]');
  expect(api.box).not.toBeNull();
  // The person scrolls back to the top; then the button turns off (its save started).
  api.box!.scrollTo(0);
  f = await t.settle();
  expect(f).toContain('line 1 .');
  api.off();
  await t.settle();
  f = await t.settle();
  expect(f).toContain('line 1 .');
  expect(f).not.toContain('[save]');
});

function OffButton() {
  const [off, setOff] = useState(false);
  return (
    <FocusRoot><Box dir="row" gap={1}>
      <Button autoFocus isDisabled={off} onPress={() => setOff(true)}>Save it</Button>
      <Button isDisabled onPress={() => {}}>Other</Button>
    </Box></FocusRoot>
  );
}
type Sp = { text: string; fg: unknown; bg: unknown; attributes: number };
const spans = (): Sp[] => t!.captureSpans().lines.flatMap((l) => l.spans as unknown as Sp[]);
const col = (c: unknown): string => JSON.stringify(typeof (c as { toInts?: () => number[] })?.toInts === 'function' ? (c as { toInts: () => number[] }).toInts() : c);
/** The span of `word`, and the span of the bracket right before it. */
function look(word: string): { words: Sp; open: Sp } {
  for (const l of t!.captureSpans().lines) {
    const sp = l.spans as unknown as Sp[];
    for (let i = 0; i < sp.length; i++) {
      const k = sp[i]!.text.indexOf(word);
      if (k < 0) continue;
      // The bracket is in the same span (one Text) or ends the span before.
      const open = sp[i]!.text.slice(0, k).trimEnd().endsWith('[') ? sp[i]! : sp[i - 1]!;
      return { words: sp[i]!, open };
    }
  }
  throw new Error(`no span with ${word}`);
}
test('a button that is off and keeps the focus has the disabled look and a focus mark of its own', async () => {
  undo = withArrival(0);
  t = await drawTest(<OffButton />, { width: 40, height: 3 });
  await t.settle();
  // On and focused: the words on the focus plate.
  const plate = col(look('Save it').words.bg);
  expect(look('Save it').words.attributes & TextAttributes.DIM).toBe(0);
  // Off and not focused: the disabled look, nothing of the focus.
  const other = look('Other');
  expect(other.words.attributes & TextAttributes.DIM).not.toBe(0);
  t.mockInput.pressEnter();
  await t.settle(); await t.settle();
  const held = look('Save it');
  // Off and focused, 1: the disabled look (faint and dimmed, as the unfocused off button), not the focus plate.
  expect(held.words.attributes & TextAttributes.DIM).not.toBe(0);
  expect(col(held.words.fg)).toBe(col(other.words.fg));
  expect(col(held.words.bg)).not.toBe(plate);
  // 2: a focus mark that does not depend on the dimmed words: its bracket in the focus colour, bold, undimmed.
  expect(col(held.open.fg)).toBe(plate);
  expect(held.open.attributes & TextAttributes.BOLD).not.toBe(0);
  expect(held.open.attributes & TextAttributes.DIM).toBe(0);
  // 3: never the look of the off button nobody focused (the focus is never invisible).
  expect(col(held.open.fg)).not.toBe(col(other.open.fg));
  expect(spans().length).toBeGreaterThan(0);
});

const tabs: TabItem[] = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }];
/** Each view draws the strip itself (another layout per tab): the strip of the old view goes away with it. */
function Views({ got }: { got: string[] }) {
  const [v, setV] = useState('a');
  const strip = <Tabs label="Views" items={tabs} value={v} onChange={(x) => { got.push(x); setV(x); }}><Text>{`body ${v}`}</Text></Tabs>;
  return <FocusRoot>{v === 'a' ? <Box key="a" dir="column">{strip}</Box> : <Box key={v} dir="column"><Text>head</Text>{strip}</Box>}</FocusRoot>;
}
test('a tab picked by a click carries the focus to the next layout\'s strip', async () => {
  const got: string[] = [];
  t = await drawTest(<Views got={got} />, { width: 60, height: 6 });
  const f = await t.settle();
  const y = f.split('\n').findIndex((l) => l.includes('Beta'));
  await t.mockMouse.click(f.split('\n')[y]!.indexOf('Beta') + 1, y);
  await t.settle(); await t.settle();
  expect(got).toEqual(['b']);
  t.mockInput.pressArrow('right');
  await t.settle();
  expect(got).toEqual(['b', 'c']);
});

function Early({ api }: { api: { ctl: FocusControl | null } }) {
  const ctl = useFocusControl();
  api.ctl = ctl;
  // Asked for in the commit that draws it, before it has a place.
  useEffect(() => { ctl.focusFirst(null, 'asked'); }, [ctl]);
  return (
    <Scroll followFocus grow={1}>
      {Array.from({ length: 14 }, (_, i) => <Text key={i}>{`line ${i + 1} .`}</Text>)}
      <Pressable onPress={() => {}}>{({ focused }) => <Text inverse={focused}>[far]</Text>}</Pressable>
    </Scroll>
  );
}
test('focusFirst asked before the layout: the control is brought into view once it is laid out', async () => {
  const api = { ctl: null as FocusControl | null };
  t = await drawTest(<FocusRoot><Early api={api} /></FocusRoot>, { width: 40, height: 6 });
  await t.settle();
  const f = await t.settle();
  expect(api.ctl!.current()).not.toBeNull();
  expect(f).toContain('[far]');
});

function Later({ api }: { api: { on: () => void; pick: () => void; log: string[] } }) {
  const ctl = useFocusControl();
  const [off, setOff] = useState(true);
  api.on = () => setOff(false);
  api.pick = () => { ctl.focusFirst(null, 'auto'); };
  const mark = (name: string) => (f: boolean) => { if (f) api.log.push(name); };
  return (
    <Scroll followFocus grow={1}>
      {/* Asks for the focus while off (an approval's Deny during its arming moment): the ask waits for it to turn on. */}
      <Pressable autoFocus disabled={off} onPress={() => {}} onFocusChange={mark('early')}>{({ focused }) => <Text inverse={focused}>[early]</Text>}</Pressable>
      {Array.from({ length: 14 }, (_, i) => <Text key={i}>{`line ${i + 1} .`}</Text>)}
      <Pressable onPress={() => {}} onFocusChange={mark('chosen')}>{({ focused }) => <Text inverse={focused}>[chosen]</Text>}</Pressable>
    </Scroll>
  );
}
test('focusFirst ends a waiting ask: the control asked for earlier does not take the focus when it turns on', async () => {
  const api = { on: () => {}, pick: () => {}, log: [] as string[] };
  t = await drawTest(<FocusRoot><Later api={api} /></FocusRoot>, { width: 40, height: 6 });
  await t.settle();
  expect(api.log).toEqual([]);
  // The scope chooses its first stop itself, later than the ask: that choice stands.
  api.pick();
  await t.settle();
  expect(api.log).toEqual(['chosen']);
  api.on();
  await t.settle(); await t.settle();
  expect(api.log).toEqual(['chosen']);
});

function HeldSwitch({ api }: { api: { done: () => void; log: boolean[] } }) {
  const [on, setOn] = useState(true);
  const [held, setHeld] = useState(false);
  api.done = () => setHeld(false);
  return (
    <FocusRoot>
      <Box dir="row"><Switch label="" aria-label="Pause ping-api" autoFocus isSelected={on} isDisabled={held} onChange={(v) => { api.log.push(v); setOn(v); setHeld(true); }} /></Box>
    </FocusRoot>
  );
}
test('a switch whose change is held keeps the focus, and takes Space again once the change is done', async () => {
  undo = withArrival(0);
  const api = { done: () => {}, log: [] as boolean[] };
  t = await drawTest(<HeldSwitch api={api} />, { width: 30, height: 3 });
  await t.settle();
  const plate = col(look('■ on').words.bg);
  t.mockInput.pressKey(' '); await t.settle(); await t.settle();
  expect(api.log).toEqual([false]);
  // Held (off) and focused: the disabled look on its words, the focus on its brackets.
  const held = look('□ off');
  expect(held.words.attributes & TextAttributes.DIM).not.toBe(0);
  expect(col(held.words.bg)).not.toBe(plate);
  expect(col(held.open.fg)).toBe(plate);
  // Held (off): Space changes nothing, and the focus is still on the switch.
  t.mockInput.pressKey(' '); await t.settle();
  expect(api.log).toEqual([false]);
  api.done();
  await t.settle(); await t.settle();
  t.mockInput.pressKey(' '); await t.settle(); await t.settle();
  expect(api.log).toEqual([false, true]);
});

function TallStep({ api, above }: { api: { ctl: FocusControl | null }; above: number }) {
  const ctl = useFocusControl();
  api.ctl = ctl;
  return (
    <Scroll followFocus grow={1}>
      <Text>Write the code</Text>
      {Array.from({ length: above }, (_, i) => <Text key={i}>{`note ${i + 1} .`}</Text>)}
      <Pressable onPress={() => {}}>{({ focused }) => <Box dir="column" height={12}><Text inverse={focused}>[editor top]</Text></Box>}</Pressable>
    </Scroll>
  );
}
test('a control taller than the view, its top in view: focused without a scroll; its top below the fold: brought in', async () => {
  for (const [above, stays] of [[1, true], [9, false]] as const) {
    const api = { ctl: null as FocusControl | null };
    t = await drawTest(<FocusRoot><TallStep api={api} above={above} /></FocusRoot>, { width: 40, height: 6 });
    await t.settle();
    api.ctl!.focusFirst(null, 'asked');
    await t.settle(); await t.settle();
    const f = await t.settle();
    expect(f).toContain('[editor top]');
    expect(f.includes('Write the code')).toBe(stays);
    t.renderer.destroy(); t = null;
  }
});

/** As Views, and each view change is a new page: the scope forgets in the commit that draws it (as the shell does). */
function RoutedViews({ got }: { got: string[] }) {
  const [v, setV] = useState('a');
  return <FocusRoot><Forget mark={v} />{v === 'a' ? <Box key="a" dir="column"><Tabs label="Views" items={tabs} value={v} onChange={(x) => { got.push(x); setV(x); }}><Text>{`body ${v}`}</Text></Tabs></Box> : <Box key={v} dir="column"><Text>head</Text><Tabs label="Views" items={tabs} value={v} onChange={(x) => { got.push(x); setV(x); }}><Text>{`body ${v}`}</Text></Tabs></Box>}</FocusRoot>;
}
function Forget({ mark }: { mark: string }): null {
  const ctl = useFocusControl();
  useLayoutEffect(() => { ctl.forget(); }, [mark, ctl]);
  return null;
}
test('a strip of links carries the focus over the route change: after forget() the next page\'s strip goes on', async () => {
  for (const routed of [false, true]) {
    const got: string[] = [];
    t = await drawTest(routed ? <RoutedViews got={got} /> : <Views got={got} />, { width: 60, height: 6 });
    await t.settle();
    t.mockInput.pressTab(); await t.settle();
    t.mockInput.pressArrow('right'); await t.settle(); await t.settle();
    expect(got).toEqual(['b']);
    t.mockInput.pressArrow('right'); await t.settle();
    // The strip drawn by the next layout goes on, in one page and across a route change (a strip of links).
    expect(got).toEqual(['b', 'c']);
    t.renderer.destroy(); t = null;
  }
});

function CoveredInner({ api, above }: { api: { ctl: FocusControl | null }; above: number }) {
  api.ctl = useFocusControl();
  return (
    <Scroll followFocus grow={1}>
      <Text>page top</Text>
      {Array.from({ length: above }, (_, i) => <Text key={i}>{`band ${i + 1} .`}</Text>)}
      <Pressable onPress={() => {}}>{({ focused }) => <Text inverse={focused}>[target]</Text>}</Pressable>
    </Scroll>
  );
}
function Covered({ api }: { api: { ctl: FocusControl | null; cover: () => void; uncover: () => void; band: () => void } }) {
  const [active, setActive] = useState(true);
  const [above, setAbove] = useState(0);
  api.cover = () => setActive(false);
  api.uncover = () => setActive(true);
  api.band = () => setAbove(8);
  return <FocusRoot active={active}><CoveredInner api={api} above={above} /></FocusRoot>;
}
test('the focus a closing layer gives back stays in view when a band drawn after it pushes it down', async () => {
  const api = { ctl: null as FocusControl | null, cover: () => {}, uncover: () => {}, band: () => {} };
  t = await drawTest(<Covered api={api} />, { width: 40, height: 6 });
  await t.settle();
  api.ctl!.focusFirst(null, 'asked');
  await t.settle(); await t.settle();
  // A layer over the page (a delete dialog), then it goes: the page's focus is on screen at that moment.
  api.cover(); await t.settle();
  api.uncover(); await t.settle();
  // The answer's band is drawn above the control a moment later, before the person does anything.
  api.band();
  await t.settle(); await t.settle();
  expect(await t.settle()).toContain('[target]');
});
