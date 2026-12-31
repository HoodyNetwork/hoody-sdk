// After the payment: how long a machine from stock usually takes, and what the window says once it takes longer than that.
import { act, render, screen } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CheckoutResult } from '../checkout-logic';
import type { T } from '../parts/Bits';
import { OrderDone, type OrderDoneProps } from './Order';
import words from './strings.en.json';

const t = ((key: string) => key) as unknown as T;
const result: CheckoutResult = { chargedCents: 6900, at: null, replayed: false, setupFailed: false, until: null, readyBy: null, ref: null, serverId: '6612aa0b0c0d0e0f20110001' };
const Done = (p: Partial<OrderDoneProps>) => <OrderDone t={t} kind="rent" name="Ryzen 9 5950X" result={result} already={false} setup="setup" was={null} charged="" {...p} />;
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('after buying', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a machine from stock: seconds, and after a minute that it takes longer than usual', () => {
    render(<Done />);
    expect(screen.getByText(words['done.setup.instant'])).toBeInTheDocument();
    pass(59_000);
    expect(screen.queryByText(words['done.setup.long'])).toBeNull();
    pass(2_000);
    expect(screen.getByText(words['done.setup.long'])).toBeInTheDocument();
    expect(screen.queryByText(words['done.setup.instant'])).toBeNull();
  });

  it('once it runs nothing of the wait is left', () => {
    const { rerender } = render(<Done />);
    pass(61_000);
    rerender(<Done setup="ready" />);
    expect(screen.getByText(words['done.setup.ok'])).toBeInTheDocument();
    expect(screen.queryByText(words['done.setup.long'])).toBeNull();
  });

  it('promises no seconds for a plan, for a pre-order, or for a purchase made before', () => {
    const { rerender } = render(<Done kind="buy" />);
    expect(screen.getByText(words['done.setup.time'])).toBeInTheDocument();
    rerender(<Done kind="reserve" />);
    expect(screen.queryByText(words['done.setup.instant'])).toBeNull();
    rerender(<Done already />);
    expect(screen.getByText(words['done.setup.before'])).toBeInTheDocument();
    expect(screen.queryByText(words['done.setup.instant'])).toBeNull();
  });
});
