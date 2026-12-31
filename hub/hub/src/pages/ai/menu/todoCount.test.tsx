// The number on "To-dos" in the menu: exactly what the page has under "Needs you", nothing while it is not known, and no request
// where the page has no one realm to read.
// eslint-disable-next-line no-restricted-imports -- a test harness, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { queryClient } from '@core';
import { boot, calls, onFetch, settle } from '@core/test/env';
import { afterEach, beforeEach, expect, it } from 'vitest';
import useTodoCount from './todoCount';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const todo = (o: Record<string, unknown>) => ({ num: 1, title: 'A job', state: 'ready', priority: 2, rank: 1, cwd: '/w', source: { kind: 'manual' }, created_at: '2026-10-27T08:00:00Z', updated_at: '2026-10-27T09:00:00Z', realm: R1, revision: 1, ...o });
// Under All realms the Hub also asks its own address, without a host.
const pathOf = (url: string) => new URL(url, 'https://hub.test').pathname;
const todoCalls = () => calls.filter((c) => pathOf(c.url).includes('/agent/todos'));

function Count() {
  const count = useTodoCount();
  return <output>{count === null ? 'not known' : count.total}</output>;
}
async function show() {
  render(<QueryClientProvider client={queryClient}><Count /></QueryClientProvider>);
  for (let i = 0; i < 20; i++) await act(async () => { await settle(); });
}
let reply: { status: number; body: unknown };
const start = (realm: string) => {
  boot({ realm });
  queryClient.clear();
  onFetch((c) => (pathOf(c.url).endsWith('/agent/todos') ? reply : { status: 404, body: {} }));
};
beforeEach(() => {
  reply = { status: 200, body: { revision: 3, items: [
    todo({ id: 'todo_a' }),
    todo({ id: 'todo_b', num: 2, needs_human: true, question_for_human: 'Singapore or Frankfurt?' }),
    todo({ id: 'todo_c', num: 3, pending_proposals: 1 }),
  ] } };
});
afterEach(cleanup);

it('counts what waits for a yes or an answer, not what is only open', async () => {
  start(R1);
  await show();
  expect(screen.getByRole('status')).toHaveTextContent(/^2$/);
});

it('a list that cannot be read gives no number', async () => {
  start(R1);
  reply = { status: 500, body: { error: 'down' } };
  await show();
  expect(todoCalls().length).toBeGreaterThan(0);
  expect(screen.getByRole('status')).toHaveTextContent('not known');
});

it('under All realms, while the computer\'s own realm cannot be told, nothing is asked', async () => {
  start('all');
  await show();
  expect(todoCalls()).toEqual([]);
  expect(screen.getByRole('status')).toHaveTextContent('not known');
});
