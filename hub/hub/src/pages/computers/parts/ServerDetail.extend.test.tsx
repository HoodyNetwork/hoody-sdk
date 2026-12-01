// Extend rental in the server panel's Billing section: offered only for a whole bare-metal machine of the account's whose
// row names its own rental, active or on hold, and only to a session that may extend (useOut has.extend). Pressing it opens
// the billing page's Extend rental for that rental, closing back to this server's panel. The real core over a fake
// fetch (every request is a GET); only the places the panel links to are stubbed.
// eslint-disable-next-line no-restricted-imports -- a test harness for the panel, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@core/query';
import { boot, onFetch, settle } from '@core/test/env';
import type { Server } from '../types';
import { links } from '../links';
import { ServerDetailBody } from './ServerDetail';
import detail from './ServerDetail.strings.en.json';

const out = vi.hoisted(() => ({ billing: vi.fn(), plans: vi.fn(), extend: vi.fn(), has: { billing: true, buy: true, extend: true } }));
vi.mock('./useOut', () => ({
  useOut: () => ({ ...out, has: out.has, market: () => undefined, guide: () => undefined, sshKeys: () => undefined, logsOf: () => undefined }),
}));

const SID = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const RID = '7e0000000000000000000012';
const row = (o: Record<string, unknown> = {}, srv: Record<string, unknown> = {}) => ({
  id: RID,
  status: 'active',
  rental_end: '2026-12-01T00:00:00.000Z',
  amount: '70.00',
  remaining_days: 3,
  server_id: SID,
  is_free_tier: false,
  server: { id: SID, name: 'n12', country: 'SG', city: 'Singapore', is_vm: false, ...srv },
  ...o,
});
const server: Server = { id: SID, name: 'n12', place: 'Singapore', cc: 'SG', cpu: null, ram: null, disk: null, free: false, days: 3, status: 'active', cap: null };

const mount = async (rows: unknown[], s: Partial<Server> = {}) => {
  onFetch((c) => (c.url.includes('/runtime') ? { status: 404, body: { error: 'NOT_FOUND' } } : { status: 200, body: { data: rows } }));
  render(
    <QueryClientProvider client={queryClient}>
      <ServerDetailBody server={{ ...server, ...s }} computers={[]} subs={[]} />
    </QueryClientProvider>,
  );
  await act(async () => {
    for (let i = 0; i < 20; i++) await settle();
  });
  // The Billing section has drawn (its paid-until fact) before a missing button means anything.
  await screen.findByText(detail['sd.billing']);
};
/** The button by its own label: the label must exist, so a missing button is never a missing string. */
const extendButton = () => {
  expect(detail['sd.extend']).toBe('Extend rental');
  return screen.queryByRole('button', { name: detail['sd.extend'] });
};

beforeEach(() => {
  cleanup();
  boot();
  queryClient.clear();
  out.extend.mockReset();
  out.has.extend = true;
});

describe('Extend rental in the server panel', () => {
  it('an active bare-metal rental of the account offers it; pressing it opens that rental, closing back to this panel', async () => {
    await mount([row()]);
    const b = await screen.findByRole('button', { name: detail['sd.extend'] });
    await userEvent.click(b);
    expect(out.extend).toHaveBeenCalledWith(RID, links.server('n12'));
  });
  it('a rental on hold offers it too', async () => {
    await mount([row({ status: 'hold', rental_end: '2026-11-20T00:00:00.000Z', remaining_days: 0 })], { status: 'hold' });
    expect(await screen.findByRole('button', { name: detail['sd.extend'] })).toBeInTheDocument();
  });
  for (const [why, r, s] of [
    ['an expired rental', row({ status: 'expired' }), { status: 'expired' }],
    ['a released rental', row({ status: 'terminated' }), { status: 'terminated' }],
    ['a free server', row({ is_free_tier: true }), { free: true }],
    ['a slice of a shared host', row({}, { is_vm: true }), {}],
    ['a row that does not say what the server is', row({}, { is_vm: undefined }), {}],
    ['a row with no rental of its own', row({ id: undefined }), {}],
  ] as const) {
    it(`${why}: no Extend rental`, async () => {
      await mount([r], s as Partial<Server>);
      expect(extendButton()).toBeNull();
    });
  }
  it('a server not in the account\'s own rentals (someone else\'s): no Extend rental', async () => {
    await mount([row({ id: '7e00000000000000000000ff', server_id: 'cccccccccccccccccccccccc', server: { id: 'cccccccccccccccccccccccc', name: 'other', is_vm: false } })]);
    expect(extendButton()).toBeNull();
  });
  it('a session that may not extend (or billing not served here): no Extend rental', async () => {
    out.has.extend = false;
    await mount([row()]);
    expect(extendButton()).toBeNull();
  });
});
