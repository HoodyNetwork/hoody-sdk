// The allowance table in the terminal: a lane's cell is one row, its percent and then its bar, and nothing in the table
// is drawn over something else or wrapped into a column too narrow for it.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

// Tall enough for the whole page: from 140 columns on it stands beside the list of chats, narrower and so longer.
const ROWS = 170;
for (const cols of [80, 100, 140]) test(`allowance at ${cols} cols: each lane reads percent then bar on one row, no overdraw`, async () => {
  s = await renderPage({ page: 'ai', path: '/ai/models', cols, rows: ROWS });
  for (let i = 0; i < 3; i++) await s.settle();
  const faults = layoutFaults((s.renderer as unknown as { root: never }).root, { cols, rows: ROWS });
  expect(faults.filter((f) => f.path.includes('AllowanceSection')).map((f) => `${f.kind} ${f.path} ${f.detail}`)).toEqual([]);
  const lines = s.frame.split('\n');
  // The table's row of that server: the line with its name and a reading.
  const row = (name: string) => lines.find((l) => l.includes(` ${name} `) && l.includes('%')) ?? '';
  // Every percent on the row stands whole, right before its own bar, and the bar is whole: eight blocks, lit or unlit.
  for (const name of ['Vivid Hawk', 'Bright Lynx']) {
    const r = row(name);
    expect(r, s.frame).toMatch(/\d+% [█░]/);
    expect(r.match(/\d+%/g)!.length, r).toBe(r.match(/\d+% [█░]{8}(?![█░…])/g)?.length ?? 0);
  }
}, 180_000);
