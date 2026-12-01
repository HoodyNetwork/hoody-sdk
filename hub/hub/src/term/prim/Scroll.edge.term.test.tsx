// A Scroll whose content fits its view only at the full width: its words are three rows of 20 cells, and more rows
// once the bar has taken a cell. After one taller paint (a row that then goes away) the bar must not stay: the
// content fits without it, and with it the words would wrap, be a row too tall and keep the bar for good.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from './testing';
import { Box, FocusRoot, Scroll, Text } from './index';
import { measurementsPending } from './measuring';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const WORDS = Array.from({ length: 3 }, () => 'abcd abcd abcd abcde').join(' ');
test('content that fits without the bar draws without it, however the page got there', async () => {
  let setExtra: (v: boolean) => void = () => undefined;
  let scroll: { verticalScrollBar: { visible: boolean }; scrollHeight: number; viewport: { width: number } } | null = null;
  function Page({ start }: { start: boolean }) {
    const [extra, set] = useState(start);
    setExtra = set;
    return (
      <FocusRoot>
        <Box dir="column" width={20} height={3}>
          <Scroll dir="column" grow={1} scrollRef={(n) => { if (n) scroll = n as never; }}>
            <Text>{WORDS}</Text>
            {extra ? <Text>one more row</Text> : null}
          </Scroll>
        </Box>
      </FocusRoot>
    );
  }
  // Opened as it ends up: three rows, no bar.
  t = await drawTest(<Page start={false} />, { width: 24, height: 5 });
  const direct = await t.settle();
  expect(scroll!.verticalScrollBar.visible).toBe(false);
  expect(scroll!.scrollHeight).toBe(3);
  t.renderer.destroy();
  // Opened one row taller (the bar shows), then the row goes: the same frame as opened directly.
  t = await drawTest(<Page start />, { width: 24, height: 5 });
  await t.settle();
  expect(scroll!.verticalScrollBar.visible).toBe(true);
  setExtra(false);
  await t.settle();
  const after = await t.settle();
  expect(scroll!.verticalScrollBar.visible).toBe(false);
  expect(after).toBe(direct);
});

test('content that needs the bar keeps it, and the frame is still (no bar going on and off)', async () => {
  let scroll: { verticalScrollBar: { visible: boolean } } | null = null;
  t = await drawTest(
    <FocusRoot>
      <Box dir="column" width={20} height={3}>
        <Scroll dir="column" grow={1} scrollRef={(n) => { if (n) scroll = n as never; }}>
          <Text>{`${WORDS} ${WORDS}`}</Text>
        </Scroll>
      </Box>
    </FocusRoot>, { width: 24, height: 5 });
  const first = await t.settle();
  expect(scroll!.verticalScrollBar.visible).toBe(true);
  const frames = new Set<string>();
  for (let i = 0; i < 40; i++) { await t.renderOnce(); frames.add(t.captureCharFrame()); await new Promise((r) => setTimeout(r, 5)); }
  expect([...frames]).toEqual([first]);
  expect(scroll!.verticalScrollBar.visible).toBe(true);
});

test('a list far taller than its view never draws a frame without its bar, as it grows', async () => {
  let scroll: { verticalScrollBar: { visible: boolean } } | null = null;
  let setRows: (n: number) => void = () => undefined;
  function List() {
    const [rows, set] = useState(12);
    setRows = set;
    return (
      <FocusRoot>
        <Box dir="column" width={20} height={4}>
          <Scroll dir="column" grow={1} scrollRef={(n) => { if (n) scroll = n as never; }}>
            {Array.from({ length: rows }, (_, i) => <Text key={i}>{`row ${i}`}</Text>)}
          </Scroll>
        </Box>
      </FocusRoot>
    );
  }
  t = await drawTest(<List />, { width: 24, height: 6 });
  await t.settle();
  expect(scroll!.verticalScrollBar.visible).toBe(true);
  const seen = new Set<boolean>();
  for (const rows of [13, 14, 15]) {
    setRows(rows);
    for (let i = 0; i < 6; i++) { await t.renderOnce(); seen.add(scroll!.verticalScrollBar.visible); await new Promise((r) => setTimeout(r, 2)); }
  }
  expect([...seen]).toEqual([true]);
});

test('at the end of a page whose words wrap a row taller with the bar: the bar returns and the end stays in view', async () => {
  type Geo = { verticalScrollBar: { visible: boolean }; scrollHeight: number; scrollTop: number; viewport: { height: number } };
  let scroll: Geo | null = null;
  let setEnds: (n: number) => void = () => undefined;
  function Page() {
    const [n, set] = useState(3);
    setEnds = set;
    return (
      <FocusRoot>
        <Box dir="column" width={20} height={3}>
          <Scroll dir="column" grow={1} scrollRef={(x) => { if (x) scroll = x as never; }}>
            <Text>{WORDS}</Text>
            {Array.from({ length: n }, (_, i) => <Text key={i}>{`end ${i}`}</Text>)}
          </Scroll>
        </Box>
      </FocusRoot>
    );
  }
  t = await drawTest(<Page />, { width: 24, height: 5 });
  await t.settle();
  scroll!.scrollTop = 100;
  await t.settle();
  // Two rows go: the content is two rows over, so its bar is asked. Without the bar the words are a row shorter and
  // the place is clamped a row up; the content still does not fit, the bar is back and so is the place.
  setEnds(1);
  let owed = 0;
  for (let i = 0; i < 6; i++) { await t.renderOnce(); owed = Math.max(owed, measurementsPending()); }
  await t.settle();
  const frame = await t.settle();
  expect(scroll!.verticalScrollBar.visible, frame).toBe(true);
  expect(scroll!.scrollTop, frame).toBe(scroll!.scrollHeight - scroll!.viewport.height);
  expect(frame).toContain('end 0');
  // While the bar was asked the frame was not final: a measurement was owed, so nothing settled on it.
  expect(owed).toBeGreaterThan(0);
});
