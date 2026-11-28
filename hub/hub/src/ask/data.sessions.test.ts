// The live chat-list read (liveIO.sessions): its query goes through core's route builder, which refuses any key the route
// does not declare (ROUTE_QUERY, nothing sent). The Board picker and the dock's Recent read it, page by page, most recently
// active first: the request reaches the transport with limit, page and order=last_active.
import { afterEach, describe, expect, it } from 'vitest';
import { boot, onFetch, R1, TARGET, UID } from '../core/test/env';
import { setIdentity } from '../core/ctx';
import { liveIO } from './data';

afterEach(() => { onFetch(() => ({ status: 200, body: {} })); });

describe('liveIO.sessions reaches the agent', () => {
  it('page 2 is asked with limit=50, page=2 and order=last_active, and its answer comes back', async () => {
    boot();
    setIdentity({ id: UID, banned: false });
    const seen: string[] = [];
    onFetch((c) => {
      seen.push(c.method + ' ' + c.url);
      return { status: 200, body: { items: [{ id: 's-51' }], meta: { total: 51 } } };
    });
    const b = await liveIO(TARGET).sessions(R1, 2);
    expect(b).toEqual({ items: [{ id: 's-51' }], meta: { total: 51 } });
    const got = seen.filter((s) => /\/sessions(\?|$)/.test(s));
    expect(got).toHaveLength(1);
    const q = new URL(got[0]!.slice(got[0]!.indexOf(' ') + 1), 'https://x.invalid').searchParams;
    expect([q.get('limit'), q.get('page'), q.get('order')]).toEqual(['50', '2', 'last_active']);
  });
});
