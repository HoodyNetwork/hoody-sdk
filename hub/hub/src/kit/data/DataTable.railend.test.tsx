// Vitest: a rail list has an end column only when its rows carry actions. An empty one still takes its gap, which put the
// rows' text that far inside the toolbar's refresh button.
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { ListPaneContext } from '../layouts/pane';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  name: string;
}
const ROWS: Row[] = [{ id: 'a', name: 'alpha' }];
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } })];
const noop = () => undefined;
const ACTIONS = () => [{ id: 'rename', label: 'Rename', onAction: noop }];

const inRail = (withActions: boolean) =>
  render(
    <ListPaneContext.Provider value={{ list: true, rail: true }}>
      <DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} presentation="list" actions={withActions ? ACTIONS : undefined} />
    </ListPaneContext.Provider>,
  );
const frame = (c: HTMLElement) => c.querySelector('[data-rail]') as HTMLElement;

describe('rail end column', () => {
  it('is absent on a rail whose rows have no actions', () => {
    expect(frame(inRail(false).container).className).not.toMatch(/railEnd/);
  });

  it('is present on a rail whose rows carry actions', () => {
    expect(frame(inRail(true).container).className).toMatch(/railEnd/);
  });
});
