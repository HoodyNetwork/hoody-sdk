// A message taken back into the box, and then a reload of the tab: its words come back (drafts), and it goes with nothing, never with what
// is open by then.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ account: 'acc' as string | null }));
vi.mock('@core', async (real) => ({ ...(await real<object>()), capture: () => ({ account: st.account }) }));
import { holdPage, NO_PAGE, releasePage, reloadForTests, useHeldPage, usePageContext } from './pageContext';
import type { PageSees } from './pageSees';

const K = 'acc|p1|c1|r1';
const read = () => renderHook(() => useHeldPage(K)).result.current;
const reload = () => { cleanup(); act(reloadForTests); };

beforeEach(() => { st.account = 'acc'; sessionStorage.clear(); reload(); });
afterEach(() => { reload(); sessionStorage.clear(); });

it('a page taken back is one the chat was not told of: the emptied box offers it again', () => {
  const page: PageSees = { sign: 'folder', line: 'Files', context: 'The Hub shows Files', asks: [] };
  const box = renderHook(() => usePageContext('dock|1|0', page, null));
  const text = box.result.current.wrap('List the logs');
  act(() => { box.result.current.went(); });
  expect(box.result.current.shown).toBe(false);
  act(() => { holdPage(K, text); releasePage(K); });
  expect(box.result.current.shown).toBe(true);
});

it('goes with nothing after a reload, until the box is empty', () => {
  act(() => { holdPage(K, 'Restart it'); });
  reload();
  expect(read()).toBe(NO_PAGE);
  act(() => { releasePage(K); });
  expect(read()).toBeUndefined();
  reload();
  expect(read()).toBeUndefined();
});

it('a box drawn empty before the account is known takes nothing away', () => {
  act(() => { holdPage(K, 'Restart it'); });
  reload();
  st.account = null;
  expect(read()).toBeUndefined();
  act(() => { releasePage(K); });
  st.account = 'acc';
  expect(read()).toBe(NO_PAGE);
});
