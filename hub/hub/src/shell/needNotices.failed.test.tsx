// The unread notices whose list could not be read are told as not known (null), never as none.
import { render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const list = vi.hoisted(() => ({ now: {} as Record<string, unknown> }));
vi.mock('../pages/billing/bar', () => ({ useBarMoney: () => ({ reading: true, known: false }) }));
vi.mock('../pages/notifications/data', async (load) => ({ ...(await load<object>()), useNotices: () => list.now }));
import { NeedReaders } from './needNotices';

const told = (now: Record<string, unknown>) => {
  list.now = now;
  const on = vi.fn();
  render(<NeedReaders notices onNotices={on} onDue={() => undefined} />);
  return on;
};

it('a list that failed is not known', async () => {
  const on = told({ isPending: false, isError: true, data: undefined });
  await waitFor(() => expect(on).toHaveBeenCalledWith(null), { timeout: 10_000 });
});

it('a list without one that needs the person is an empty one', async () => {
  const on = told({ isPending: false, isError: false, data: { rows: [] } });
  await waitFor(() => expect(on).toHaveBeenCalledWith([]), { timeout: 10_000 });
});
