// Vitest: on the page, a text search that ended before the oldest entry with nothing found says "Nothing found yet" and
// offers to search on, never "no matches"; with rows found and more left to search, a quiet note says so. Told to slow
// down in between, Retry goes on from there.
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent } from '@app/testing';
import { rowsEvery } from './fake-kit';
import strings from './strings.en.json';
import type * as WorldModule from './world';

const logs = vi.hoisted(() => ({ refuse: false, asked: [] as string[] }));

vi.mock('./world', async (orig) => {
  const m = await orig<typeof WorldModule>();
  // 700 rows, one search looks at 300 of them: the only match is in the second stretch.
  const kit = rowsEvery(700, Date.now() - 1000).map((r) => (r.id === 200 ? { ...r, url: '/needle' } : r));
  return {
    ...m,
    fixtureApi: () => {
      const api = m.fixtureApi({ kit, searchRows: 300, delayMs: 0 });
      const read: typeof api.kit = (k, path, o) => {
        if (path.startsWith('/_logs?')) logs.asked.push(path);
        return logs.refuse ? Promise.reject({ status: 429, code: 'rate_limited', retryAfterMs: 0 }) : api.kit(k, path, o);
      };
      return { ...api, kit: read };
    },
  };
});
const { default: page } = await import('./page');
const table = strings as Record<string, string>;

afterEach(() => { cleanup(); logs.refuse = false; logs.asked.length = 0; });

it('an empty unfinished search: "Nothing found yet" with Search older entries, then the match and the note', async () => {
  await renderPage(page, { path: '/logs?src=visits&q=%2Fneedle' });
  const more = await screen.findByRole('button', { name: table['act.searchOlder']! }, { timeout: 8000 });
  expect(screen.getByText(table['st.noneYetTitle']!)).toBeTruthy();
  expect(screen.queryByText(table['st.noMatchesTitle']!)).toBeNull();
  await act(async () => { await userEvent.setup().click(more); });
  expect(await screen.findByText(new RegExp(table['note.unfinished']!), undefined, { timeout: 8000 })).toBeTruthy();
  expect(screen.queryByText(table['st.noneYetTitle']!)).toBeNull();
});

it('Search older entries refused (429): Retry goes on where the search stopped, not from the newest entry', async () => {
  await renderPage(page, { path: '/logs?src=visits&q=%2Fneedle' });
  const more = await screen.findByRole('button', { name: table['act.searchOlder']! }, { timeout: 8000 });
  logs.refuse = true;
  await act(async () => { await userEvent.setup().click(more); });
  const retry = await screen.findByRole('button', { name: table['act.retry']! }, { timeout: 8000 });
  logs.refuse = false;
  logs.asked.length = 0;
  await act(async () => { await userEvent.setup().click(retry); });
  expect(await screen.findByText(new RegExp(table['note.unfinished']!), undefined, { timeout: 8000 })).toBeTruthy();
  expect(logs.asked).toHaveLength(1);
  expect(logs.asked[0]).toMatch(/[?&]beforeId=401(&|$)/);
});
