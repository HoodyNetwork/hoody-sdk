// Vitest: the balance the payment-received band ends with, through the real page. The band names the wallet only from
// a read that started after the credit was learned: a first balance read that was still out at that moment (answered
// before the credit) is waited out and never shown, a second read is sent, and its answer is the figure. A read that
// fails leaves the band without a figure.
import { useEffect, useState } from 'react';
// eslint-disable-next-line no-restricted-imports -- a test harness for the balance read, not page code
import { useQuery } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, waitFor } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({
  /** Balance reads sent so far. */
  calls: 0,
  /** Each read's own answer, in the order the reads were sent. */
  answers: [] as Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void }>,
  /** Sets the payment return's state. */
  setReturn: null as null | ((v: unknown) => void),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('./data', async (orig) => {
  const real: Record<string, any> = await orig();
  // The page's one balance read, with every answer held by the test.
  const useBalance = () =>
    useQuery({
      queryKey: ['return-balance-test'],
      queryFn: () => {
        fx.calls += 1;
        return new Promise((resolve, reject) => fx.answers.push({ resolve, reject }));
      },
      staleTime: Infinity,
      retry: false,
    });
  // The payment return, set by the test.
  const usePaymentReturn = () => {
    const [data, setData] = useState<unknown>(undefined);
    useEffect(() => {
      fx.setReturn = setData;
    }, []);
    return { data, isPending: data === undefined, isError: false, refetch: () => undefined };
  };
  return { ...real, useBalance, usePaymentReturn };
});
/* eslint-enable @typescript-eslint/no-explicit-any */

const wallet = (general: string) => ({ general, referral: '0.00', owed: '0.00' });
const band = () => document.querySelector<HTMLElement>('[data-band="return-received"]');
const figure = (amount: string): string => strings['ret.receivedBalance'].replace('{{balance}}', amount);
/** Any balance in the band's sentence. The button beside it may name a price of its own ("Get Plus for $10.00"). */
const FIGURE = new RegExp(figure('\0').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\0', '\\$\\d[\\d.,]*'));
const tick = () => act(async () => void (await new Promise((r) => setTimeout(r, 25))));

/** Everything the received band said, from now on: each text it showed, in order. */
function watch(): { said: string[]; stop: () => void } {
  const said: string[] = [];
  const read = () => {
    const text = band()?.textContent;
    if (text !== undefined && text !== null && said.at(-1) !== text) said.push(text);
  };
  const o = new MutationObserver(read);
  o.observe(document.body, { childList: true, subtree: true, characterData: true });
  read();
  return { said, stop: () => o.disconnect() };
}

async function creditWhileFirstReadIsOut() {
  await renderPage(page, { path: '/billing' });
  await waitFor(() => expect(fx.setReturn).not.toBeNull());
  await waitFor(() => expect(fx.answers).toHaveLength(1));
  const seen = watch();
  // The credit is verified while the first balance read, sent before it, is still out.
  act(() => fx.setReturn!({ state: 'received' }));
  await waitFor(() => expect(band()).not.toBeNull());
  await tick();
  return seen;
}

beforeEach(() => {
  resetUnknownCheckouts();
  fx.calls = 0;
  fx.answers = [];
  fx.setReturn = null;
});

describe('the payment-received band: the balance it ends with', () => {
  it('never shows the answer of a read that was out when the credit was learned: it sends its own read and shows that one', async () => {
    const seen = await creditWhileFirstReadIsOut();
    // The first read answers with the wallet from before the credit.
    await act(async () => fx.answers[0]!.resolve(wallet('42.50')));
    await tick();
    // A read of its own went out after the credit, and until it answers the band names no balance.
    expect(fx.calls).toBe(2);
    expect(band()!.textContent).toContain(strings['ret.received']);
    expect(band()!.textContent).not.toMatch(FIGURE);
    await act(async () => fx.answers[1]!.resolve(wallet('62.50')));
    await waitFor(() => expect(band()!.textContent).toContain(figure('$62.50')));
    seen.stop();
    // At no moment did the band show the amount from before the payment.
    expect(seen.said.filter((text) => text.includes('$42.50'))).toEqual([]);
    expect(seen.said.at(-1)).toContain(figure('$62.50'));
  });

  it('its own read failing leaves the band without a figure, never the earlier one', async () => {
    const seen = await creditWhileFirstReadIsOut();
    await act(async () => fx.answers[0]!.resolve(wallet('42.50')));
    await tick();
    expect(fx.calls).toBe(2);
    await act(async () => fx.answers[1]!.reject(new Error('read failed')));
    await tick();
    seen.stop();
    expect(band()!.textContent).toContain(strings['ret.received']);
    expect(seen.said.filter((text) => FIGURE.test(text))).toEqual([]);
  });

  it('a wallet already read when the credit is learned is read again, and only the new answer is shown', async () => {
    await renderPage(page, { path: '/billing' });
    await waitFor(() => expect(fx.setReturn).not.toBeNull());
    await waitFor(() => expect(fx.answers).toHaveLength(1));
    await act(async () => fx.answers[0]!.resolve(wallet('42.50')));
    await tick();
    const seen = watch();
    act(() => fx.setReturn!({ state: 'received' }));
    await waitFor(() => expect(band()).not.toBeNull());
    await waitFor(() => expect(fx.calls).toBe(2));
    await tick();
    expect(band()!.textContent).not.toMatch(FIGURE);
    await act(async () => fx.answers[1]!.resolve(wallet('62.50')));
    await waitFor(() => expect(band()!.textContent).toContain(figure('$62.50')));
    seen.stop();
    expect(seen.said.filter((text) => text.includes('$42.50'))).toEqual([]);
  });
});
