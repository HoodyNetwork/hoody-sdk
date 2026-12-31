// Vitest: what Billing makes of the subscriptions read in two places where money or a server is at stake.
// The band of several servers on hold names the ones deleted first, whatever the list's order. And a payment that went
// through keeps its receipt when the read its own success starts fails: one payment, one receipt. One still out keeps
// "Paying" the same way, and a kept one opened from its band keeps its receipt once the answer dropped it.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useMemo, useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetUnknownCheckouts } from './data';
import type * as Data from './data';
import { PAY } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const HELD = 'a1b2c3d4e5f60718293a4b02';
const ctl = vi.hoisted(() => {
  const subs = new Set<() => void>();
  const c = { fails: false, empty: false, days: null as null | readonly (number | null)[], kept: null as null | { key: string; title: string; target: Record<string, unknown> }, resent: 0, version: 0 };
  return {
    c,
    fail(v: boolean) {
      c.fails = v;
      c.version++;
      for (const f of subs) f();
    },
    /** The next read answers, without a single server in it. */
    empty(v: boolean) {
      c.empty = v;
      c.version++;
      for (const f of subs) f();
    },
    subscribe(f: () => void) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
});
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useSubs: () => {
      const q = real.useSubs();
      const version = useSyncExternalStore(ctl.subscribe, () => ctl.c.version);
      return useMemo(() => {
        const days = ctl.c.days;
        // Each held server's own deletion time, in days from now (null: none known), in the list's order.
        const data =
          days && q.data
            ? { ...q.data, subs: q.data.subs.map((s: any, i: number) => ({ ...s, delete_at: days[i] === null ? undefined : new Date(Date.now() + days[i]! * 86_400_000).toISOString() })) }
            : ctl.c.empty && q.data ? { ...q.data, subs: [] } : q.data;
        // As TanStack: a failed refresh keeps the rows it had.
        return { ...q, data, ...(ctl.c.fails ? { isError: true, error: new Error('read failed') } : {}) } as typeof q;
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [q, version]);
    },
    // A payment kept without an answer, whose server left the list: sent again after the person's confirm, it is found done.
    useUnknownCheckouts: () => {
      const all = real.useUnknownCheckouts();
      return useMemo(() => (ctl.c.kept ? ([ctl.c.kept] as unknown as typeof all) : all), [all]);
    },
    heldAttemptShown: (e: Parameters<typeof real.heldAttemptShown>[0]) => (ctl.c.kept ? { key: ctl.c.kept.key, maxCents: 1000, sig: 'fixture', renew: null } : real.heldAttemptShown(e)),
    resendHeldAttempt: (...a: Parameters<typeof real.resendHeldAttempt>) => {
      if (!ctl.c.kept) return real.resendHeldAttempt(...a);
      ctl.c.resent += 1;
      return Promise.resolve({ check: 'done', replayed: true });
    },
  };
});

beforeEach(() => resetUnknownCheckouts());
afterEach(() => {
  ctl.c.fails = false;
  ctl.c.empty = false;
  ctl.c.days = null;
  ctl.c.kept = null;
  ctl.c.resent = 0;
});

describe('several servers on hold', () => {
  const lines = async (): Promise<string[]> => {
    await waitFor(() => expect(document.querySelectorAll('[data-held-line]').length).toBeGreaterThan(0), { timeout: 10_000 });
    return [...document.querySelectorAll('[data-held-line]')].map((el) => (el.textContent ?? '').split(':')[0]!);
  };
  it('the band names the three deleted first, the first of all first, wherever they stand in the list', async () => {
    ctl.c.days = [6, 5, 4, 1.5, 3];
    await renderPage(page, { state: 'held-5', path: '/billing?view=documents' });
    expect(await lines()).toEqual(['Workshop 4', 'Workshop 5', 'Workshop 3']);
    expect(document.querySelector('[data-band="held-server"]')).toHaveTextContent('2 more servers are held');
  });
  it('one with no known deletion time comes after those with one', async () => {
    ctl.c.days = [null, 5, 4, 3, 2];
    await renderPage(page, { state: 'held-5', path: '/billing?view=documents' });
    expect(await lines()).toEqual(['Workshop 5', 'Workshop 4', 'Workshop 3']);
  });
});

describe('a payment that went through', () => {
  const pay = async () => {
    await renderPage(page, { state: 'many', path: `/billing?view=wallet&checkout=pay&sub=${HELD}` });
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('button', { name: PAY.pay }, { timeout: 20_000 });
    await userEvent.click(within(dialog).getByRole('checkbox'));
    await userEvent.click(within(dialog).getByRole('button', { name: PAY.pay }));
    await waitFor(() => expect(charged()).toBeInTheDocument(), { timeout: 20_000 });
  };
  /** The drawer's receipt line. */
  const charged = () => within(screen.getByRole('dialog')).getByText(/^Charged \$25\.00/);
  /** The payments listed under "Receipts this visit", behind the drawer. */
  const receipts = () => document.querySelectorAll(`dl[aria-label="${strings['story.receipts']}"] dt`);

  it('the list read after it fails: the receipt stays, no "could not load", and the payment is listed once', async () => {
    await pay();
    await waitFor(() => expect(receipts()).toHaveLength(1));
    act(() => ctl.fail(true));
    expect(charged()).toBeInTheDocument();
    expect(screen.queryByText(strings['buy.loadErr'])).toBeNull();
    act(() => ctl.fail(false));
    expect(charged()).toBeInTheDocument();
    expect(receipts()).toHaveLength(1);
  }, 60_000);

  it('a kept payment sent again and found done: its "Purchase confirmed" stays when the list read after it fails', async () => {
    const GONE = 'c'.repeat(16) + 'deadbeef';
    ctl.c.kept = { key: 'kept-key-of-a-gone-server', title: 'Gone server', target: { kind: 'pay', item: null, sub: 'deadbeef', subId: GONE, days: null } };
    await renderPage(page, { path: `/billing?view=wallet&checkout=pay&sub=${GONE}` });
    await userEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: strings['co.resend'] }, { timeout: 20_000 }));
    await userEvent.click(await screen.findByRole('button', { name: strings['co.resendConfirm'] }, { timeout: 20_000 }));
    expect(await screen.findByText(strings['held.doneTitle'], undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(ctl.c.resent).toBe(1);
    act(() => ctl.fail(true));
    expect(screen.getByText(strings['held.doneTitle'])).toBeInTheDocument();
    expect(screen.queryByText(strings['buy.loadErr'])).toBeNull();
  }, 60_000);

  // The page reads the list every few seconds while a server is being set up, also while a payment is out.
  it('the list read fails while the payment is out: "Paying" stays, with no Close over a request that is out', async () => {
    await renderPage(page, { state: 'send-slow', path: `/billing?view=wallet&checkout=pay&sub=${HELD}` });
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('button', { name: PAY.pay }, { timeout: 20_000 });
    await userEvent.click(within(dialog).getByRole('checkbox'));
    await userEvent.click(within(dialog).getByRole('button', { name: PAY.pay }));
    const paying = () => within(screen.getByRole('dialog')).getByText(strings['mkt.posting']);
    await waitFor(() => expect(paying()).toBeInTheDocument(), { timeout: 20_000 });
    act(() => ctl.fail(true));
    expect(paying()).toBeInTheDocument();
    expect(screen.queryByText(strings['buy.loadErr'])).toBeNull();
    // The purchase machine was not reset: with the list back it is still the same payment that is out, not a new review.
    act(() => ctl.fail(false));
    expect(paying()).toBeInTheDocument();
  }, 60_000);

  // Opened by the band, the drawer names the kept request by its fingerprint; the answer drops that request. The fixtures
  // settle it on Check again; a live one settles on the confirmed resend. What the drawer shows then is the same code.
  it('a kept payment opened from the band whose server is listed: its answer shows the receipt, not "settled"', async () => {
    await renderPage(page, { state: 'send-unknown-resolves', path: `/billing?view=wallet&checkout=pay&sub=${HELD}` });
    const first = await screen.findByRole('dialog');
    await within(first).findByRole('button', { name: PAY.pay }, { timeout: 20_000 });
    await userEvent.click(within(first).getByRole('checkbox'));
    await userEvent.click(within(first).getByRole('button', { name: PAY.pay }));
    await within(first).findByRole('button', { name: strings['buy.checkAgain'] }, { timeout: 20_000 });
    await userEvent.click(within(within(first).getByRole('button', { name: strings['buy.checkAgain'] }).closest('footer') as HTMLElement).getByRole('button', { name: strings['action.close'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 20_000 });
    const band = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('[data-band="unknown"]');
      expect(el).not.toBeNull();
      return el!;
    });
    await userEvent.click(within(band).getByRole('button', { name: strings['buy.checkAgain'] }));
    expect(await within(await screen.findByRole('dialog', undefined, { timeout: 20_000 })).findByText(strings['buy.alreadyTitle'], undefined, { timeout: 20_000 })).toBeInTheDocument();
    // The kept request is gone from the page by now, and its receipt is still there.
    await waitFor(() => expect(document.querySelector('[data-band="unknown"]')).toBeNull());
    expect(within(screen.getByRole('dialog')).getByText(strings['buy.alreadyTitle'])).toBeInTheDocument();
    expect(screen.queryByText(strings['held.settledTitle'])).toBeNull();
  }, 90_000);

  // A plan or a machine just bought: the order window's own receipt, "Paid" with the amount.
  const paidStep = () => {
    const step = within(screen.getByRole('dialog')).getByText(order['done.paid']).closest('li')!;
    expect(step).toHaveAttribute('data-state', 'done');
    return step.textContent ?? '';
  };
  const reviewAgain = () => within(screen.getByRole('dialog')).queryByRole('checkbox');
  it.each([
    ['a plan', 'checkout=buy&plan=plan-pro-v2&exact=1', PAY.buy],
    ['a machine', 'checkout=rent&item=l02&days=30', PAY.rent],
  ])('%s just bought: "Paid" and its amount stay when the reads after it fail, come back, or come back empty', async (_, query, name) => {
    await renderPage(page, { path: `/billing?view=plans&${query}` });
    const dialog = await screen.findByRole('dialog');
    const tick = await within(dialog).findByRole('checkbox', undefined, { timeout: 20_000 });
    await userEvent.click(tick);
    await userEvent.click(within(dialog).getByRole('button', { name }));
    await waitFor(() => expect(paidStep()).toMatch(/\$\d/), { timeout: 20_000 });
    const said = paidStep();
    for (const step of [() => ctl.fail(true), () => ctl.fail(false), () => ctl.empty(true), () => ctl.fail(true)]) {
      act(step);
      expect(paidStep()).toBe(said);
      expect(reviewAgain(), 'the order to pay is not offered again').toBeNull();
      expect(screen.queryByText(strings['buy.loadErr'])).toBeNull();
    }
  }, 60_000);

  it('a server seen ready stays ready when the next read fails or no longer lists it', async () => {
    await renderPage(page, { state: 'after-ready', path: '/billing?view=plans&checkout=buy&plan=plan-pro-v2&exact=1' });
    const ready = () => within(screen.getByRole('dialog')).getByText(order['done.ready']).closest('li')!;
    await waitFor(() => expect(ready()).toHaveAttribute('data-state', 'done'), { timeout: 20_000 });
    for (const step of [() => ctl.fail(true), () => ctl.empty(true), () => ctl.fail(false)]) {
      act(step);
      expect(ready()).toHaveAttribute('data-state', 'done');
      expect(paidStep()).toMatch(/\$\d/);
    }
  }, 60_000);

  it('before anything was paid, a list that cannot be read still says so (control)', async () => {
    ctl.c.fails = true;
    await renderPage(page, { path: `/billing?view=wallet&checkout=pay&sub=${HELD}` });
    expect(await within(await screen.findByRole('dialog')).findByText(strings['buy.loadErr'], undefined, { timeout: 20_000 })).toBeInTheDocument();
  });
});
