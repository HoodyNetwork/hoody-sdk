// "Your servers" on the page Plans after a read that failed: said once, with one Try again, and never "couldn't be read"
// over servers that stand there.
import { renderPage, screen, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import page from '../../../plans/page';
import words from './strings.en.json';
import { LYNX_SUB, resetWorldMoney, setAutoRenew } from './world.money';

const fx = vi.hoisted(() => ({ subs: 'ok' as 'ok' | 'stale' | 'some', kinds: 'ok' as 'ok' | 'none', domains: 'ok' as 'ok' | 'none', orders: 'ok' as 'ok' | 'none', refetch: vi.fn() }));
vi.mock('../../domains.data', async (orig) => {
  const a = await orig<{ useOwnDomains: (on: boolean) => Record<string, unknown> }>();
  return { ...a, useOwnDomains: (on: boolean) => { const r = a.useOwnDomains(on); return fx.domains === 'none' ? { ...r, rows: [], reading: false, unread: true } : r; } };
});
vi.mock('../../servers/data', async (orig) => {
  const a = await orig<{ useReservations: () => Record<string, unknown> }>();
  return { ...a, useReservations: () => { const r = a.useReservations(); return fx.orders === 'none' ? { ...r, data: undefined, isPending: false, error: new Error('not read'), refetch: fx.refetch } : r; } };
});
vi.mock('../../data', async (orig) => {
  const a = await orig<{ useSubs: () => Record<string, unknown> & { data?: Record<string, unknown> }; useKindsRead: () => Record<string, unknown> }>();
  return {
    ...a,
    // A failed refresh keeps its last answer and says it failed.
    useSubs: () => {
      const r = a.useSubs();
      if (fx.subs === 'some') return { ...r, data: r.data && { ...r.data, partial: { shown: 2, total: 9 } }, refetch: fx.refetch };
      return fx.subs === 'stale' ? { ...r, isError: true, error: new Error('refresh failed'), refetch: fx.refetch } : r;
    },
    // The rented machines were never read.
    useKindsRead: () => {
      const r = a.useKindsRead();
      return fx.kinds === 'none' ? { ...r, data: undefined, isError: true, isPending: false, error: new Error('not read') } : r;
    },
  };
});

beforeEach(() => {
  fx.subs = 'ok';
  fx.kinds = 'ok';
  fx.domains = 'ok';
  fx.orders = 'ok';
  fx.refetch.mockReset();
});
afterEach(resetWorldMoney);

const open = async (said: string | RegExp = 'Bright Lynx') => {
  await renderPage(page, { state: 'world', path: '/plans' });
  const block = await screen.findByRole('region', { name: 'Your servers' }, { timeout: 15_000 });
  await within(block).findByText(said, {}, { timeout: 15_000 });
  return block;
};

describe('Your servers after a failed read', () => {
  it('a failed refresh keeps the servers, says once that they may be out of date, and Try again reads again', async () => {
    fx.subs = 'stale';
    const block = await open();
    expect(within(block).getByText(words.stale)).toBeInTheDocument();
    expect(screen.queryByText(words.unread)).toBeNull();
    expect(document.querySelector('[data-band="held-stale"]')).toBeNull();
    expect(within(block).getByRole('button', { name: 'Turn on auto-renew for Bright Lynx' })).toBeEnabled();
    expect(fx.refetch).not.toHaveBeenCalled();
    await userEvent.click(within(block).getByRole('button', { name: words.again }));
    expect(fx.refetch).toHaveBeenCalledTimes(1);
  });

  it('with only a part read, it says that some are missing', async () => {
    fx.kinds = 'none';
    const block = await open();
    expect(within(block).getByText(words.part)).toBeInTheDocument();
    // A number beside the title would say that these are all.
    expect(within(block).getByRole('heading', { level: 2 }).nextElementSibling).toBeNull();
    expect(screen.queryByText(words.unread)).toBeNull();
  });

  it('an answer that is not all of them is said too, and no number stands beside the title', async () => {
    fx.subs = 'some';
    const block = await open();
    expect(within(block).getByText(words.part)).toBeInTheDocument();
    expect(within(block).getByRole('heading', { level: 2 }).nextElementSibling).toBeNull();
    await userEvent.click(within(block).getByRole('button', { name: words.again }));
    expect(fx.refetch).toHaveBeenCalledTimes(1);
  });

  it('orders that could not be read are said, with their own Try again and the way to them', async () => {
    fx.orders = 'none';
    const block = await open();
    expect(within(block).getByText(words['orders.unread'])).toBeInTheDocument();
    expect(within(block).getByRole('heading', { level: 2 }).nextElementSibling).toBeNull();
    expect(within(block).getByRole('button', { name: words.orders })).toBeInTheDocument();
    await userEvent.click(within(block).getByRole('button', { name: words.again }));
    expect(fx.refetch).toHaveBeenCalledTimes(1);
  });

  it('while the domains the wallet pays too are not read, the sum is said as the least', async () => {
    fx.domains = 'none';
    // Bright Lynx is renewed, so nothing is more urgent than what the wallet lacks.
    setAutoRenew(LYNX_SUB, true);
    const block = await open(/^Add at least \$\d+\.\d\d to cover every automatic renewal until \w+ \d+(, \d{4})?\.$/);
    expect(within(block).getByRole('button', { name: words['next.funds'] })).toBeEnabled();
  });

  it('a healthy read says nothing', async () => {
    const block = await open();
    for (const k of ['unread', 'part', 'stale', 'orders.unread'] as const) expect(within(block).queryByText(words[k])).toBeNull();
    expect(within(block).getByRole('heading', { level: 2 }).nextElementSibling).toHaveTextContent('4');
  });
});
