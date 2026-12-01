// CardFrame: the title and the actions stand in the top border (framed) or on a titled rule (open); a card inside a
// card is always open; a narrow pane opens a top-level card.
import { afterEach, expect, test } from 'bun:test';
import React from 'react';
import { drawTest, type TestTerm } from './testing';
import { Box, PaneSize, Text } from '.';
import { CardFrame, CardNest } from './CardFrame';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const rows = (f: string): string[] => f.split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');

test('framed: the title after the corner, the actions before the far corner, one frame', async () => {
  t = await drawTest(<Box dir="column" width={40}><CardFrame density="framed" title={<Text bold>Security</Text>} end={<Text>[Review]</Text>}><Text>Body line</Text></CardFrame></Box>, { width: 40, height: 5 });
  expect(rows(await t.settle())).toEqual([
    '┌ Security ────────────────── [Review] ┐',
    '│ Body line                            │',
    '└──────────────────────────────────────┘',
  ]);
});

test('open: a titled rule, no sides and no bottom', async () => {
  t = await drawTest(<Box dir="column" width={40}><CardFrame density="open" title={<Text bold>Security</Text>} end={<Text>[Review]</Text>}><Text>Body line</Text></CardFrame></Box>, { width: 40, height: 5 });
  expect(rows(await t.settle())).toEqual([
    '── Security ───────────────── [Review] ─',
    'Body line',
  ]);
});

test('auto: framed on a pane of 100 columns or more, open on a narrower one, open inside a card or a CardNest', async () => {
  const card = (name: string, kids?: React.ReactNode) => <CardFrame title={<Text bold>{name}</Text>}><Text>{`${name} body`}</Text>{kids}</CardFrame>;
  t = await drawTest(<PaneSize width={100}>{card('Outer', card('Inner'))}</PaneSize>, { width: 100, height: 8 });
  let f = rows(await t.settle());
  expect(f[0]).toMatch(/^┌ Outer ─+┐$/);
  expect(f[2]).toMatch(/^│ ── Inner ─+ │$/);
  expect(f.join('\n')).not.toMatch(/│ ┌/);
  t.renderer.destroy();
  t = await drawTest(<PaneSize width={80}>{card('Outer')}</PaneSize>, { width: 80, height: 8 });
  f = rows(await t.settle());
  expect(f[0]).toMatch(/^── Outer ─+$/);
  expect(f[1]).toBe('Outer body');
  t.renderer.destroy();
  t = await drawTest(<PaneSize width={120}><CardNest>{card('In a layer')}</CardNest></PaneSize>, { width: 120, height: 8 });
  expect(rows(await t.settle())[0]).toMatch(/^── In a layer ─+$/);
});

test('actions that do not fit beside the WHOLE title go inside the card, at its end; the title is cut only by the card', async () => {
  // 30 cells: "Security settings" (17) and [Review] (8) need 32 with the corners, the pads and one cell of rule.
  t = await drawTest(<Box dir="column" width={30}><CardFrame density="framed" title={<Text bold truncate>Security settings</Text>} end={<Text>[Review]</Text>}><Text>x</Text></CardFrame></Box>, { width: 30, height: 5 });
  await t.settle();
  expect(rows(await t.settle())).toEqual([
    '┌ Security settings ─────────┐',
    '│                   [Review] │',
    '│ x                          │',
    '└────────────────────────────┘',
  ]);
  t.renderer.destroy();
  // Two cells more and they share the top row.
  t = await drawTest(<Box dir="column" width={32}><CardFrame density="framed" title={<Text bold truncate>Security settings</Text>} end={<Text>[Review]</Text>}><Text>x</Text></CardFrame></Box>, { width: 32, height: 5 });
  await t.settle();
  expect(rows(await t.settle())[0]).toBe('┌ Security settings ─ [Review] ┐');
  t.renderer.destroy();
  // A title wider than the card is cut with one mark; the actions stay inside.
  t = await drawTest(<Box dir="column" width={30}><CardFrame density="framed" title={<Text bold truncate>A very long section title indeed</Text>} end={<Text>[Review]</Text>}><Text>x</Text></CardFrame></Box>, { width: 30, height: 5 });
  await t.settle();
  const f = rows(await t.settle());
  expect(f[0]).toMatch(/^┌ A very long .*… ─┐$/);
  expect(f[0]!.length).toBe(30);
  expect(f[1]).toBe('│                   [Review] │');
});

test('actions that arrive after the title was laid out still stand beside it when the whole title fits', async () => {
  // A size is reported only when it changes: the title is measured from its first layout, so actions that come with
  // data later (the title's size unchanged by then) still find its width, every run.
  let show: (on: boolean) => void = () => undefined;
  function Late(): React.ReactElement {
    const [on, setOn] = React.useState(false);
    show = setOn;
    return <CardFrame density="framed" title={<Text bold>Sandbox</Text>} end={on ? <Text>[Edit sandbox]</Text> : undefined}><Text>x</Text></CardFrame>;
  }
  t = await drawTest(<Box dir="column" width={40}><Late /></Box>, { width: 40, height: 5 });
  expect(rows(await t.settle())[0]).toBe('┌ Sandbox ─────────────────────────────┐');
  show(true);
  expect(rows(await t.settle())[0]).toBe('┌ Sandbox ───────────── [Edit sandbox] ┐');
});
