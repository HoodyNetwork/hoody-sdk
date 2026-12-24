// EnvRows.term in the rows the Hub gives it: every part of a variable's row is laid out inside its own box, and the
// name field, the Show toggle and Remove keep their whole width. At 80x24 the Create drawer gives the rows 75 cells;
// there the name field (an unsized TextField, never narrower than FIELD_MIN) once got a 21-cell box for its 22 cells and
// lost its last cell, and at 70 the same. A drawer resized toward its 45 columns gives far fewer: Remove, then the value,
// take a line of their own. Widths: 39 (the row inside the narrowest drawer, 45 columns less its handle, padding,
// scrollbar and the open section's indent), 45, 60, 70, 73 (the least one-line row), 75 (the drawer at 80
// columns: there the value's hint is whole too, also on a tenth row), 91 (the drawer beside the sidebar at 120 columns)
// and 195 (a wide frame). A value typed after the first frame: EnvRows.term.test.tsx.
import { expect, test } from 'bun:test';
import { drawTest, faultsOf } from '../../term/prim/testing';
import { Box } from '@term/prim';
import { EnvRows } from './EnvRows';
import { FIELD_MIN } from './termField';

const labels = { key: (n: number) => `Variable ${n} name`, value: (n: number) => `Variable ${n} value`, remove: (n: number) => `Remove variable ${n}`, keyHint: 'NAME', valueHint: 'value', add: 'Add variable' };
const ERROR = 'A variable name has letters, numbers and underscores only.';
/** The least one-line row in English: the name (22), "=", the value (four input cells with their gutter and pad, a gap
 *  and "[Show what you typed]": 28), Remove (19) and three gaps. */
const ONE_LINE = 73;
/** The Create drawer's rows at 80 columns. */
const AT_80 = 75;

for (const width of [39, 45, 60, 70, 73, 75, 91, 195]) {
  test(`a variable row with its error fits ${width} cells: no layout fault, the name field, Show and Remove whole`, async () => {
    const size = { width: width + 4, height: 10 };
    const t = await drawTest(
      <Box dir="column" width={width}>
        <EnvRows rows={[{ id: 1, key: 'a!', value: '' }]} label="Environment variables" description="Values are kept secret and masked as you type." labels={labels} errorMessage={ERROR} onEdit={() => {}} onRemove={() => {}} onAdd={() => {}} />
      </Box>,
      size,
    );
    let f = await t.settle();
    for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
    const faults = faultsOf(t, size).map((x) => `${x.kind} ${x.path}: ${x.detail}`);
    t.renderer.destroy();
    expect(faults, f).toEqual([]);
    const row = f.split('\n').find((l) => l.includes('a!')) ?? '';
    // The name's box runs from the row's start to the cell before " = ": at least the field's own minimum.
    expect(row.indexOf(' = '), row).toBeGreaterThanOrEqual(FIELD_MIN);
    expect(f).toContain('[Show what you typed]');
    expect(f).toContain('[Remove variable 1]');
    // One line while everything fits at its least; below that the row wraps rather than cutting.
    if (width >= ONE_LINE) expect(row, f).toMatch(/ = .*\[Show what you typed\] +\[Remove variable 1\]/);
    else expect(row, f).not.toContain('[Remove variable 1]');
    // From the drawer at 80 columns the value's hint shows whole, not cut with "…".
    if (width >= AT_80) expect(row, f).toMatch(/│ value /);
    // The error line wraps in a narrow drawer.
    expect(f.replace(/\s+/g, ' ')).toContain(`✗ ${ERROR}`);
  }, 30_000);
}

test(`ten variables in the drawer at 80 columns: every row on one line, its hint whole ("Remove variable 10" is a cell wider)`, async () => {
  const size = { width: AT_80 + 4, height: 16 };
  const rows = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, key: `NAME_${i + 1}`, value: '' }));
  const t = await drawTest(
    <Box dir="column" width={AT_80}>
      <EnvRows rows={rows} label="Environment variables" description="Values are kept secret and masked as you type." labels={labels} onEdit={() => {}} onRemove={() => {}} onAdd={() => {}} />
    </Box>,
    size,
  );
  let f = await t.settle();
  for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
  const faults = faultsOf(t, size).map((x) => `${x.kind} ${x.path}: ${x.detail}`);
  t.renderer.destroy();
  expect(faults, f).toEqual([]);
  for (let n = 1; n <= 10; n++) {
    const row = f.split('\n').find((l) => l.includes(`NAME_${n} `)) ?? '';
    expect(row, f).toMatch(new RegExp(`│ value .*\\[Show what you typed\\] +\\[Remove variable ${n}\\]`));
  }
}, 30_000);
