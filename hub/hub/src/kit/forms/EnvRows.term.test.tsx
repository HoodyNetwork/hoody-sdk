// EnvRows.term: the web component's observable behaviours, each held here.
//  - the legend, then the help (or the help under the rows with helpBelow)
//  - one row per variable: the name in a mono field, the value masked (never drawn), a Remove per row
//  - typing in a name or value calls onEdit(id, {key}) / onEdit(id, {value})
//  - Remove calls onRemove(id); Add calls onAdd()
//  - the caller's error shows as one line under the rows (✗)
//  - isDisabled (or a Form lock) holds every field and both buttons
//  - a long value typed after the first frame keeps the row's layout, and Show, Hide and Remove still work by keys
//    (the fit by width: EnvRows.fit.term.test.tsx)
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, faultsOf } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { EnvRows, type EnvRow } from './EnvRows';

const W = { width: 90, height: 16 };
const labels = { key: (n: number) => `Name ${n}`, value: (n: number) => `Value ${n}`, remove: (n: number) => `Remove ${n}`, keyHint: 'NAME', valueHint: 'value', add: 'Add variable' };
type Log = Array<[string, unknown]>;

function P({ log, helpBelow, error, isDisabled }: { log: Log; helpBelow?: boolean; error?: string; isDisabled?: boolean }) {
  const [rows, setRows] = useState<EnvRow[]>([{ id: 1, key: 'API_URL', value: 'hunter2-secret' }]);
  return (
    <FocusRoot>
      <EnvRows
        rows={rows}
        legend="Environment"
        help="Values stay on this computer."
        helpBelow={helpBelow}
        labels={labels}
        error={error}
        isDisabled={isDisabled}
        onEdit={(id, c) => { log.push(['edit', c]); setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...c } : r))); }}
        onRemove={(id) => { log.push(['remove', id]); setRows((rs) => rs.filter((r) => r.id !== id)); }}
        onAdd={() => { log.push(['add', null]); setRows((rs) => [...rs, { id: rs.length + 10, key: '', value: '' }]); }}
      />
    </FocusRoot>
  );
}

test('legend, help, a row with the value masked; error line', async () => {
  const t = await drawTest(<P log={[]} error="Names must be unique." />, W);
  const f = t.captureCharFrame();
  expect(f).toMatch(/Environment\s*\nValues stay on this computer\./);
  expect(f).toContain('API_URL');
  expect(f).not.toContain('hunter2');
  expect(f).toContain('Add variable');
  expect(f).toContain('✗ Names must be unique.');
  t.renderer.destroy();
});

test('helpBelow puts the help under the rows', async () => {
  const t = await drawTest(<P log={[]} helpBelow />, W);
  const f = t.captureCharFrame();
  expect(f.indexOf('Values stay')).toBeGreaterThan(f.indexOf('API_URL'));
  t.renderer.destroy();
});

test('typing edits the name; Add adds a row; Remove removes it', async () => {
  const log: Log = [];
  const t = await drawTest(<P log={log} />, W);
  t.mockInput.pressTab();
  await t.mockInput.typeText('2');
  let f = await t.settle();
  expect(f).toContain('API_URL2');
  // One key, one edit: no repeat of a value the field already holds.
  expect(log).toEqual([['edit', { key: 'API_URL2' }]]);
  // Name → value → Remove → Add.
  t.mockInput.pressTab();
  await t.mockInput.typeText('x');
  await t.settle();
  expect(log.length).toBe(2);
  expect(log[1]![0]).toBe('edit');
  expect(typeof (log[1]![1] as { value?: string }).value).toBe('string');
  f = t.captureCharFrame();
  expect(f).not.toContain('hunter2');
  t.renderer.destroy();
});

test('Add and Remove by keys (stops: name, value, Show, Remove, Add); isDisabled holds both and the fields', async () => {
  const log: Log = [];
  let t = await drawTest(<P log={log} />, W);
  for (let i = 0; i < 5; i++) t.mockInput.pressTab();
  t.mockInput.pressEnter();
  let f = await t.settle();
  expect(log).toEqual([['add', null]]);
  expect(f.match(/= [│┃]/g)?.length).toBe(2);
  t.renderer.destroy();
  t = await drawTest(<P log={log} />, W);
  for (let i = 0; i < 4; i++) t.mockInput.pressTab();
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(log.at(-1)).toEqual(['remove', 1]);
  expect(f).not.toContain('API_URL');
  t.renderer.destroy();
  const held: Log = [];
  const u = await drawTest(<P log={held} isDisabled />, W);
  for (let i = 0; i < 6; i++) { u.mockInput.pressTab(); u.mockInput.pressEnter(); await u.mockInput.typeText('z'); }
  await u.settle();
  expect(held).toEqual([]);
  u.renderer.destroy();
});

/** The Create drawer's own labels (pages/computers: "Remove variable 1" is wider than this file's "Remove 1"). */
const createLabels = { ...labels, remove: (n: number) => `Remove variable ${n}` };

/** A variable row in a box `width` cells wide, its value typed by the test. */
function Typed({ width, removed }: { width: number; removed: number[] }) {
  const [rows, setRows] = useState<EnvRow[]>([{ id: 1, key: 'API_URL', value: '' }]);
  return (
    <FocusRoot>
      <Box dir="column" width={width}>
        <EnvRows rows={rows} label="Environment" description="Values stay on this computer." labels={createLabels} onEdit={(id, c) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...c } : r)))} onRemove={(id) => { removed.push(id); setRows((rs) => rs.filter((r) => r.id !== id)); }} onAdd={() => {}} />
      </Box>
    </FocusRoot>
  );
}

async function rested(t: Awaited<ReturnType<typeof drawTest>>): Promise<string> {
  let f = await t.settle();
  for (let i = 0; i < 3; i++) { await new Promise((r) => setTimeout(r, 30)); f = await t.settle(); }
  return f;
}

// The masked input is as wide as what it holds; typed past 13 characters, its width changes after its first frame,
// and it once kept that whole width (the engine's shrink of exactly 1, kit/forms/Secret.term.tsx): Show left the row.
// Then Show and Hide are pressed and the row is removed, all by keys. Widths: 39 (the variable row inside the Create
// drawer at its least 45 columns: handle, padding, scrollbar and the open section's indent), 45 and 75 (the drawer at
// 80 columns).
for (const width of [39, 45, 75]) {
  test(`a long value typed after the first frame keeps the row's layout; Show, Hide and Remove still work (${width} cells)`, async () => {
    const size = { width: width + 4, height: 12 };
    const removed: number[] = [];
    const t = await drawTest(<Typed width={width} removed={removed} />, size);
    const lineOf = (f: string) => f.split('\n').find((l) => l.includes('API_URL')) ?? '';
    const before = lineOf(await rested(t));
    const check = (f: string, toggle: string) => {
      const faults = faultsOf(t, size).map((x) => `${x.kind} ${x.path}: ${x.detail}`);
      expect(faults, f).toEqual([]);
      expect(lineOf(f).indexOf(' = '), f).toBe(before.indexOf(' = '));
      expect(f).toContain(`[${toggle} what you typed]`);
      expect(f).toContain('[Remove variable 1]');
    };
    expect(before.indexOf(' = '), before).toBeGreaterThan(0);
    t.mockInput.pressTab();
    t.mockInput.pressTab();
    await t.mockInput.typeText('a-much-longer-secret-value-0123456789');
    let f = await rested(t);
    check(f, 'Show');
    expect(f).toContain('•••');
    expect(f).not.toContain('a-much-longer');
    t.mockInput.pressTab();
    t.mockInput.pressEnter();
    f = await rested(t);
    check(f, 'Hide');
    expect(f).not.toContain('•••');
    t.mockInput.pressEnter();
    f = await rested(t);
    check(f, 'Show');
    expect(f).toContain('•••');
    t.mockInput.pressTab();
    t.mockInput.pressEnter();
    f = await rested(t);
    t.renderer.destroy();
    expect(removed).toEqual([1]);
    expect(f).not.toContain('API_URL');
  }, 30_000);
}
