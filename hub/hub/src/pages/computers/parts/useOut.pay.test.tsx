// Vitest: Pay now from Computers opens Billing's own pay checkout of that one subscription, over Wallet & usage, and
// closes back to where it was opened (the server's panel, or the Servers view). Never the bare Billing page.
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const go = vi.hoisted(() => vi.fn());
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  // Every page is served by this Hub load: a link goes to its path.
  return { ...kit, useGo: () => go, usePageLink: () => ({ kind: 'hub' }) };
});

import { links } from '../links';
import { useOut } from './useOut';

describe('useOut pay', () => {
  it('opens the pay checkout of the subscription, closing back to the server panel', () => {
    go.mockReset();
    const { result } = renderHook(() => useOut());
    result.current.pay('s1', links.server('node-7'));
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith('/billing?view=wallet&checkout=pay&sub=s1&from=%2Fcomputers%2Fservers%3Fserver%3Dnode-7');
  });

  it('with no place to return to, the checkout has no from', () => {
    go.mockReset();
    const { result } = renderHook(() => useOut());
    result.current.pay('s1');
    expect(go).toHaveBeenCalledWith('/billing?view=wallet&checkout=pay&sub=s1');
  });
});
