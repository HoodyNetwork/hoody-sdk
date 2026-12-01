// A header that may break onto two lines (meta.headerWraps): its column floors at the wider line, so a narrow table
// keeps the column with its header on two lines where a one-line header would drop it; a wide table keeps one line.
import { describe, expect, it } from 'vitest';
import { headerLines, headerWidth, headerWrapWidth, planColumns, type ColumnSpec } from './DataTableLayout';

describe('headerWraps', () => {
  it('breaks a label at its last space only', () => {
    expect(headerLines('Cores / threads')).toEqual(['Cores /', 'threads']);
    expect(headerLines('Kerne / Threads')).toEqual(['Kerne /', 'Threads']);
    expect(headerLines('Bandwidth')).toEqual(['Bandwidth']);
  });

  it('floors the column at its wider line, not the whole label', () => {
    const whole = headerWidth('Cores / threads', true);
    const wrapped = headerWrapWidth('Cores / threads', true);
    expect(wrapped).toBe(Math.max(headerWidth('Cores /', true), headerWidth('threads', true)));
    expect(wrapped).toBeLessThan(whole);
  });

  it('keeps the column in a room a one-line header would not fit, and gives it the whole label when there is room', () => {
    const whole = headerWidth('Cores / threads', true);
    const wrapped = headerWrapWidth('Cores / threads', true);
    const name: ColumnSpec = { id: 'name', priority: 1, pinned: true, size: 'fill', minWidth: 160 };
    const price: ColumnSpec = { id: 'price', priority: 1, pinned: false, size: 'fit', minWidth: 120, content: 120 };
    const cores = (headerMin: number): ColumnSpec => ({ id: 'cores', priority: 3, pinned: false, size: 'fit', minWidth: 82, content: Math.max(70, whole), headerMin });
    const room = 160 + 120 + Math.max(82, wrapped) + 4;
    expect(planColumns([name, cores(whole), price], room).dropped).toEqual(['cores']);
    const narrow = planColumns([name, cores(wrapped), price], room);
    expect(narrow.dropped).toEqual([]);
    expect(narrow.widths.cores).toBeLessThan(whole);
    expect(planColumns([name, cores(wrapped), price], 1000).widths.cores).toBe(whole);
  });
});
