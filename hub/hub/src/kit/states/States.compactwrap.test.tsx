// The one-line empty state (`compact`) in a table with nothing in it, judged on the real stylesheet and the drawn element: there is
// room below, so a sentence wider than a phone wraps. Kept on one line, the card cut its end off ("No records yet. Add one, or
// point the dom") without an ellipsis. In a widget it stays one line with an ellipsis.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DataTable } from '../data/DataTable';
import { useDataView } from '../data/DataTableView';
import { EmptyState } from './States';

const CSS = readFileSync(join(import.meta.dirname, 'States.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
const TEXT = /(?:^|\} )\.compactText \{([^}]*)\}/.exec(CSS)?.[1] ?? '';
const WRAP = { '--compact-empty-overflow': 'visible', '--compact-empty-white-space': 'normal', '--compact-empty-text-overflow': 'clip', '--compact-empty-wrap': 'anywhere' };
/** The rules that set the four words of a wrapping line, by their selector. */
const wrapping = [...CSS.matchAll(/([^{}]+) \{([^{}]*)\}/g)]
  .filter(([, , body]) => Object.entries(WRAP).every(([k, v]) => body!.includes(`${k}: ${v};`)))
  .map(([, selector]) => selector!.trim());

interface Row { id: string; name: string }
const COLUMNS = [createColumnHelper<Row>().accessor('name', { header: 'Name', meta: { pinned: true } })];
const SENTENCE = 'Nothing here yet. Add one, or point it at a computer.';

function Page() {
  const view = useDataView({ rows: [] as Row[], columns: COLUMNS, getRowId: (r) => r.id, search: ['name'] });
  return (
    <>
      <DataTable fill={false} label="Rows" columns={COLUMNS} view={view} empty={<EmptyState size="compact" icon="dns" title={SENTENCE} />} />
      <EmptyState size="compact" icon="dns" title="In a widget" />
    </>
  );
}

afterEach(cleanup);

describe('a compact empty state', () => {
  it('wraps in a table with nothing in it, and only there', async () => {
    const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/'] }) });
    await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
    const wraps = (words: string) => {
      const line = screen.getByText(words).closest('[data-empty-compact]')!;
      return wrapping.some((selector) => line.matches(selector));
    };
    expect(wraps(SENTENCE)).toBe(true);
    expect(wraps('In a widget')).toBe(false);
  });

  it('is one line with an ellipsis everywhere else', () => {
    expect(TEXT).toContain('white-space: var(--compact-empty-white-space, nowrap);');
    expect(TEXT).toContain('text-overflow: var(--compact-empty-text-overflow, ellipsis);');
    expect(TEXT).toContain('overflow: var(--compact-empty-overflow, hidden);');
    expect(TEXT).toContain('overflow-wrap: var(--compact-empty-wrap, normal);');
  });
});
