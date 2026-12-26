// Vitest: Delete Bot when the part of the Hub that tidies up after a ready-made Bot does not load (a page left open over a
// new Hub, a short break in the connection). The Bot is deleted all the same, once.
import { CoreQueryProvider } from '@core';
import { R1, UID, boot, calls, onFetch } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { registerTargets, useBotAction } from './data';

const tried = vi.hoisted(() => ({ count: 0 }));
vi.mock('./ready/live', () => {
  tried.count += 1;
  throw new Error('Failed to fetch dynamically imported module');
});

it('deletes the Bot all the same, and says that its timer may be left', async () => {
  boot({ realm: R1 });
  onFetch((c) => {
    const path = c.url.split('?')[0] ?? '';
    if (c.method === 'DELETE') return { status: 200, body: {} };
    if (path.endsWith('/projects/p1')) return { status: 200, body: { data: { id: 'p1', user_id: UID } } };
    if (path.includes('bot-urls')) return { status: 200, body: { data: { bot_urls: [], next_cursor: null } } };
    return { status: 200, body: { items: [], meta: { total: 0 }, suspended_count: 0 } };
  });
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  const h = renderHook(() => useBotAction({ botKey: `c1~${R1}~chief`, uid: 'u-1' }), { wrapper: CoreQueryProvider });
  let result: unknown;
  await act(async () => {
    result = await h.result.current.run({ action: 'delete' });
  });
  expect(tried.count).toBeGreaterThan(0);
  expect(result).toMatchObject({ outcome: 'done', data: { timerLeft: true } });
  expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url.split('?')[0])).toEqual([expect.stringMatching(/\/bots\/chief$/)]);
});
