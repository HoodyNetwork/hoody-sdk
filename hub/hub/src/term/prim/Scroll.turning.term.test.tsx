// A Scroll around content that chooses its height by its width: at the full width it shows more rows than the view holds, one cell
// narrower it fits. The bar comes for the first and goes for the second, so without a hold it came and went without end, and the
// page drew itself for good (Bots in a terminal of 120x40). Every width from 78 to 140, and lists of several lengths.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from './testing';
import { Box, FocusRoot, Scroll, Text, useBoxSize } from './index';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

type Bar = { verticalScrollBar: { visible: boolean }; scrollHeight: number };
const VIEW = 8;

/** `over`: the rows past the view at the full width; `fits`: the rows one cell narrower. */
function List({ cols, over, fits }: { cols: number; over: number; fits: number }) {
  const [size, onSize] = useBoxSize();
  const n = (size?.width ?? cols) >= cols ? VIEW + over : fits;
  return <Box dir="column" shrink={0} onSize={onSize}>{Array.from({ length: n }, (_, i) => <Text key={i}>{`row ${i}`}</Text>)}</Box>;
}

/** Draws `n` frames, each with time for React between them, and returns the different ones of the last `last`. */
async function frames(n: number, last: number): Promise<Set<string>> {
  const seen: string[] = [];
  for (let i = 0; i < n; i++) { await t!.renderOnce(); seen.push(t!.captureCharFrame()); await new Promise((r) => setTimeout(r, 0)); }
  return new Set(seen.slice(-last));
}

for (const [over, fits] of [[1, 8], [3, 8], [3, 5], [12, 7], [40, 8]] as const) {
  test(`${VIEW + over} rows at the full width, ${fits} beside the bar: comes to rest at every width`, async () => {
    const restless: number[] = [];
    for (let cols = 78; cols <= 140; cols++) {
      t = await drawTest(<FocusRoot><Box dir="column" width={cols} height={VIEW}><Scroll dir="column" grow={1}><List cols={cols} over={over} fits={fits} /></Scroll></Box></FocusRoot>, { width: cols, height: VIEW });
      if ((await frames(70, 16)).size !== 1) restless.push(cols);
      t.renderer.destroy();
      t = null;
    }
    expect(restless).toEqual([]);
  }, 120_000);
}

/** A page under one Scroll, its bar kept; `set` changes what is drawn, `scroll` is the box. */
async function keptPage(): Promise<{ scroll: () => Bar & { scrollY: boolean }; set: (v: { plain?: boolean; showing?: string; still?: boolean }) => void }> {
  let box: (Bar & { scrollY: boolean }) | null = null;
  let put: (v: { plain?: boolean; showing?: string; still?: boolean }) => void = () => undefined;
  function Page() {
    const [now, set] = useState<{ plain?: boolean; showing?: string; still?: boolean }>({});
    put = (v) => { set(v); if (v.still) box!.scrollY = false; };
    return <Scroll dir="column" grow={1} showing={now.showing ?? 'first'} scrollRef={(n) => { if (n) box = n as never; }}>{now.plain ? <Text>one row</Text> : <List cols={80} over={3} fits={8} />}</Scroll>;
  }
  t = await drawTest(<FocusRoot><Box dir="column" width={80} height={VIEW}><Page /></Box></FocusRoot>, { width: 80, height: VIEW });
  // No more paints than it takes to come to rest: a page nobody touches is not painted, so a rest must not need paints.
  let paints = 0;
  while ((await frames(6, 6)).size !== 1 && paints < 60) paints += 6;
  expect(paints).toBeLessThan(60);
  expect(box!.verticalScrollBar.visible).toBe(true);
  return { scroll: () => box!, set: (v) => put(v) };
}
/** A pause in which nothing is painted: the terminal is drawn on request. */
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('a kept bar goes again once the content has changed after a rest without a single paint', async () => {
  const page = await keptPage();
  await pause(1300);
  page.set({ plain: true });
  expect((await frames(8, 3)).size).toBe(1);
  expect(page.scroll().verticalScrollBar.visible).toBe(false);
}, 60_000);

test('a change before the rest is over is not lost: the bar goes with the first paint after it', async () => {
  const page = await keptPage();
  await pause(700);
  page.set({ plain: true });
  await frames(4, 1);
  await pause(1300);
  await frames(8, 1);
  expect(page.scroll().verticalScrollBar.visible).toBe(false);
}, 60_000);

test('nothing changed: a kept bar stays, however long nobody touches the page', async () => {
  const page = await keptPage();
  await pause(1300);
  expect((await frames(30, 30)).size).toBe(1);
  expect(page.scroll().verticalScrollBar.visible).toBe(true);
}, 60_000);

test('a kept bar is not taken along to the next page, nor kept beside a box that stopped scrolling', async () => {
  const next = await keptPage();
  next.set({ plain: true, showing: 'second' });
  await frames(6, 1);
  expect(next.scroll().verticalScrollBar.visible).toBe(false);
  t!.renderer.destroy();
  const still = await keptPage();
  still.set({ plain: true, still: true });
  await frames(6, 1);
  expect(still.scroll().verticalScrollBar.visible).toBe(false);
}, 60_000);
