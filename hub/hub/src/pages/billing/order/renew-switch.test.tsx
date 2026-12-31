// Vitest: the auto-renew switch in the window that pays for a server on hold. One press is one change of that server's
// setting: it stays on once saved, goes back to off when refused, and is locked behind Check again while its answer is lost.
// None of the three starts the payment or takes it away.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import page from '../page';
import { PAY, lineOf } from './order.testing';
import strings from '../strings.en.json';
import order from './strings.en.json';

const SUB = 'a1b2c3d4e5f60718293a4b02';
const fake = vi.hoisted(() => ({
  answer: 'done' as 'done' | 'failed' | 'pending',
  /** What the subscriptions list says, once a change arrived. */
  on: false,
  held: false,
  /** What Check again finds: the change is proven, or still open. */
  proven: false,
  sent: [] as unknown[],
  reads: 0,
  paid: 0,
  hear: new Set<() => void>(),
  bump() { for (const f of [...this.hear]) f(); },
}));

vi.mock('../data', async (original) => {
  const real = await original<typeof import('../data')>();
  const { useEffect, useReducer } = await import('react');
  const useTick = () => {
    const [, tick] = useReducer((n: number) => n + 1, 0);
    useEffect(() => { fake.hear.add(tick); return () => { fake.hear.delete(tick); }; }, []);
  };
  return {
    ...real,
    useSubs: () => {
      useTick();
      const q = real.useSubs();
      return { ...q, data: q.data && { ...q.data, subs: q.data.subs.map((x) => (x.id === SUB ? { ...x, auto_renew: fake.on } : x)) } };
    },
    useAutoRenew: () => {
      useTick();
      return {
        ...real.useAutoRenew(),
        running: false,
        rowHeld: (id: string) => id === SUB && fake.held,
        run: async (vars: { auto_renew: boolean }) => {
          fake.sent.push(vars);
          if (fake.answer === 'done') fake.on = vars.auto_renew;
          if (fake.answer === 'pending') fake.held = true;
          fake.bump();
          return { outcome: fake.answer };
        },
        readBackRow: async () => {
          fake.reads += 1;
          if (fake.proven) { fake.held = false; fake.on = true; }
          fake.bump();
          return fake.proven;
        },
      };
    },
    useCheckout: (...a: Parameters<typeof real.useCheckout>) => {
      const c = real.useCheckout(...a) as unknown as Record<string, unknown>;
      return typeof c.confirm === 'function' ? { ...c, confirm: (...x: unknown[]) => { fake.paid += 1; return (c.confirm as (...y: unknown[]) => unknown)(...x); } } : c;
    },
  } as never;
});

beforeEach(() => { Object.assign(fake, { answer: 'done', on: false, held: false, proven: false, sent: [], reads: 0, paid: 0 }); });
afterEach(cleanup);

const WAIT = { timeout: 20_000 };
async function open() {
  await renderPage(page, { state: 'many', path: `/billing?view=wallet&checkout=pay&sub=${SUB}` });
  const dialog = await screen.findByRole('dialog', undefined, WAIT);
  await within(dialog).findByRole('checkbox', undefined, WAIT);
  const line = () => lineOf(dialog, strings['subs.autoRenew'])!;
  return { dialog, line };
}
/** The payment can still be made, and was not. */
const payable = (dialog: HTMLElement) => {
  expect(within(dialog).getByRole('button', { name: PAY.pay })).toBeInTheDocument();
  expect(fake.paid).toBe(0);
};

describe('the auto-renew switch while paying', () => {
  it('turned on: one change of this server, and the line says that it renews', async () => {
    const { dialog, line } = await open();
    await userEvent.click(within(line()).getByRole('switch'));
    await waitFor(() => expect(line()).toHaveTextContent(order['renew.on']));
    expect(within(line()).getByRole('switch')).toBeChecked();
    expect(fake.sent).toEqual([{ id: SUB, auto_renew: true }]);
    payable(dialog);
  }, 60_000);

  it('refused: the switch goes back to off, says so, and can be pressed again', async () => {
    fake.answer = 'failed';
    const { dialog, line } = await open();
    await userEvent.click(within(line()).getByRole('switch'));
    await waitFor(() => expect(line()).toHaveTextContent(order['renew.failed']));
    expect(within(line()).getByRole('switch')).not.toBeChecked();
    fake.answer = 'done';
    await userEvent.click(within(line()).getByRole('switch'));
    await waitFor(() => expect(within(line()).getByRole('switch')).toBeChecked());
    expect(line()).not.toHaveTextContent(order['renew.failed']);
    payable(dialog);
  }, 60_000);

  it('answer lost: no switch until Check again proves it, and Check again sends nothing', async () => {
    fake.answer = 'pending';
    const { dialog, line } = await open();
    await userEvent.click(within(line()).getByRole('switch'));
    await waitFor(() => expect(line()).toHaveTextContent(strings.renewUnknown));
    expect(within(line()).queryByRole('switch')).toBeNull();
    // Nothing found yet: it stays unknown.
    await userEvent.click(within(line()).getByRole('button', { name: strings['buy.checkAgain'] }));
    await waitFor(() => expect(fake.reads).toBe(1));
    expect(line()).toHaveTextContent(strings.renewUnknown);
    fake.proven = true;
    await waitFor(() => expect(within(line()).getByRole('button', { name: strings['buy.checkAgain'] })).toBeEnabled());
    await userEvent.click(within(line()).getByRole('button', { name: strings['buy.checkAgain'] }));
    await waitFor(() => expect(within(line()).getByRole('switch')).toBeChecked());
    expect(line()).toHaveTextContent(order['renew.on']);
    expect(fake.sent).toHaveLength(1);
    payable(dialog);
  }, 60_000);
});
