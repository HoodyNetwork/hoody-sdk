import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DataTable } from '../data/DataTable';
import { Panel, TablePage } from './Layouts';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
afterEach(() => { vi.unstubAllGlobals(); });

const table = (label: string, empty = false) => (
  <DataTable label={label} search={label} data={empty ? [] : [{ name: 'atlas' }]} columns={[{ accessorKey: 'name', header: 'Name' }]} />
);

it('a card and a second table keep their own search when the main table joins the header', () => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: ResizeObserverCallback) {}
    observe(target: Element) {
      if (target.matches('header:has(h1)')) {
        this.callback([{ target, contentRect: { width: 1200 } } as ResizeObserverEntry], this);
      }
    }
    unobserve() {}
    disconnect() {}
  });
  const page = (empty = false) => (
    <TablePage header={{ title: 'Computers', count: 0, subtitle: 'Your computers.' }}>
      <Panel title="Projects">{table('Search projects')}</Panel>
      {table('Search computers', empty)}
      {table('Search servers')}
    </TablePage>
  );
  const { rerender } = render(page());
  const head = within(screen.getByRole('heading', { level: 1 }).closest('header')!);
  expect(head.getByRole('button', { name: 'About Computers' })).toBeVisible();
  expect(head.getByText('0')).toBeVisible();
  expect(head.getByRole('searchbox')).toBe(screen.getByPlaceholderText('Search computers'));
  for (const hint of ['Search projects', 'Search servers']) {
    expect(screen.getByPlaceholderText(hint).closest('[data-table-frame]')).not.toBeNull();
  }
  rerender(page(true));
  expect(head.queryByRole('searchbox')).toBeNull();
  expect(screen.getByPlaceholderText('Search servers').closest('[data-table-frame]')).not.toBeNull();
});
