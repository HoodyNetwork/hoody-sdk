// A table during a theme preview (kit/data/DataTable.tsx writeStored): the view the person picks is saved without a
// preview, and none is written while one draws (core/themeApply.ts themePreviewLive). Whether a table also saves its
// view when it is first drawn is the table's own business, not judged here.
import { createColumnHelper } from '@tanstack/react-table';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { previewTheme, themePreviewLive } from '@core/themeApply';
import { DataTable } from '@kit/data/DataTable';
import { buildSimple } from '@kit/theme/v3/documents';
import { canonicalText, readReadyMade } from '@kit/theme/v3/read';
import { installThemeApply } from './themePreview';

vi.mock('@kit/nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

type Row = { id: string; name: string };
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name' })];
const ROWS: Row[] = [{ id: 'a', name: 'alpha' }];
const KEY = 'hub.v3.table.preview-test';

const offs: Array<() => void> = [];
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  localStorage.clear();
});

function simpleDoc() {
  const r = readReadyMade(canonicalText(buildSimple()));
  if (!r.ok) throw new Error(`simple refused: ${r.code}`);
  return r.value;
}
const table = () => render(<DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} storageKey="preview-test" presentation="table" />);

/** The person picks Compact in the table's View menu: a choice of their own, always saved outside a preview. */
async function pickCompact() {
  fireEvent.click(screen.getByRole('button', { name: 'View options' }));
  fireEvent.click(await screen.findByText('Compact'));
}

describe('a table during a theme preview', () => {
  it('without a preview: the person\'s choice is saved', async () => {
    table();
    await pickCompact();
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toMatchObject({ density: 'compact' });
  });
  it('while a preview draws: no saved view is written, a choice included; after its end, writes resume', async () => {
    offs.push(installThemeApply());
    let h!: ReturnType<typeof previewTheme>;
    act(() => {
      h = previewTheme(simpleDoc());
    });
    expect(themePreviewLive()).toBe(true);
    table();
    expect(screen.getByText('alpha')).toBeTruthy();
    await pickCompact();
    expect(localStorage.getItem(KEY)).toBeNull();
    cleanup();
    act(() => h.end());
    expect(themePreviewLive()).toBe(false);
    table();
    await pickCompact();
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toMatchObject({ density: 'compact' });
  });
});
