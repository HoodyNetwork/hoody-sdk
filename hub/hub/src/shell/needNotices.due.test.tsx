// What Billing answers reaches the shell in three states: something is due, nothing is due, not known. While it reads, nothing is said.
import { render, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const money = vi.hoisted(() => ({ now: {} as Record<string, unknown> }));
vi.mock('../pages/billing/bar', () => ({ useBarMoney: () => money.now }));
import { Money } from './bar/money';
import { NeedReaders, type DueRead } from './needNotices';

const due = { text: 'Low', href: '/billing', about: 'payment' as const };
const onNotices = () => undefined;
const read = (onDue: (r: DueRead) => void) => <>
  <NeedReaders notices={false} onNotices={onNotices} onDue={onDue} />
  <Money>{(m) => <output>{JSON.stringify(m)}</output>}</Money>
</>;
const arrived = (view: ReturnType<typeof render>) => waitFor(() => expect(view.container.textContent).toBe(JSON.stringify(money.now)));

beforeEach(() => { money.now = {}; });

it.each([
  ['something is due', { reading: false, known: true, due }, { due, known: true }],
  ['nothing is due', { reading: false, known: true }, { due: null, known: true }],
  ['a read failed: not known, never "nothing due"', { reading: false, known: false }, { due: null, known: false }],
  ['a refresh failed: what was due stays', { reading: false, known: false, due }, { due, known: false }],
])('%s', async (_, says, want) => {
  money.now = says;
  const onDue = vi.fn();
  await arrived(render(read(onDue)));
  await waitFor(() => expect(onDue).toHaveBeenLastCalledWith(want));
});

it('says nothing while it reads, and answers once it has', async () => {
  money.now = { reading: true, known: false };
  const onDue = vi.fn();
  const view = render(read(onDue));
  await arrived(view);
  expect(onDue).not.toHaveBeenCalled();
  money.now = { reading: false, known: true };
  view.rerender(read(onDue));
  await waitFor(() => expect(onDue).toHaveBeenCalledWith({ due: null, known: true }));
});
