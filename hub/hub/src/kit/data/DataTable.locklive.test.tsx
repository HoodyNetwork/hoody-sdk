// Vitest: the table's selection obeys the Form lock that is SHOWN. A transition that unlocks the Form and suspends is
// rendered but not committed: the page still shows the Form locked, so Esc (the document listener that ends a
// selection) clears nothing. The lock a key or click reads is the one published at commit.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createColumnHelper } from '@tanstack/react-table';
import { Suspense, startTransition, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FormStateProvider } from '../forms/lock';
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
const ROWS: Row[] = [
  { id: 'a', name: 'alpha' },
  { id: 'b', name: 'bravo' },
];

const never = new Promise<void>(() => undefined);
function Suspender({ on }: { on: boolean }): null {
  if (on) throw never;
  return null;
}

let unlockSuspended: () => void = () => {};
const changes: string[][] = [];
function Host() {
  const [locked, setLocked] = useState(true);
  const [suspend, setSuspend] = useState(false);
  const [sel, setSel] = useState<Set<string>>(() => new Set(['a']));
  unlockSuspended = () => startTransition(() => {
    setLocked(false);
    setSuspend(true);
  });
  return (
    <FormStateProvider value={{ locked, busy: locked, outcome: null }}>
      <Suspender on={suspend} />
      <DataTable
        label="Things"
        presentation="table"
        data={ROWS}
        columns={COLUMNS}
        getRowId={(r) => r.id}
        selectable
        selectedIds={sel}
        onSelectionChange={(ids) => {
          changes.push([...ids]);
          setSel(ids);
        }}
      />
    </FormStateProvider>
  );
}

describe('DataTable: the committed Form lock', () => {
  it('an unlock that suspends (not committed) lets no Esc clear the selection of the Form still shown locked', async () => {
    changes.length = 0;
    render(
      <Suspense fallback={<p>fallback</p>}>
        <Host />
      </Suspense>,
    );
    expect(screen.getByText('alpha')).toBeInTheDocument();
    await act(async () => {
      unlockSuspended();
      await new Promise((r) => setTimeout(r, 20));
    });
    // The transition suspended: the old screen stays (no fallback), the Form still locked.
    expect(screen.queryByText('fallback')).toBeNull();
    expect(screen.getByText('alpha')).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'Escape' });
    });
    expect(changes).toEqual([]);
  });
});
