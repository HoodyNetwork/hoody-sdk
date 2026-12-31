// Vitest: the width a table is planned for is what its rows have: without the scroll bar's room, and without the room one look
// keeps before the rows for a selected row's bar (DataTable.module.css --bar-out). Planned with it, every such table was 8 px wider
// than its box, which cut the end of its last column. DataTable.room.spec.ts measures the same in a browser.
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  name: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true, list: 'primary' } })];
const real = window.getComputedStyle.bind(window);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each([
  ['nothing before the rows', '0px', 893],
  ['8 px before the rows', '8px', 885],
])('%s', (_what, before, planned) => {
  // As a browser answers for a box of 900 px: its computed width holds its padding.
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    if (!(el instanceof HTMLElement) || !el.hasAttribute('data-scroll-box')) return real(el, pseudo);
    const say: Record<string, string> = { '--keep-room': '7px', 'padding-inline-start': before };
    return { width: '900px', getPropertyValue: (v: string) => say[v] ?? '' } as unknown as CSSStyleDeclaration;
  });
  render(<DataTable label="Things" data={[{ id: 'a', name: 'Alpha' }]} columns={COLUMNS} getRowId={(r) => r.id} />);
  expect(document.querySelector('[data-scroll-box]')?.getAttribute('data-plan-width')).toBe(String(planned));
});
