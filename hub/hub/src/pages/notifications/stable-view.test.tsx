// Vitest: the Inbox hands the kit data view the same search and filters on every render while its rows stay the same,
// as the view asks (DataTableView.ts: "Keep it stable (useMemo), like `filters`"). New ones each render made the view
// run its whole match, its facets and the groups again on every render.
import { renderPage, screen, userEvent } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as KitModule from '@kit';
import page from './page';

const seen = vi.hoisted(() => ({ calls: [] as Array<{ search: unknown; filters: unknown; rows: unknown }> }));
vi.mock('@kit', async (orig) => {
  const real = await orig<typeof KitModule>();
  return {
    ...real,
    useDataView: ((o: Parameters<typeof real.useDataView>[0]) => {
      seen.calls.push({ search: o.search, filters: o.filters, rows: o.rows });
      return real.useDataView(o);
    }) as typeof real.useDataView,
  };
});

beforeEach(() => {
  seen.calls.length = 0;
});
afterEach(() => vi.restoreAllMocks());

describe('a stable search and filters for the data view', () => {
  it('the Inbox: typing a search re-renders it, the view keeps its search and filters', async () => {
    await renderPage(page, { path: '/notifications' });
    await screen.findByRole('table', {}, { timeout: 10000 });
    await userEvent.type(await screen.findByRole('searchbox', undefined, { timeout: 10000 }), 'Payment');
    // The calls over one same list of rows (the largest such run: the Inbox while the search was typed): one search and
    // one filter list.
    const byRows = new Map<unknown, typeof seen.calls>();
    for (const c of seen.calls) if (Array.isArray(c.rows) && c.rows.length > 0) byRows.set(c.rows, [...(byRows.get(c.rows) ?? []), c]);
    const same = [...byRows.values()].sort((a, b) => b.length - a.length)[0] ?? [];
    expect(same.length).toBeGreaterThan(3);
    // Both read the folds (a fold counts as unread while any notice in it is), so they are made again when the folds
    // change (the first keystroke unfolds them), never per render.
    expect(new Set(same.map((c) => c.filters)).size, 'filters').toBeLessThanOrEqual(2);
    expect(new Set(same.map((c) => c.search)).size, 'search').toBeLessThanOrEqual(2);
  }, 30_000);
});
