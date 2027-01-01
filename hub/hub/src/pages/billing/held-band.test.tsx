// A server on hold: every Billing view says so above its tabs' content, names the server, and goes to its own pay checkout.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { heldRows, subByWholeId, subHandleShared } from './logic';
import { PAY, findPriced } from './order/order.testing';
import page from './page';
import strings from './strings.en.json';
import type { RawSub } from './types';

const band = async () => {
  await waitFor(() => expect(document.querySelector('[data-band="held-server"]')).not.toBeNull(), { timeout: 10_000 });
  return document.querySelector('[data-band="held-server"]') as HTMLElement;
};
const payNow = strings['subs.payNow'];

describe('the held band', () => {
  // Wallet & usage says it in its sheet, and the server has its own button (below); Plans and Servers may say it in the
  // server's row.
  for (const path of ['/billing?view=documents']) {
    it(`on ${path}: names the server, says it is on hold and when it is deleted, and offers Pay now`, async () => {
      await renderPage(page, { state: 'many', path });
      const b = await band();
      expect(b).toHaveTextContent(/^Bright Lynx is on hold\. Deleted after \w+ \d+, \d{4} if not paid\./);
      expect(within(b).getByRole('button', { name: /^Pay now/ })).toHaveTextContent(new RegExp(`^${payNow}`));
      expect(document.querySelectorAll('[data-band="held-server"]')).toHaveLength(1);
    });
  }

  it('Pay now opens that server\'s pay checkout over Wallet & usage', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/billing?view=documents' });
    await userEvent.click(within(await band()).getByRole('button', { name: /^Pay now/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay', sub: 'a1b2c3d4e5f60718293a4b02', view: 'wallet' }));
  });

  it('on Wallet & usage the sheet says it with its deadline and pays it, with no band', async () => {
    const { router } = await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    expect(await screen.findByText(/^Deleted after \w+ \d+(, \d{4})? if not paid$/, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(document.querySelector('[data-band="held-server"]')).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: /^Pay now · .*Bright Lynx/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay', sub: 'a1b2c3d4e5f60718293a4b02', view: 'wallet' }));
  });

  it('a held server that can be started again offers Start it again, with the words of its row', async () => {
    await renderPage(page, { state: 'retry', path: '/billing?view=documents' });
    const b = await band();
    expect(b).toHaveTextContent(`Bright Lynx: ${strings['subs.stResumeFailed']}`);
    expect(within(b).getByRole('button', { name: new RegExp(`^${strings['subs.resumeRetry']}`) })).toHaveTextContent(strings['subs.resumeRetry']);
  });

  it('a banned account sees the suspended band alone, with no duplicate held band or disabled Pay now', async () => {
    await renderPage(page, { state: 'banned', path: '/billing' });
    expect(await screen.findByText(strings['band.suspendedTitle'])).toBeInTheDocument();
    expect(document.querySelector('[data-band="held-server"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Pay now/ })).toBeNull();
  });

  const bands = () => document.querySelectorAll('[data-band="held-server"]');
  const more = () => document.querySelector('[data-band="held-more"]');

  it('multiple held servers collapse into one band naming the count and earliest deletion, with one Review servers action', async () => {
    const { router } = await renderPage(page, { state: 'held-5', path: '/billing?view=documents' });
    const b = await band();
    expect(bands()).toHaveLength(1);
    expect(more()).toBeNull();
    expect(b).toHaveTextContent(/5 servers are on hold/);
    await userEvent.click(within(b).getByRole('button', { name: strings['subs.reviewHeld'] }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'wallet' }));
  });

  it('the collapsed band keeps each held server\'s own line and deletion date: three named, the rest counted', async () => {
    await renderPage(page, { state: 'held-5', path: '/billing?view=documents' });
    const b = await band();
    const lines = [...b.querySelectorAll('[data-held-line]')].map((el) => el.textContent ?? '');
    expect(lines).toHaveLength(3);
    lines.forEach((line, i) => expect(line).toMatch(new RegExp(`^Workshop ${i + 1}: deleted after `)));
    expect(b).toHaveTextContent('2 more servers are held');
  });

  it('on Wallet & usage no band repeats the held servers: the sheet has the first deadline, each server its Pay now', async () => {
    await renderPage(page, { state: 'held-3', path: '/billing?view=wallet' });
    expect(await screen.findByText(/^The first is deleted after /, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(bands()).toHaveLength(0);
    expect(await screen.findAllByRole('button', { name: /^Pay now for Workshop/ }, { timeout: 10_000 })).toHaveLength(3);
  });

  // Two servers share the last 8 characters: pressing Pay now on the Wallet row opens that server's own payment.
  it('two servers sharing the last 8 characters: Pay now on the Wallet row opens that server\'s own payment', async () => {
    const { router } = await renderPage(page, { state: 'held-clash', path: '/billing?view=wallet' });
    const btn = await screen.findByRole('button', { name: /^Pay now.*Build 2/ }, { timeout: 10_000 });
    expect(Boolean(btn.closest('[data-band="held-server"]'))).toBe(false);
    await userEvent.click(btn);
    // The link carries the whole id: the shared ending would name neither.
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay', sub: `${'b'.repeat(16)}deadbeef` }));
    const d = await screen.findByRole('dialog', undefined, { timeout: 10_000 });
    expect(await findPriced(d, PAY.pay)).toBeInTheDocument();
    expect(within(d).queryByText(strings.payAmbiguous)).toBeNull();
    expect(within(d).getAllByText(/Build 2/).length).toBeGreaterThan(0);
    expect(within(d).queryByText(/Build 1/)).toBeNull();
  });

  it("a verified credit's Continue for a payment of clash-2 opens clash-2's own payment, not a refusal", async () => {
    const { router } = await renderPage(page, { state: 'return-received-clash', path: '/billing?view=wallet' });
    await userEvent.click(await screen.findByRole('button', { name: strings['subs.continuePay'] }, { timeout: 10_000 }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay', sub: `${'b'.repeat(16)}deadbeef` }));
    const d = await screen.findByRole('dialog', undefined, { timeout: 10_000 });
    expect(await findPriced(d, PAY.pay)).toBeInTheDocument();
  });

  it("the AI usage row's Upgrade for twin-2 opens twin-2's own upgrade by its whole id", async () => {
    const { router } = await renderPage(page, { state: 'usage-twins', path: '/billing?view=wallet&show=usage' });
    // The page may name the server above the list too: this is the row's own button.
    const list = await screen.findByRole('table', { name: strings['aiu.title'] }, { timeout: 10_000 });
    await userEvent.click(await within(list).findByRole('button', { name: /^Upgrade Development 2/ }, { timeout: 10_000 }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'upgrade', sub: `${'d'.repeat(16)}0a0b0c0d` }));
  });

  it("Continue for an unlisted server whose every shorter ending another listed one shares carries the whole id: never the other's payment", async () => {
    const { router } = await renderPage(page, { state: 'return-received-orphan', path: '/billing?view=wallet' });
    await userEvent.click(await screen.findByRole('button', { name: strings['subs.continuePay'] }, { timeout: 10_000 }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay', sub: `${'a'.repeat(16)}deadbeef` }));
    const d = await screen.findByRole('dialog', undefined, { timeout: 10_000 });
    expect(await within(d).findByText(strings.payMissing, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(within(d).queryByText(/other-1/)).toBeNull();
    expect(within(d).queryByRole('button', { name: PAY.pay })).toBeNull();
  });

  it("Continue for an unlisted server whose whole id another listed id ends with: the whole id names only itself", async () => {
    const { router } = await renderPage(page, { state: 'return-received-orphan-long', path: '/billing?view=wallet' });
    await userEvent.click(await screen.findByRole('button', { name: strings['subs.continuePay'] }, { timeout: 10_000 }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'pay', sub: `${'a'.repeat(16)}deadbeef` }));
    const d = await screen.findByRole('dialog', undefined, { timeout: 10_000 });
    expect(await within(d).findByText(strings.payMissing, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(within(d).queryByText(/other-1/)).toBeNull();
    expect(within(d).queryByRole('button', { name: PAY.pay })).toBeNull();
  });

  it('a link whose handle two servers share still refuses in plain words and offers no Confirm', async () => {
    await renderPage(page, { state: 'held-clash', path: '/billing?view=wallet&checkout=pay&sub=deadbeef' });
    const d = await screen.findByRole('dialog', undefined, { timeout: 10_000 });
    expect(await within(d).findByText(strings.payAmbiguous, {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(within(d).queryByText(strings.payMissing)).toBeNull();
    expect(within(d).queryByRole('button', { name: PAY.pay })).toBeNull();
    expect(within(d).getByRole('link', { name: strings['subs.heading'] })).toBeInTheDocument();
  });

  it('Upgrade in a twin server\'s own details opens that server\'s own upgrade, not a refusal', async () => {
    const { router } = await renderPage(page, { state: 'plans-sub-twins', path: '/billing?view=wallet' });
    const machine = await screen.findByRole('button', { name: /^Development 2/ }, { timeout: 10_000 });
    if (machine.getAttribute('aria-expanded') !== 'true') await userEvent.click(machine);
    await userEvent.click(await screen.findByRole('button', { name: /^Upgrade Development 2\b/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'upgrade', sub: `${'d'.repeat(16)}0a0b0c0d` }));
    const d = await screen.findByRole('dialog', undefined, { timeout: 10_000 });
    await waitFor(() => expect(within(d).queryByText(strings.payAmbiguous)).toBeNull());
    expect(await within(d).findAllByText(/Development 2/, {}, { timeout: 10_000 })).not.toHaveLength(0);
  });

  it('no held server, no band', async () => {
    await renderPage(page, { state: 'empty', path: '/billing?view=documents' });
    await screen.findByRole('table', { name: strings['doc.list.title'] }, { timeout: 10_000 });
    expect(document.querySelector('[data-band="held-server"]')).toBeNull();
    expect(document.querySelector('[data-band="held-more"]')).toBeNull();
  });
});

describe('heldRows', () => {
  const sub = (o: Partial<RawSub>) => ({ id: 'a1b2c3d4e5f60718293a4b02', state: 'held', server_name: 'x', auto_renew: true, active_operation_id: null, delete_at: '2030-01-01T00:00:00Z', paid_through: '2029-01-01T00:00:00Z', ...o }) as RawSub;
  it('only held: an unpaid server has a Pay now in its row, and no band', () => {
    expect(heldRows([sub({ state: 'past_due' }), sub({ state: 'active' })], null)).toEqual([]);
    expect(heldRows([sub({})], null).map((r) => r.pay)).toEqual(['pay']);
  });
  it('a held server already starting again has nothing to press', () => {
    expect(heldRows([sub({ delete_at: null, active_operation_id: 'op' })], null)).toEqual([]);
    expect(heldRows([sub({ delete_at: null })], null).map((r) => r.pay)).toEqual(['retry']);
  });

  // No lookup by ending is left (no findSub): a link names a subscription only by
  // its whole id (subByWholeId), and an ending two share is still told apart for the "can't tell" line (subHandleShared).
  describe('subHandleShared: an ending two subscriptions share', () => {
    const subs = [{ id: 'aaaa0000deadbeef' }, { id: 'bbbb0000deadbeef' }, { id: 'cccc000012345678' }] as RawSub[];
    it('true only for an ending more than one has', () => {
      expect(subHandleShared(subs, 'deadbeef')).toBe(true);
      expect(subHandleShared(subs, '12345678')).toBe(false);
      expect(subHandleShared(subs, 'bbbb0000deadbeef')).toBe(false);
    });
  });

  describe('a whole id names only itself', () => {
    it('a handle of 24 or more characters names only the subscription whose whole id it is, never one it ends', () => {
      const id = `${'a'.repeat(16)}12345678`;
      const longer = [{ id: `b${id}` }] as RawSub[];
      expect(subByWholeId(longer, id)).toBeNull();
      expect(subHandleShared(longer, id)).toBe(false);
      expect(subByWholeId([...longer, { id }] as RawSub[], id)?.id).toBe(id);
      // A shorter ending names none: no lookup by ending is left.
      expect(subByWholeId(longer, id.slice(-23))).toBeNull();
    });
  });
});
