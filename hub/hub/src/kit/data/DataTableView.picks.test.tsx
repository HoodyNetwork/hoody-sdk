// useDataView with a page-owned picks store (DataViewOptions.picks): a table the page takes off screen and shows again
// comes back with what was picked; picks stored for another context never come back, and a context switch empties the
// store. Without a store the picks die with the view, as before.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { type DataView, type PicksStore, useDataView } from './DataTableView';

interface Box { id: string; name: string }
const ROWS: Box[] = [{ id: 'a1', name: 'atlas' }, { id: 'a2', name: 'borealis' }];
const col = createColumnHelper<Box>();
const COLUMNS = [col.accessor('name', { header: 'Name' })];

function store(): PicksStore & { kept: () => [string, string[]] | null } {
  let kept: [string, ReadonlySet<string>] | null = null;
  return {
    get: (context) => (kept && kept[0] === context ? kept[1] : undefined),
    set: (context, ids) => { kept = ids.size > 0 ? [context, ids] : null; },
    kept: () => (kept ? [kept[0], [...kept[1]]] : null),
  };
}

let view: DataView<Box> | undefined;
let show: (on: boolean) => void = () => undefined;
let folder: (name: string) => void = () => undefined;

function Table({ context, picks }: { context: string; picks?: PicksStore }) {
  view = useDataView({ rows: ROWS, columns: COLUMNS, getRowId: (r) => r.id, context, ...(picks ? { picks } : {}) });
  return null;
}
function Page({ picks }: { picks?: PicksStore }) {
  const [on, setOn] = useState(true);
  const [context, setContext] = useState('one');
  show = setOn;
  folder = setContext;
  return on ? <Table context={context} {...(picks ? { picks } : {})} /> : null;
}
async function mount(picks?: PicksStore) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Page {...(picks ? { picks } : {})} /> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
}
const ids = () => [...(view?.selected ?? [])];

describe('useDataView picks store', () => {
  it('a table taken off screen and shown again keeps its picks', async () => {
    const picks = store();
    await mount(picks);
    act(() => view!.setSelected(new Set(['a2'])));
    expect(ids()).toEqual(['a2']);
    act(() => show(false));
    act(() => show(true));
    expect(ids()).toEqual(['a2']);
    expect(view!.selectedRows.map((r) => r.name)).toEqual(['borealis']);
  });

  it('without a store the picks go with the table', async () => {
    await mount();
    act(() => view!.setSelected(new Set(['a2'])));
    act(() => show(false));
    act(() => show(true));
    expect(ids()).toEqual([]);
  });

  it('a context switch empties the picks and the store: going back never revives them', async () => {
    const picks = store();
    await mount(picks);
    act(() => view!.setSelected(new Set(['a1'])));
    expect(picks.kept()?.[1]).toEqual(['a1']);
    act(() => folder('two'));
    expect(ids()).toEqual([]);
    expect(picks.kept()).toBeNull();
    act(() => folder('one'));
    expect(ids()).toEqual([]);
  });

  it('picks stored for another context do not come back in this one', async () => {
    const picks = store();
    await mount(picks);
    act(() => view!.setSelected(new Set(['a1'])));
    act(() => show(false));
    act(() => folder('two'));
    act(() => show(true));
    expect(ids()).toEqual([]);
  });

  it('clearing the picks clears the store', async () => {
    const picks = store();
    await mount(picks);
    act(() => view!.setSelected(new Set(['a1'])));
    act(() => view!.setSelected(new Set()));
    expect(picks.kept()).toBeNull();
  });
});
