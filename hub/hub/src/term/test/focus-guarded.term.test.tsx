// The rule of term/prim/focus.ts (onlyByPerson): the focus never lands by itself on a choice that allows (a guarded action,
// as an approval's Allow once). Every way to a focus that is not the person's Tab, F6 or click is gone through here, each
// with a plain control in the same place too: there it must land, so no case is green for another reason.
import { expect, test } from 'bun:test';
import { useState, type ReactElement } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Layer, OverlayHost } from '../prim/Overlay';
import { Box, FocusRoot, Pressable, Text, useFocusControl, useFocusable, type Focusable } from '../prim';

interface State { target: boolean; off: boolean; auto: boolean; other: boolean; otherShown: boolean; active: boolean }
const START: State = { target: true, off: false, auto: false, other: false, otherShown: true, active: true };

let ctl: ReturnType<typeof useFocusControl>, own: Focusable, set: (s: Partial<State>) => void;

function Target({ guarded, off, auto }: { guarded: boolean; off: boolean; auto: boolean }): ReactElement {
  own = useFocusable({ guarded, disabled: off, domId: 'target', ...(auto ? { auto: 'explicit' as const } : {}) });
  return <Box boxRef={own.ref} height={1}><Text>{(own.focused ? '>' : ' ') + 'target'}</Text></Box>;
}
function Inside({ guarded, s }: { guarded: boolean; s: State }): ReactElement {
  ctl = useFocusControl();
  return (
    <Box dir="column">
      {s.other ? <Box hidden={!s.otherShown}><Pressable focusPaint={false}>{({ focused }) => <Text>{(focused ? '>' : ' ') + 'other'}</Text>}</Pressable></Box> : null}
      {s.target ? <Target guarded={guarded} off={s.off} auto={s.auto} /> : null}
    </Box>
  );
}
function Screen({ guarded, first }: { guarded: boolean; first: Partial<State> }): ReactElement {
  const [s, setS] = useState<State>({ ...START, ...first });
  set = (x) => setS((o) => ({ ...o, ...x }));
  return <FocusRoot active={s.active}><Inside guarded={guarded} s={s} /></FocusRoot>;
}

type Go = (step: () => Promise<void>, tab: () => Promise<void>) => Promise<void>;
const WAYS: [name: string, first: Partial<State>, go: Go][] = [
  ['given back by its id', {}, async (step, tab) => { await tab(); const id = ctl.current(); ctl.blur(); await step(); ctl.restore(id); }],
  ['given back while it still has it', {}, async (_step, tab) => { await tab(); ctl.restore(ctl.current()); }],
  ['the first stop', {}, async () => { ctl.focusFirst(); }],
  ['the first stop shown', {}, async () => { ctl.focusFirstShown(); }],
  ['asked for by its id', {}, async () => { ctl.focusDomId('target'); }],
  ['asked for by code', {}, async () => { own.focus(); }],
  ['asked for while off, then on', { off: true }, async (step) => { own.focus(); await step(); set({ off: false }); }],
  ['clicked while off, then on', { off: true }, async (step) => { own.pointer!(); await step(); set({ off: false }); }],
  ['an autoFocus at opening', { auto: true }, async () => {}],
  ['an autoFocus of a later one', { target: false }, async (step) => { await step(); set({ target: true, auto: true }); }],
  ['the keys come back from a layer', {}, async (step, tab) => { await tab(); set({ active: false }); await step(); set({ active: true }); }],
  ['the focused control before it goes', { other: true }, async (_step, tab) => { await tab(); set({ other: false }); }],
  ['the focused control before it is hidden', { other: true }, async (_step, tab) => { await tab(); set({ otherShown: false }); }],
];

for (const [name, first, go] of WAYS) {
  test(`${name}: a plain control gets the focus, a choice that allows does not, and one Tab reaches it`, async () => {
    for (const guarded of [false, true]) {
      const t: TestTerm = await drawTest(<Screen guarded={guarded} first={first} />, { width: 20, height: 4 });
      const step = async () => { for (let i = 0; i < 4; i++) await t.renderOnce(); await t.settle(); };
      const tab = async () => { t.mockInput.pressTab(); await step(); };
      await step();
      await go(step, tab);
      await step();
      const marked = () => t.captureCharFrame().split('\n').filter((l) => l.startsWith('>')).map((l) => l.trim());
      expect({ guarded, on: marked() }).toEqual({ guarded, on: guarded ? [] : ['>target'] });
      if (guarded) { await tab(); expect(marked()).toEqual(['>target']); }
      t.renderer.destroy();
    }
  });
}

// A layer's own scope stays active under a layer over it, so it hears of the close from Overlay.ts, not from `active`.
test('a layer over a layer closes: a plain control keeps the focus, a choice that allows does not, and one Tab reaches it', async () => {
  let over: (open: boolean) => void = () => {};
  function Layers({ guarded }: { guarded: boolean }): ReactElement {
    const [second, setSecond] = useState(false);
    over = setSecond;
    return (
      <>
        <Layer open kind="modal" place={{ at: 'center', width: 30 }} initialFocus="none">
          <Pressable focusPaint={false}>{({ focused }) => <Text>{(focused ? '>' : ' ') + 'first'}</Text>}</Pressable>
          <Target guarded={guarded} off={false} auto={false} />
        </Layer>
        <Layer open={second} kind="modal" place={{ at: 'center', width: 12 }} initialFocus="first">
          <Pressable focusPaint={false}>{({ focused }) => <Text>{(focused ? '>' : ' ') + 'over'}</Text>}</Pressable>
        </Layer>
      </>
    );
  }
  for (const guarded of [false, true]) {
    const t = await drawTest(<FocusRoot><OverlayHost><Layers guarded={guarded} /></OverlayHost></FocusRoot>, { width: 40, height: 12 });
    const step = async () => { await new Promise((r) => setTimeout(r, 30)); await t.settle(); };
    const marked = () => (t.captureCharFrame().match(/>\w+/g) ?? []).filter((m) => m !== '>over');
    await step();
    for (let i = 0; i < 4 && !marked().includes('>target'); i++) { t.mockInput.pressTab(); await step(); }
    expect(marked()).toEqual(['>target']);
    over(true);
    await step();
    expect(t.captureCharFrame()).toContain('>over');
    over(false);
    await step();
    expect({ guarded, on: marked() }).toEqual({ guarded, on: guarded ? [] : ['>target'] });
    if (guarded) { t.mockInput.pressTab(); await step(); expect(marked()).toEqual(['>target']); }
    t.renderer.destroy();
  }
});

test('a first stop that allows is passed over for the next plain one', async () => {
  const t = await drawTest(
    <FocusRoot><Row /></FocusRoot>, { width: 20, height: 4 });
  function Row(): ReactElement {
    ctl = useFocusControl();
    return (
      <Box dir="column">
        <Pressable guarded focusPaint={false}>{({ focused }) => <Text>{(focused ? '>' : ' ') + 'allow'}</Text>}</Pressable>
        <Pressable focusPaint={false}>{({ focused }) => <Text>{(focused ? '>' : ' ') + 'close'}</Text>}</Pressable>
      </Box>
    );
  }
  await t.settle();
  expect(ctl.focusFirst()).toBe(true);
  expect(await t.settle()).toContain('>close');
  t.renderer.destroy();
});
