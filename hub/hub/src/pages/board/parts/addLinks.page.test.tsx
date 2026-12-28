// useAddLinks takes each Add link once. `page` (a port's whole page) counts only with the switch board_pair on: off, an address that has
// one is the link it always was, also when `page` changes while the address has not dropped the link yet.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

// The address and its history entry, held by the test: the navigation that drops the link is only written down, as a slow one would be.
const at = vi.hoisted(() => ({ entry: 'e1', search: {} as Record<string, string | undefined>, gone: [] as string[], toasts: [] as string[] }));
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useGo: () => (href: string) => { at.gone.push(href); },
  useHiddenNow: () => () => false,
  useLocationEntry: () => at.entry,
  useSearchParam: (name: string) => [at.search[name], () => undefined],
  showToast: (c: { title: string }) => { at.toasts.push(c.title); return 'toast-1'; },
}));

import { useAddLinks } from './addLinks';

const C = '0123456789abcdef01234567';
const ITEMS = '/orders/12?tab=items', HISTORY = '/orders/12?tab=history';
const link = (page?: string) => ({ add: 'port-3000', cid: C, path: '/orders/12', ...(page === undefined ? {} : { page }) });

beforeEach(() => { at.entry = 'e1'; at.gone.length = 0; at.toasts.length = 0; });
afterEach(() => { vi.unstubAllGlobals(); });

/** One Board that sees these addresses one after the other; the entry stays the same unless one is named. */
function see(...steps: ReadonlyArray<{ page?: string; entry?: string }>) {
  at.search = link(steps[0]!.page);
  const h = renderHook(() => useAddLinks());
  for (const s of steps.slice(1)) { if (s.entry) at.entry = s.entry; at.search = link(s.page); act(() => { h.rerender(); }); }
  return h.result.current.queue.map((x) => x.ref);
}

describe('an Add link whose page changes in one history entry', () => {
  it('switch off: it is one link, taken once, and its page is not read', () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    const plain = { cid: C, protocol: 'http', port: 3000, path: '/orders/12' };
    expect(see({ page: ITEMS }, { page: HISTORY }, {}, { page: '/other?x=1' })).toEqual([plain]);
    expect(at.gone).toEqual(['/board']);
    expect(at.toasts).toEqual([]);
  });

  it('switch off: the same link sent again, a new entry, is taken again, as ever', () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    expect(see({ page: ITEMS }, { page: ITEMS, entry: 'e2' })).toHaveLength(2);
  });

  it('switch on: another page is another link', () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', true);
    expect(see({ page: ITEMS }, { page: ITEMS }, { page: HISTORY })).toEqual([ITEMS, HISTORY].map((page) => ({ cid: C, protocol: 'http', port: 3000, path: '/orders/12', page })));
  });
});
