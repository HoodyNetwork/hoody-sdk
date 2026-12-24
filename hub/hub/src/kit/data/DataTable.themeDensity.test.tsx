// A theme's density default and the "person chose this" mark. A table
// draws the person's choice, else the theme's default (followed as it changes), else today's start; it writes only what
// the person changes in the View menu, marked, and nothing at all in a preview. Mount, remount, a theme switch and a
// preview's end leave storage as it was.
import { createColumnHelper } from '@tanstack/react-table';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
import { TableThemeContext, type TableTheme } from './DataTable.theme';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

type Row = { id: string; name: string; ram: string };
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } }), col.accessor('ram', { header: 'RAM', meta: { priority: 3 } })];
const ROWS: Row[] = [{ id: 'a', name: 'alpha', ram: '8 GB' }];
const KEY = 'hub.v3.table.density-test';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const Table = (p: { densityDefault?: 'normal' | 'compact'; density?: 'normal' | 'compact'; preview?: boolean }) => (
  <DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} storageKey="density-test" presentation="table" {...p} />
);
const inTheme = (theme: TableTheme, ui: ReactElement) => <TableThemeContext.Provider value={theme}>{ui}</TableThemeContext.Provider>;
const drawn = () => document.querySelector('[data-density]')?.getAttribute('data-density');
const saved = () => localStorage.getItem(KEY);
const savedJson = () => JSON.parse(saved() ?? 'null') as Record<string, unknown> | null;

async function pick(name: string, role: 'menuitem' | 'menuitemcheckbox' = 'menuitem') {
  await userEvent.click(screen.getByRole('button', { name: 'View options' }));
  const menu = await screen.findByRole('menu', { name: 'View options' });
  await userEvent.click(within(menu).getByRole(role, { name }));
}

describe('no theme: today, less the mount write', () => {
  it('starts as before (unmarked stored, then the page density, then normal) and a mount writes nothing', () => {
    render(<Table />);
    expect(drawn()).toBe('normal');
    expect(saved()).toBeNull();
    cleanup();
    render(<Table density="compact" />);
    expect(drawn()).toBe('compact');
    expect(saved()).toBeNull();
    cleanup();
    localStorage.setItem(KEY, JSON.stringify({ density: 'compact' }));
    render(<Table density="normal" />);
    expect(drawn()).toBe('compact');
    expect(saved()).toBe(JSON.stringify({ density: 'compact' }));
  });

  it('a View menu choice is written with its mark, merged into the entry', async () => {
    localStorage.setItem(KEY, JSON.stringify({ collapsed: ['g1'] }));
    render(<Table />);
    await pick('Compact');
    expect(drawn()).toBe('compact');
    expect(savedJson()).toEqual({ collapsed: ['g1'], density: 'compact', chosen: { density: true } });
  });
});

describe('a theme density default', () => {
  it('beats an unmarked stored density and the page density, and the mount writes nothing', () => {
    localStorage.setItem(KEY, JSON.stringify({ density: 'normal', hidden: [] }));
    const before = saved();
    render(inTheme({ densityDefault: 'compact' }, <Table density="normal" />));
    expect(drawn()).toBe('compact');
    expect(saved()).toBe(before);
  });

  it('is followed reactively (a theme switch) and the switch writes nothing', () => {
    const { rerender } = render(<Table densityDefault="compact" />);
    expect(drawn()).toBe('compact');
    rerender(<Table densityDefault="normal" />);
    expect(drawn()).toBe('normal');
    rerender(<Table />);
    expect(drawn()).toBe('normal');
    expect(saved()).toBeNull();
  });

  it('the prop beats the context', () => {
    render(inTheme({ densityDefault: 'compact' }, <Table densityDefault="normal" />));
    expect(drawn()).toBe('normal');
  });

  it("after a menu choice, the person's density wins over every theme, across a remount", async () => {
    const { rerender } = render(<Table densityDefault="normal" />);
    await pick('Compact');
    expect(drawn()).toBe('compact');
    rerender(<Table densityDefault="normal" />);
    expect(drawn()).toBe('compact');
    cleanup();
    const stored = saved();
    render(<Table densityDefault="normal" />);
    expect(drawn()).toBe('compact');
    expect(saved()).toBe(stored);
  });

  it('a remount writes nothing', () => {
    render(<Table densityDefault="compact" />);
    cleanup();
    render(<Table densityDefault="compact" />);
    expect(saved()).toBeNull();
  });
});

describe('a preview', () => {
  it('a preview table writes nothing, even on a View menu choice; its end leaves storage unchanged', async () => {
    localStorage.setItem(KEY, JSON.stringify({ density: 'normal' }));
    const before = saved();
    render(<Table preview densityDefault="compact" />);
    expect(drawn()).toBe('compact');
    await pick('Comfortable');
    expect(drawn()).toBe('normal');
    expect(saved()).toBe(before);
    cleanup();
    // The preview is discarded: the table outside it draws the stored entry again, and nothing was written.
    render(<Table />);
    expect(drawn()).toBe('normal');
    expect(saved()).toBe(before);
  });

  it("the theme context's preview counts too", async () => {
    render(inTheme({ preview: true }, <Table />));
    await pick('Compact');
    expect(saved()).toBeNull();
  });
});

describe('columns', () => {
  it('a column choice is written with the columns mark and keeps a density mark', async () => {
    localStorage.setItem(KEY, JSON.stringify({ density: 'compact', chosen: { density: true } }));
    render(<Table />);
    await pick('RAM', 'menuitemcheckbox');
    const s = savedJson()!;
    expect(s.hidden).toEqual(['ram']);
    expect(s.chosen).toEqual({ density: true, columns: true });
    expect(s.density).toBe('compact');
  });

  it('the stored hidden list is read as before, marked or not', () => {
    localStorage.setItem(KEY, JSON.stringify({ hidden: ['ram'] }));
    render(<Table />);
    expect(screen.queryByText('8 GB')).toBeNull();
    act(() => undefined);
  });
});
