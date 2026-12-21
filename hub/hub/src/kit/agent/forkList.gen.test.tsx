// Vitest: the unconfirmed-forks list opens again on a new core generation. A bump drops every agent connection made
// before it (ask/registry.ts onBump), so a list kept on the old one would answer every Check as stale until the page is
// left; the same scope, read again, opens on the new context's connection (as useConversation does).
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bump } from '../../core/ctx';
import { boot, UID } from '../../core/test/env';
import { provideForkList, useForkList, type ForkListOps, type ForkListView } from './forkList';
import type { ForkOutcome } from './source';

const SCOPE = { computer: 'atlas.00a1', realm: 'global' };
const AT = { project: 'p1', id: 'c0a7150000000000000000a1', name: 'atlas' };

/** A provider whose every open is a new connection: its Check names the connection it ran on. */
function fakeProvider() {
  const opened: { account: string; n: number }[] = [];
  provideForkList({
    open(account): ForkListOps {
      const n = opened.length;
      opened.push({ account, n });
      return {
        rows: () => [],
        elsewhere: () => [],
        check: async () => ({ k: 'refused', words: `connection ${n}`, reason: 'gone' }) as ForkOutcome,
        hide: async () => true,
      };
    },
  });
  return opened;
}

let list: ForkListView | null = null;
function List() { list = useForkList(SCOPE, AT); return null; }

beforeEach(() => { boot(); list = null; });
afterEach(() => { cleanup(); provideForkList(null); });

describe('useForkList across a core generation', () => {
  it('a bump opens the same scope again, and a Check afterwards runs on the new connection', async () => {
    const opened = fakeProvider();
    const r = render(<List />);
    expect(opened).toEqual([{ account: UID, n: 0 }]);
    r.rerender(<List />);
    expect(opened).toHaveLength(1);
    act(() => { bump('switch'); });
    expect(opened).toEqual([{ account: UID, n: 0 }, { account: UID, n: 1 }]);
    let out: ForkOutcome | null = null;
    await act(async () => { out = await list!.check('hx-3'); });
    expect(out).toMatchObject({ words: 'connection 1' });
  });
});
