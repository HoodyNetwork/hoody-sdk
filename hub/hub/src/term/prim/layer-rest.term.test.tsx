// How a trapping layer opens focused (it never opens with nothing focused while it has a stop).
//  1. Its first stop is on screen: that stop, also with initialFocus="none" when no child took the focus itself.
//  2. Its first stop is below the fold and the layer has a resting control: the resting control, and the body stays at
//     its top (Enter never acts on a control nobody can see).
//  3. Below the fold and no resting control: the first stop, without scrolling (covered by Overlay 'opens at its top').
//  4. A child that takes the focus itself (autoFocus) keeps it.
//  5. initialFocus="held" (a danger dialog whose only control is its action): nothing is focused until the person
//     moves there, so Enter confirms nothing.
//  6. The layer's own early key rule (onKeyFirst) is behind the arrival guard too.
//  7. The resting control is still off when the layer falls back to it: it takes the focus when it turns on.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState } from 'react';
import { drawTest, type TestTerm } from './testing';
import { Box, FocusRoot, Pressable, Scroll, Text } from './index';
import { Layer, OverlayHost, useLayer } from './Overlay';
import { withArrival } from './arrival';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; });

function Btn({ label, log, autoFocus }: { label: string; log: string[]; autoFocus?: boolean }) {
  return <Pressable onPress={() => log.push(label)} autoFocus={autoFocus}>{({ focused }) => <Text inverse={focused}>[{label}]</Text>}</Pressable>;
}
/** A head control that is the layer's resting control, as the kit Drawer's close button. */
function Close({ log }: { log: string[] }) {
  const layer = useLayer();
  return <Pressable onPress={() => log.push('close')} disabled={layer?.settled === false} {...(layer ? { handle: layer.rest as never } : {})}>{({ focused }) => <Text inverse={focused}>[close]</Text>}</Pressable>;
}
function Panel({ log, rest, fold, initialFocus, auto, first }: { log: string[]; rest?: boolean; fold?: boolean; initialFocus: 'first' | 'none' | 'held'; auto?: boolean; first?: (k: { name: string }) => boolean }) {
  return (
    <FocusRoot><OverlayHost>
      <Layer open kind="modal" place={{ at: 'center', width: 30 }} frameTitle="Panel" initialFocus={initialFocus} onEscape={() => {}} {...(first ? { onKeyFirst: first } : {})}>
        <Scroll followFocus grow={1} shrink={1}>
          {fold ? Array.from({ length: 20 }, (_, i) => <Text key={i}>{`row ${i + 1} .`}</Text>) : null}
          <Btn label="first" log={log} />
          <Btn label="second" log={log} autoFocus={auto} />
        </Scroll>
        {rest ? <Box dir="row" shrink={0}><Close log={log} /></Box> : null}
      </Layer>
    </OverlayHost></FocusRoot>
  );
}
async function open(el: React.ReactElement): Promise<string> {
  t = await drawTest(el, { width: 60, height: 12 });
  await t.settle();
  await new Promise((r) => setTimeout(r, 30));
  await t.settle();
  return t.settle();
}
async function enter(): Promise<void> { t!.mockInput.pressEnter(); await t!.settle(); }

test('the first stop is on screen: it has the focus, with initialFocus "first" and with "none"', async () => {
  undo = withArrival(0);
  for (const mode of ['first', 'none'] as const) {
    const log: string[] = [];
    await open(<Panel log={log} initialFocus={mode} />);
    await enter();
    expect(log).toEqual(['first']);
    t!.renderer.destroy(); t = null;
  }
});

test('the first stop is below the fold: the resting control takes the focus and the body stays at its top', async () => {
  undo = withArrival(0);
  const log: string[] = [];
  const f = await open(<Panel log={log} initialFocus="first" rest fold />);
  expect(f).toContain('row 1 .');
  await enter();
  expect(log).toEqual(['close']);
});

test('a child that took the focus itself keeps it', async () => {
  undo = withArrival(0);
  const log: string[] = [];
  await open(<Panel log={log} initialFocus="first" auto />);
  await enter();
  expect(log).toEqual(['second']);
});

test('the key that opened a layer does not press what it opens on', async () => {
  let now = 1000;
  undo = withArrival(300, () => now);
  const log: string[] = [];
  await open(<Panel log={log} initialFocus="first" />);
  await enter();
  expect(log).toEqual([]);
  now += 500;
  await enter();
  expect(log).toEqual(['first']);
});

test('initialFocus "held": the layer opens with nothing focused, and Tab reaches its control', async () => {
  undo = withArrival(0);
  const log: string[] = [];
  await open(<Panel log={log} initialFocus="held" />);
  await enter();
  expect(log).toEqual([]);
  t!.mockInput.pressTab(); await t!.settle();
  await enter();
  expect(log).toEqual(['first']);
});

test('the layer\'s own early Enter rule waits for the arrival guard as its controls do', async () => {
  let now = 1000;
  undo = withArrival(300, () => now);
  const log: string[] = [];
  await open(<Panel log={log} initialFocus="first" first={(k) => { if (k.name !== 'return') return false; log.push('early'); return true; }} />);
  await enter();
  expect(log).toEqual([]);
  now += 500;
  await enter();
  expect(log).toEqual(['early']);
});

/** A resting control that is off for a while after the layer opened (a drawer's close while its content loads). */
function LateClose({ log }: { log: string[] }) {
  const layer = useLayer();
  const [on, setOn] = useState(false);
  useEffect(() => { const id = setTimeout(() => setOn(true), 150); return () => clearTimeout(id); }, []);
  return <Pressable onPress={() => log.push('close')} disabled={!on} {...(layer ? { handle: layer.rest as never } : {})}>{({ focused }) => <Text inverse={focused}>[close]</Text>}</Pressable>;
}
test('the resting control was off at the fallback: it takes the focus when it turns on', async () => {
  undo = withArrival(0);
  const log: string[] = [];
  await open(
    <FocusRoot><OverlayHost>
      <Layer open kind="modal" place={{ at: 'center', width: 30 }} frameTitle="Panel" initialFocus="first" onEscape={() => {}}>
        <Scroll followFocus grow={1} shrink={1}>
          {Array.from({ length: 20 }, (_, i) => <Text key={i}>{`row ${i + 1} .`}</Text>)}
          <Btn label="first" log={log} />
        </Scroll>
        <Box dir="row" shrink={0}><LateClose log={log} /></Box>
      </Layer>
    </OverlayHost></FocusRoot>,
  );
  await new Promise((r) => setTimeout(r, 250));
  const f = await t!.settle();
  expect(f).toContain('row 1 .');
  await enter();
  // Never the first stop, which is below the fold.
  expect(log).toEqual(['close']);
});
