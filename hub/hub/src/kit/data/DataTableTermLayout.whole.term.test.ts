// wholeFirst: a lower-priority column is left out when it costs a higher-priority cell a part that gives way whole
// (a name's tags), and only then: a column whose words are cut keeps its "…" and every column stays.
import { expect, test } from 'bun:test';
import { cellWidth } from '../../term/prim/TableCells';
import { planTerm, type TermColumn } from './DataTableTermLayout';

const col = (id: string, o: Partial<TermColumn> = {}): TermColumn => ({ id, priority: 2, pinned: false, label: id, sortable: false, ...o });
// The agent picker at 120x40 in its drawer: room 89.
const picker = (name: Partial<TermColumn>): TermColumn[] => [
  col('name', { label: 'Agent', pinned: true, ...name }),
  col('can', { label: 'What it can do', width: '170px', priority: 1, want: 11 }),
  col('what', { label: 'What it is for', priority: 2, want: 42 }),
  col('model', { label: 'Model', width: '190px', priority: 3, want: 16 }),
];

test('a name whose words fit and whose tags do not: the lowest-priority column is left out, the tags show', () => {
  const p = planTerm(picker({ want: 41, words: 21 }), 89, cellWidth);
  expect(p.visible).toEqual(['name', 'can', 'what']);
  expect(p.cells.name!).toBeGreaterThanOrEqual(41);
});

test('no parts that give way (words unknown), or the words themselves cut: every column stays', () => {
  expect(planTerm(picker({ want: 41 }), 89, cellWidth).visible).toEqual(['name', 'can', 'what', 'model']);
  const long = planTerm(picker({ want: 70, words: 60 }), 89, cellWidth);
  expect(long.visible).toEqual(['name', 'can', 'what', 'model']);
});

test('the tags fit already: nothing is left out', () => {
  expect(planTerm(picker({ want: 30, words: 21 }), 89, cellWidth).visible).toEqual(['name', 'can', 'what', 'model']);
});

test('the tagged rows\' own need, beside a longer untagged name: the tags show, the lowest-priority column is named dropped', () => {
  const p = planTerm(picker({ want: 50, words: 21, partNeed: 41 }), 89, cellWidth);
  expect(p.cells.name!).toBeGreaterThanOrEqual(41);
  expect(p.visible).not.toContain('model');
  expect(p.dropped).toContain('model');
  const bare = planTerm(picker({ want: 50, partNeed: 41 }), 89, cellWidth);
  expect(bare.cells.name!).toBeGreaterThanOrEqual(41);
  expect(bare.visible).not.toContain('model');
});

test('every column is visible or named dropped', () => {
  for (const name of [{ want: 41, words: 21 }, { want: 50, words: 21, partNeed: 41 }, { want: 30, words: 21 }, { want: 41 }]) {
    for (const room of [60, 75, 89, 100]) {
      const p = planTerm(picker(name), room, cellWidth);
      expect([...p.visible, ...p.dropped].sort(), `${JSON.stringify(name)} @${room}`).toEqual(['can', 'model', 'name', 'what']);
    }
  }
});

test('the status column is never left out for a name\'s tags: it stays, or the table does not fit', () => {
  for (const [room, statusPri] of [[40, 2], [40, 1], [44, 2], [38, 2]] as const) {
    const cols = [col('name', { label: 'Name', pinned: true, want: 28, words: 20 }), col('status', { label: 'Status', width: '128px', priority: statusPri, want: 16 })];
    const p = planTerm(cols, room, cellWidth, 'status');
    expect(p.visible.includes('status') || !p.fits, `${room}/${statusPri}`).toBe(true);
    expect([...p.visible, ...p.dropped].sort()).toEqual(['name', 'status']);
  }
});
