// Vitest: the API page's endpoint list hands the kit data view the same search and filters on every render, as the view
// asks (DataTableView.ts: "Keep it stable (useMemo), like `filters`"). New ones each render made the view run its whole
// match (about 1,400 endpoints), its facets and the page's groups again on every render.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as KitModule from '@kit';
import page from './page';
import strings from './strings.en.json';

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
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
});
afterEach(() => vi.restoreAllMocks());

describe('a stable search and filters for the data view', () => {
  it('the API page: typing a search re-renders the page, the view keeps its search and filters', async () => {
    await renderPage(page, { path: '/api?view=endpoints' });
    await screen.findByRole('table', { name: strings['list.label'] }, { timeout: 10000 });
    const loaded = () => seen.calls.filter((c) => Array.isArray(c.rows) && (c.rows as unknown[]).length > 0);
    // The catalog is in: then every keystroke renders the page again over the same rows.
    await waitFor(() => expect(loaded().length).toBeGreaterThan(0), { timeout: 10000 });
    const before = loaded().length;
    await userEvent.type(screen.getByRole('searchbox'), 'auth');
    await waitFor(() => expect(loaded().length).toBeGreaterThan(before + 2), { timeout: 10000 });
    expect(new Set(loaded().map((c) => c.filters)).size).toBe(1);
    expect(new Set(loaded().map((c) => c.search)).size).toBe(1);
  }, 30_000);
});
