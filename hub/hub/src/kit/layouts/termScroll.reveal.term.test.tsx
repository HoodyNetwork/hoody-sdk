// Opening a page at a section (revealAnchor, landAnchor) leaves room for a sticky box over that section, as the web's
// scroll-margin does. The Guide at 80x24: the two-row strip of sections is sticky, and the section's title and first
// line were drawn under it, so the first words read were the middle of a sentence.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The anchor stands on the first row under the strip, and stays there when the page above it grows | 'under a strip' |
// | 2 | The same when it is asked for before the page is laid out (a deep link) | 'asked before layout' |
// | 3 | A tall sticky rail beside the text covers none of it: the anchor is on the first row | 'beside a rail' |
// | 4 | Near the page's end the page stops at its end, the anchor whole and in view | 'near the end' |
// | 5 | A sticky header of an earlier part, gone with that part, and one inside the section take no room | 'not over it' |
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import type { BoxRenderable } from '../../term/prim/otui';
import { useSticky } from '../../term/jsx/sticky';
import { PageOutlet, revealAnchor } from './termScroll';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const rows = (n: number, p: string) => Array.from({ length: n }, (_, i) => <Text key={p + i}>{`${p} ${i + 1}`}</Text>);
function Sticky({ children, width }: { children: ReactNode; width?: number }) {
  const ref = useRef<BoxRenderable | null>(null);
  useSticky(ref, { top: 0 });
  return <Box shrink={0} bg="bg" boxRef={ref} {...(width !== undefined ? { width } : {})}>{children}</Box>;
}
const Strip = () => <Sticky><Text>STRIP 1</Text><Text>STRIP 2</Text></Sticky>;
const Section = ({ id, n = 20, children }: { id: string; n?: number; children?: ReactNode }) => <Box raw={{ id }} dir="column" shrink={0}><Text>{`TITLE ${id}`}</Text>{children}{rows(n, id)}</Box>;
const page = (node: ReactNode) => <FocusRoot><Box dir="column" height={10}><PageOutlet>{node}</PageOutlet></Box></FocusRoot>;
const draw = async (node: ReactNode): Promise<string> => { t = await drawTest(page(node), { width: 60, height: 10 }); return settle(); };
const settle = async (): Promise<string> => { let f = ''; for (let i = 0; i < 3; i++) f = await t!.settle(); return f; };
const rowOf = (f: string, s: string): number => f.split('\n').findIndex((l) => l.includes(s));

test('under a strip: the title is on the first row the strip leaves free, and stays there while the page above grows', async () => {
  let grow: () => void = () => {};
  function Intro() {
    const [more, set] = useState(0);
    grow = () => set(7);
    return <>{rows(6 + more, 'intro')}</>;
  }
  await draw(<><Strip /><Section id="one"><Intro /></Section><Section id="two" /><Section id="three" /></>);
  expect(revealAnchor('two')).toBe(true);
  let f = await settle();
  expect([rowOf(f, 'STRIP 1'), rowOf(f, 'STRIP 2'), rowOf(f, 'TITLE two')]).toEqual([0, 1, 2]);
  grow();
  f = await settle();
  expect([rowOf(f, 'STRIP 2'), rowOf(f, 'TITLE two')]).toEqual([1, 2]);
});

test('asked before layout (a deep link): the same place', async () => {
  // Once the page's scroll has registered (a child's effect runs before its parent's), and before anything is drawn.
  const asked: boolean[] = [];
  function Deep() {
    useEffect(() => { queueMicrotask(() => { asked.push(revealAnchor('two')); }); }, []);
    return <><Strip /><Section id="one" /><Section id="two" /><Section id="three" /></>;
  }
  const f = await draw(<Deep />);
  expect(asked).toEqual([true]);
  expect([rowOf(f, 'STRIP 2'), rowOf(f, 'TITLE two')]).toEqual([1, 2]);
});

test('beside a rail: a tall sticky rail in other columns takes no room, the title is on the first row', async () => {
  await draw(
    <Box dir="row" align="start" shrink={0}>
      <Sticky width={14}>{rows(8, 'RAIL')}</Sticky>
      <Box dir="column" grow={1} shrink={1}><Section id="one" /><Section id="two" /><Section id="three" /></Box>
    </Box>);
  expect(revealAnchor('two')).toBe(true);
  const f = await settle();
  expect([rowOf(f, 'RAIL 1'), rowOf(f, 'TITLE two')]).toEqual([0, 0]);
});

test('near the end: the page stops at its end, the section whole and in view', async () => {
  await draw(<><Strip /><Section id="one" /><Section id="two" /><Section id="last" n={3} /></>);
  expect(revealAnchor('last')).toBe(true);
  const f = await settle();
  expect(rowOf(f, 'last 3')).toBe(9);
  expect(rowOf(f, 'TITLE last')).toBe(6);
});

test('not over it: an earlier part\'s own sticky header, and one inside the section, take no room', async () => {
  await draw(<><Box dir="column" shrink={0}><Strip />{rows(12, 'part')}</Box><Section id="two"><Strip /></Section><Section id="three" /></>);
  expect(revealAnchor('two')).toBe(true);
  const f = await settle();
  expect(rowOf(f, 'TITLE two')).toBe(0);
});
