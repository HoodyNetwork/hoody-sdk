// FeaturePlate in the terminal (FeaturePlate.term.tsx): a summary with no frame, one row a reading.
//   - the labels stand in one column and the values in the next: unaligned, each reading had to be read from its start
//   - the mark stands one cell before the label, as every status of the Hub; the labels beside it without one line up
//   - " · " before a detail that is words (text, or a time in words); a meter needs none, and none is drawn before it.
//     They ran together: "✗Needs a look 1 worker" read as one program named worker
//   - the title and the tools share one row, a titled rule: a frame, a title row and a tools row were four rows of 24
import { afterEach, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { FocusRoot, Text } from '../../term/prim';
import { Button } from '../controls/Button';
import { When } from '../data/When';
import { Meter } from '../widgets/Widgets';
import { FeaturePlate } from './FeaturePlate';
import type { PlateStat } from './FeaturePlate';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
/** The drawn lines of `node`, their ends trimmed, the blank rows under it left out. */
async function lines(node: ReactNode, width: number, height: number): Promise<string[]> {
  t = await drawTest(<FocusRoot>{node}</FocusRoot>, { width, height });
  return (await t.settle()).trimEnd().split('\n').map((l) => l.trimEnd());
}
const plate = (items: readonly PlateStat[], width = 60): Promise<string[]> => lines(<FeaturePlate label="At a glance" items={items} />, width, 16);

test('labels in one column, values in the next; the mark, the value and words after it stand apart', async () => {
  expect(await plate([
    { label: 'Running', value: 1, detail: 'web', dot: 'ok' },
    { label: 'Needs a look', value: 1, detail: 'worker', dot: 'danger' },
    { label: 'System programs', value: 3, detail: <>All {'running'}</> },
    { label: 'Aliases', value: 'None yet' },
    { label: 'Newest', value: 'Oct 21, 2026', detail: <When at="2026-10-21T10:00:00Z" text="nightly, 2 days ago" /> },
  ])).toEqual([
    '✓ Running          1 · web',
    '✗ Needs a look     1 · worker',
    '  System programs  3 · All running',
    '  Aliases          None yet',
    '  Newest           Oct 21, 2026 · nightly, 2 days ago',
  ]);
});

test('no mark on any reading: the labels start at the edge', async () => {
  expect(await plate([{ label: 'CPU', value: '4 dedicated cores' }, { label: 'Memory', value: '8 GB' }])).toEqual(['CPU     4 dedicated cores', 'Memory  8 GB']);
});

test('a meter after the value takes no separator', async () => {
  const [line] = await plate([{ label: 'Firewall', value: '4 of 500', detail: <Meter value={1} label="4 of 500" /> }]);
  expect(line).toMatch(/^Firewall {2}4 of 500 [█░]/);
});

test('words too long for the line wrap in the value\'s column, whole', async () => {
  const [first, ...rest] = await plate([{ label: 'Waiting to upload', value: '2 files, 2 KB', detail: 'Deliver, download or discard below', dot: 'warn' }], 40);
  expect(first).toBe('! Waiting to upload  2 files, 2 KB');
  expect(rest.every((l) => l.startsWith(' '.repeat(21)) && l[21] !== ' '), rest.join('\n')).toBe(true);
  expect(rest.map((l) => l.trim()).join(' ')).toBe('· Deliver, download or discard below');
});

const titled = (
  <FeaturePlate label="Status and usage" title="Status and usage" tools={<Button size="sm">Reload</Button>} items={[{ label: 'CPU', value: '2 cores' }]} footer={<Text>None is reserved.</Text>} />
);

test('the title and the tools share one row, nothing is framed, and what is said follows the readings', async () => {
  const f = await lines(titled, 60, 16);
  expect(f[0]).toMatch(/^── Status and usage ─+ \[Reload\] ─$/);
  expect(f.slice(1)).toEqual(['  CPU  2 cores', '  None is reserved.']);
  expect(f.join('\n')).not.toMatch(/[┌┐└┘│]/);
  const tree = semanticsOf(t!.renderer as never);
  expect(queryAllByRole(tree, 'group', { name: 'Status and usage' })).toHaveLength(1);
  expect(queryAllByRole(tree, 'heading', { name: 'Status and usage' })).toHaveLength(1);
});

test('30 rows or more: one blank row between the readings and what is said after them', async () => {
  const f = await lines(titled, 60, 32);
  expect(f.slice(1)).toEqual(['  CPU  2 cores', '', '  None is reserved.']);
});
