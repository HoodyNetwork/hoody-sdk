// Vitest: the range an out-of-range refusal states (logic.ts refusedRange), how it narrows the range read with the
// method list (narrowedRange), and that a live refusal carries it to the form: the API answers
// PAYMENT_AMOUNT_OUT_OF_RANGE with the range it accepts in `data.min_usd` and `data.max_usd`, and the form quotes that
// range, never the one it read earlier.
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { queryClient } from '@core/query';
import { boot, calls, onFetch, settle } from '@core/test/env';
import { useTopUpLive } from './data';
import { narrowedRange, refusedRange } from './logic';

/** The API's refusal as core hands it on: the status, the code, and the answer body under `data`. */
const api400 = (data?: unknown) => ({
  status: 400,
  code: 'PAYMENT_AMOUNT_OUT_OF_RANGE',
  data: { statusCode: 400, error: 'PAYMENT_AMOUNT_OUT_OF_RANGE', message: 'Payment amount must be between $25 and $500.', ...(data === undefined ? {} : { data }) },
});

describe('refusedRange', () => {
  it("the API's refusal: the range in its answer data", () => {
    expect(refusedRange(api400({ field: 'amount', min_usd: 25, max_usd: 500 }))).toEqual({ min: 25, max: 500 });
    expect(refusedRange(api400({ min_usd: 0.5, max_usd: 0.5 }))).toEqual({ min: 0.5, max: 0.5 });
  });

  it("core's own refusal before sending: the bounds it checked", () => {
    expect(refusedRange({ code: 'OUT_OF_RANGE', kind: 'not_sent', notSent: true, min: 5, max: 10000 })).toEqual({ min: 5, max: 10000 });
    // Each refusal is read in its own shape only.
    expect(refusedRange({ code: 'OUT_OF_RANGE', data: { data: { min_usd: 25, max_usd: 500 } } })).toBeNull();
    expect(refusedRange({ ...api400(), min: 5, max: 10000 })).toBeNull();
  });

  it('any other refusal states no range, whatever its data holds', () => {
    expect(refusedRange({ status: 400, code: 'PAYMENT_VELOCITY_LIMIT_EXCEEDED', data: { data: { min_usd: 25, max_usd: 500 } } })).toBeNull();
    expect(refusedRange({ status: 400, data: { data: { min_usd: 25, max_usd: 500 } } })).toBeNull();
    expect(refusedRange(null)).toBeNull();
    expect(refusedRange('PAYMENT_AMOUNT_OUT_OF_RANGE')).toBeNull();
  });

  it.each([
    ['no data', undefined],
    ['an empty answer', {}],
    ['one end missing', { min_usd: 25 }],
    ['text in place of numbers', { min_usd: '25', max_usd: '500' }],
    ['not finite', { min_usd: 25, max_usd: Infinity }],
    ['not a number', { min_usd: NaN, max_usd: 500 }],
    ['zero or less', { min_usd: 0, max_usd: 500 }],
    ['the ends crossed', { min_usd: 500, max_usd: 25 }],
    ['no whole cent between the ends', { min_usd: 5.001, max_usd: 5.004 }],
  ])('a range that does not read as one (%s) is none', (_n, data) => {
    expect(refusedRange(api400(data))).toBeNull();
  });
});

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};

describe('narrowedRange', () => {
  const listed = { min: 5, max: 2000 };
  it('with no stated range, the method list is the range', () => {
    expect(narrowedRange(listed, undefined)).toEqual({ min: 5, max: 2000 });
    expect(narrowedRange(listed, null)).toEqual({ min: 5, max: 2000 });
  });

  it('a stated range narrows the list and never widens it: the higher minimum, the lower maximum', () => {
    // One payment may be up to $10,000, and the list allows $2,000 (a daily limit): $2,000 stands.
    expect(narrowedRange(listed, { min: 25, max: 10_000 })).toEqual({ min: 25, max: 2000 });
    expect(narrowedRange(listed, { min: 25, max: 500 })).toEqual({ min: 25, max: 500 });
    expect(narrowedRange(listed, { min: 1, max: 500 })).toEqual({ min: 5, max: 500 });
    expect(narrowedRange(listed, { min: 1, max: 10_000 })).toEqual({ min: 5, max: 2000 });
  });

  it('with no amount in common the list is the one out of date: the stated range stands', () => {
    expect(narrowedRange({ min: 5, max: 20 }, { min: 25, max: 500 })).toEqual({ min: 25, max: 500 });
    expect(narrowedRange({ min: 600, max: 900 }, { min: 25, max: 500 })).toEqual({ min: 25, max: 500 });
  });
});

describe('a live out-of-range refusal', () => {
  it('carries the range the API states, beside its words; nothing is held', async () => {
    boot();
    queryClient.clear();
    onFetch((c) =>
      c.method === 'GET'
        ? { status: 200, body: { data: { card: { enabled: true, min_usd: 5, max_usd: 10000 }, crypto: { enabled: false } } } }
        : { status: 400, body: { statusCode: 400, error: 'PAYMENT_AMOUNT_OUT_OF_RANGE', message: 'Payment amount must be between $25 and $500.', data: { field: 'amount', min_usd: 25, max_usd: 500 } } },
    );
    let api!: ReturnType<typeof useTopUpLive>;
    function Probe() {
      api = useTopUpLive();
      return null;
    }
    render(<Probe />, { wrapper: wrap });
    await act(flush);
    expect(api.avail.methods).toEqual([{ key: 'card', min: 5, max: 10000 }]);
    let r!: Awaited<ReturnType<typeof api.submit>>;
    await act(async () => {
      r = await api.submit('card', '20');
      await flush();
    });
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    expect(r).toMatchObject({ ok: false, word: { k: 'top.range' }, unknown: false, range: { min: 25, max: 500 } });
    expect(api.pending).toBeNull();
  });
});
