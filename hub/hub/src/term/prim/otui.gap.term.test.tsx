// The space between two parts of a row (`{name}{' '}<StatusPill/>`) keeps its cell when the row is tight; the words beside it are cut
// instead. It was the first thing to give way: a Bot's Files tab drew "shoe-green.jpg● No lon…", name and state in one, with the two
// texts sharing a cell. The space reaches the engine in two ways: as a direct child of the Box (Box.ts BareText), or from
// a component that returns the parts (otui.ts, the hook for loose text).
// drawn: which cell gives way in a tight row, and whether two texts share one, is only known once the engine has laid the row out
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState, type ReactNode } from 'react';
import { drawTest, faultsOf, type TestTerm } from './testing';
import { Box, FocusRoot, Text } from './index';

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; });

const Name = () => <Text truncate shrink={1}>shoe-green.jpg</Text>;
const State = () => <Text truncate shrink={1}>● No longer there</Text>;
/** What FileName does: the parts and the space between them come from a component of their own. */
const Parts = (): ReactNode => <><Name />{' '}<State /></>;

async function draw(node: ReactNode, width: number, height = 1): Promise<{ lines: string[]; faults: string[] }> {
  const size = { width: 60, height: 6 };
  term = await drawTest(<FocusRoot><Box dir="row"><Box width={width} height={height}>{node}</Box><Text>|</Text></Box></FocusRoot>, size);
  const frame = await term.settle();
  return { lines: frame.split('\n'), faults: faultsOf(term, size).filter((f) => f.kind === 'overdraw').map((f) => `${f.path}: ${f.detail}`) };
}

const WAYS: [string, ReactNode][] = [
  ['straight in the box', <Box key="a" dir="row" shrink={1} minWidth={0}><Name />{' '}<State /></Box>],
  ['from a component', <Box key="b" dir="row" shrink={1} minWidth={0}><Parts /></Box>],
];
for (const [way, row] of WAYS) {
  for (const width of [30, 24, 16, 10]) {
    test(`a space ${way}, ${width} cells for 32: the gap stays, the words are cut`, async () => {
      const { lines, faults } = await draw(row, width);
      expect(lines[0]).toMatch(/^sho\S* ●/);
      expect(lines[0]).toContain('…');
      // Nothing runs past the row's own width.
      expect(lines[0]!.indexOf('|')).toBe(width);
      expect(faults).toEqual([]);
    }, 60_000);
  }

  test(`a space ${way}, with room: one cell, nothing cut`, async () => {
    const { lines } = await draw(row, 40);
    expect(lines[0]!.startsWith('shoe-green.jpg ● No longer there ')).toBe(true);
  }, 60_000);
}

test('a gap that becomes words is cut like words again', async () => {
  const Changing = (): ReactNode => {
    const [words, set] = useState('        ');
    useEffect(() => { set('ab'); }, []);
    return words;
  };
  const { lines } = await draw(<Box dir="row" shrink={1} minWidth={0}><Changing /><Text>cd</Text></Box>, 20);
  expect(lines[0]!.startsWith('abcd ')).toBe(true);
}, 60_000);

test('in a column a space still gives up its line when the height is tight', async () => {
  const { lines } = await draw(<Box height={2} shrink={1} minHeight={0}><Text shrink={0}>one</Text>{' '}<Text shrink={0}>two</Text></Box>, 10, 2);
  expect(lines[0]!.startsWith('one')).toBe(true);
  expect(lines[1]!.startsWith('two')).toBe(true);
}, 60_000);
