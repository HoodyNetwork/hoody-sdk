// The terminal table acts only through what is SHOWN. A deferred switch whose render suspends (useDeferredValue) is
// rendered but not committed: the screen keeps the table from before. A press on it (a row's box, Enter, a double
// click) must use that table's own lock, rows and callbacks, never those of the render still waiting:
// - switching from an unlocked table A to a locked table B, a press on A's row box never reaches B's callback;
// - while a Form unlock waits, Enter or a double click on a one-of pick confirms nothing on the Form still shown locked.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import type { ColumnDef } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { Suspense, memo, useDeferredValue, useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, useKeys } from '../../term/prim';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { FormStateProvider } from '../forms/lock';
import { DataTable } from './DataTable';

interface Row { id: string; name: string }
const rowsOf = (p: string, n = 3): Row[] => Array.from({ length: n }, (_, i) => ({ id: `${p}${i}`, name: `${p}-row-${i}` }));
const columns: ColumnDef<Row, unknown>[] = [{ id: 'name', header: 'Name', accessorKey: 'name', meta: { pinned: true, list: 'primary' } }];

// Each case waits for a render in the background (switchWaits): slow on a loaded machine, never a hang.
setDefaultTimeout(30_000);

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Routed({ children }: { children: ReactNode }) {
  const [r] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={r} />;
}
const never = new Promise<void>(() => undefined);
function Suspender({ on }: { on: boolean }): null { if (on) throw never; return null; }

const settle = async () => { await t!.settle(); await new Promise((r) => setTimeout(r, 30)); return t!.settle(); };
// The waiting render has drawn the table (a marker after it renders once the deferred value has moved on): only then
// is the render that waits the latest one, the case under test. Without this a key can come before it.
let waitingDrawn = false;
function Drawn({ waiting }: { waiting: boolean }): null { if (waiting) waitingDrawn = true; return null; }
// One frame at a time, stopping at the first that follows the waiting render: a later draw measures the table shown,
// and that re-render would be the latest again. The key comes right after, as a key typed during the wait would.
const switchWaits = async (go: () => void) => {
  waitingDrawn = false;
  go();
  for (let i = 0; i < 400 && !waitingDrawn; i++) {
    await t!.renderOnce();
    await new Promise((r) => setTimeout(r, 5));
  }
  expect(waitingDrawn).toBe(true);
};
const tree = () => semanticsOf(t!.renderer as never);
const frame = () => t!.captureCharFrame();

// Table A (unlocked, rows a*) switched to table B (locked, rows b*), the switch deferred and suspended.
const calls: { a: string[][]; b: string[][] } = { a: [], b: [] };
let switchTo: () => void = () => {};
// Each host draws its table in a memo body that only the deferred value redraws: the switch's own urgent render leaves
// the table shown untouched, so the render that waits stays the latest one the table had.
function Tables() {
  const [which, setWhich] = useState<'a' | 'b'>('a');
  switchTo = () => setWhich('b');
  return <TablesBody isB={useDeferredValue(which) === 'b'} />;
}
const TablesBody = memo(function TablesBody({ isB }: { isB: boolean }) {
  return (
    <FormStateProvider value={{ locked: isB, busy: isB, outcome: null }}>
      <DataTable
        label="Things" data={isB ? rowsOf('b') : rowsOf('a')} columns={columns} getRowId={(r: Row) => r.id} selectable
        selectedIds={new Set(isB ? ['b0'] : ['a0'])}
        onSelectionChange={(s) => { (isB ? calls.b : calls.a).push([...s].sort()); }}
      />
      <Drawn waiting={isB} />
      <Suspender on={isB} />
    </FormStateProvider>
  );
});

test('a deferred switch from table A to a locked table B: a press on A\'s row box never reaches B', async () => {
  calls.a.length = 0; calls.b.length = 0;
  t = await drawTest(<FocusRoot><Routed><Suspense fallback={null}><Tables /></Suspense></Routed></FocusRoot>, { width: 90, height: 16 });
  await settle();
  expect(frame()).toContain('a-row-1');
  await switchWaits(switchTo);
  // The switch waits: A is still the table shown.
  expect(frame()).toContain('a-row-1');
  expect(frame()).not.toContain('b-row-1');
  // The row boxes are named "Select row" in drawing order: the second is the box of A's second row.
  const box = queryAllByRole(tree(), 'checkbox').filter((n) => n.name === 'Select row')[1];
  expect(box).toBeDefined();
  act(box!, 'press');
  await settle();
  expect(calls.b).toEqual([]);
  expect(calls.a).toEqual([['a0', 'a1']]);
});

// A one-of pick in a Form that is locked, unlocked by a deferred switch that suspends.
const confirmed: string[] = [];
let unlock: () => void = () => {};
function Picker({ hold }: { hold: boolean }) {
  const [open, setOpen] = useState(false);
  unlock = () => setOpen(true);
  return <PickerBody unlocked={useDeferredValue(open)} hold={hold} />;
}
const PickerBody = memo(function PickerBody({ unlocked, hold }: { unlocked: boolean; hold: boolean }) {
  return (
    <FormStateProvider value={{ locked: !unlocked, busy: !unlocked, outcome: null }}>
      <DataTable
        label="Things" data={rowsOf('p')} columns={columns} getRowId={(r: Row) => r.id} selectable="pickOne"
        selectedIds={new Set(['p0'])} onSelectionChange={() => undefined}
        onPickConfirm={(r: Row) => { confirmed.push(r.id); }}
      />
      <Drawn waiting={unlocked} />
      <Suspender on={unlocked && hold} />
    </FormStateProvider>
  );
});

const drawPicker = async (hold: boolean) => {
  confirmed.length = 0;
  t = await drawTest(<FocusRoot><Routed><Suspense fallback={null}><Picker hold={hold} /></Suspense></Routed></FocusRoot>, { width: 90, height: 16 });
  await settle();
  expect(frame()).toContain('p-row-1');
  await switchWaits(unlock);
  expect(frame()).toContain('p-row-1');
};
const enterOnTable = async () => {
  const row = queryAllByRole(tree(), 'option').find((n) => /p-row-0/.test(n.name ?? '')) ?? queryAllByRole(tree(), 'row').find((n) => /p-row-0/.test(n.name ?? ''));
  expect(row).toBeDefined();
  act(row!, 'focus');
  await settle();
  t!.mockInput.pressEnter();
  await settle();
};
const doubleClickRow = async () => {
  const row = queryAllByRole(tree(), 'option').find((n) => /p-row-1/.test(n.name ?? '')) ?? queryAllByRole(tree(), 'row').find((n) => /p-row-1/.test(n.name ?? ''));
  expect(row).toBeDefined();
  act(row!, 'press');
  act(row!, 'press');
  await settle();
};

test('control: once the unlock is shown, Enter and a double click on a one-of pick confirm', async () => {
  await drawPicker(false);
  await enterOnTable();
  expect(confirmed).toEqual(['p0']);
  await doubleClickRow();
  expect(confirmed).toContain('p1');
});

test('a one-of pick in a Form still shown locked: Enter and a double click confirm nothing while the unlock waits', async () => {
  await drawPicker(true);
  await enterOnTable();
  await doubleClickRow();
  expect(confirmed).toEqual([]);
});

// The table's own keys during a switch that waits: table A (rows a*) shown, table B (rows b*, another mode) waiting.
// Every key acts on A's rows, mode and callbacks: never on B's rows, never through B's mode.
type Mode = 'multi' | 'pickOne';
interface Side { mode: Mode; picked: string[]; rows?: number }
const seen: { a: string[][]; b: string[][]; confirmA: string[]; confirmB: string[]; actA: string[]; actB: string[]; panel: string[] } = { a: [], b: [], confirmA: [], confirmB: [], actA: [], actB: [], panel: [] };
// The panel around the table (a picker drawer): it closes on an Esc the table does not take.
function Panel({ children }: { children: ReactNode }) {
  useKeys((k) => { if (k.name !== 'escape') return false; seen.panel.push('closed'); return true; });
  return <>{children}</>;
}
let goB: () => void = () => {};
function Pair({ a, b }: { a: Side; b: Side }) {
  const [which, setWhich] = useState<'a' | 'b'>('a');
  goB = () => setWhich('b');
  return <PairBody isB={useDeferredValue(which) === 'b'} a={a} b={b} />;
}
const PairBody = memo(function PairBody({ isB, a, b }: { isB: boolean; a: Side; b: Side }) {
  const side = isB ? b : a;
  const key = isB ? 'b' : 'a';
  return (
    <Panel>
      <DataTable
        label="Things" data={rowsOf(key, side.rows)} columns={columns} getRowId={(r: Row) => r.id}
        selectable={side.mode === 'pickOne' ? 'pickOne' : true}
        selectedIds={new Set(side.picked)}
        onSelectionChange={(s) => { seen[key].push([...s].sort()); }}
        onPickConfirm={(r: Row) => { (isB ? seen.confirmB : seen.confirmA).push(r.id); }}
        actions={(r: Row) => [{ id: 'pin', label: 'Pin', key: 'p', onAction: () => { (isB ? seen.actB : seen.actA).push(r.id); } }]}
      />
      <Drawn waiting={isB} />
      <Suspender on={isB} />
    </Panel>
  );
});
// `down`: the cursor goes that many rows down A before the switch.
const drawPair = async (a: Side, b: Side, down = 0) => {
  for (const v of Object.values(seen)) v.length = 0;
  t = await drawTest(<FocusRoot><Routed><Suspense fallback={null}><Pair a={a} b={b} /></Suspense></Routed></FocusRoot>, { width: 90, height: 16 });
  await settle();
  const first = queryAllByRole(tree(), 'option').find((n) => /a-row-0/.test(n.name ?? '')) ?? queryAllByRole(tree(), 'row').find((n) => /a-row-0/.test(n.name ?? ''));
  expect(first).toBeDefined();
  act(first!, 'focus');
  await settle();
  for (let i = 0; i < down; i++) { t!.mockInput.pressArrow('down'); await settle(); }
  await switchWaits(goB);
  // The switch waits: A is the table shown. What the setup itself sent (the focus) is not the case under test.
  expect(frame()).toContain('a-row-0');
  expect(frame()).not.toContain('b-row-0');
  for (const v of Object.values(seen)) v.length = 0;
};
const noB = () => {
  expect(seen.b).toEqual([]);
  expect(seen.confirmB).toEqual([]);
  expect(seen.actB).toEqual([]);
  for (const s of seen.a) expect(s.every((id) => id.startsWith('a'))).toBe(true);
  expect(seen.confirmA.every((id) => id.startsWith('a'))).toBe(true);
};

// Whether a key comes while the render that waits is the latest is a matter of timing: one round can miss it. Each
// key case runs ROUNDS fresh mounts and fails if ANY round reaches B, so a handler that reads the latest render fails
// on almost every run, and a handler that reads only what is shown must hold every round.
const ROUNDS = 10;
const everyRound = async (round: () => Promise<void>) => {
  for (let i = 0; i < ROUNDS; i++) {
    t?.renderer.destroy();
    t = null;
    try {
      await round();
    } catch (e) {
      throw new Error(`round ${i + 1} of ${ROUNDS}: ${(e as Error).message}`);
    }
  }
};

test('while a switch waits, Space ticks the row shown (A\'s), never the waiting table\'s row', async () => {
  await everyRound(async () => {
    await drawPair({ mode: 'multi', picked: ['a1'] }, { mode: 'multi', picked: [] });
    t!.mockInput.pressKey(' ');
    await settle();
    noB();
    expect(seen.a).toEqual([['a0', 'a1']]);
  });
});

test('while a switch waits, Enter on a one-of pick confirms the row shown (A\'s), never the waiting table\'s row', async () => {
  await everyRound(async () => {
    await drawPair({ mode: 'pickOne', picked: ['a0'] }, { mode: 'pickOne', picked: ['b0'] });
    t!.mockInput.pressEnter();
    await settle();
    noB();
    expect(seen.confirmA).toEqual(['a0']);
  });
});

// B has a selection: read through B's mode, Esc would clear it and stop there. On the pick shown it goes on to the panel.
test('while a switch from a one-of pick to a multiple choice waits, Esc on the pick shown clears nothing and closes the panel', async () => {
  await everyRound(async () => {
    await drawPair({ mode: 'pickOne', picked: ['a0'] }, { mode: 'multi', picked: ['b0'] });
    t!.mockInput.pressEscape();
    await settle();
    noB();
    expect(seen.a).toEqual([]);
    expect(seen.panel).toEqual(['closed']);
  });
});

test('while a switch waits, a row action\'s key runs the action of the row shown (A\'s), never the waiting table\'s', async () => {
  await everyRound(async () => {
    await drawPair({ mode: 'multi', picked: [] }, { mode: 'multi', picked: [] });
    t!.mockInput.pressKey('p');
    await settle();
    noB();
    expect(seen.actA).toEqual(['a0']);
  });
});

// The cursor too is the shown table's: A's cursor on its third row, a one-row B waiting (its render clamps the cursor to
// row 0). Space, Enter and a row action's key act on A's third row, never on A's first nor on B's row.
test('while a switch to a one-row table waits, Space, Enter and a row action\'s key act on the row under A\'s cursor', async () => {
  await drawPair({ mode: 'multi', picked: [] }, { mode: 'multi', picked: ['b0'], rows: 1 }, 2);
  t!.mockInput.pressKey(' ');
  await settle();
  noB();
  expect(seen.a).toEqual([['a2']]);
  t!.renderer.destroy();
  await drawPair({ mode: 'pickOne', picked: ['a0'] }, { mode: 'pickOne', picked: ['b0'], rows: 1 }, 2);
  t!.mockInput.pressEnter();
  await settle();
  noB();
  expect(seen.confirmA).toEqual(['a2']);
  t!.renderer.destroy();
  await drawPair({ mode: 'multi', picked: [] }, { mode: 'multi', picked: [], rows: 1 }, 2);
  t!.mockInput.pressKey('p');
  await settle();
  noB();
  expect(seen.actA).toEqual(['a2']);
});
