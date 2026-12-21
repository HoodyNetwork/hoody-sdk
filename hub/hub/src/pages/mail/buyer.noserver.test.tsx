// Email for an account that can't get a free server (the owner read offers no Free plan) and holds no server. On the
// receiving plan its one mailbox stays offered (it receives mail like any account's), and the band says receive only
// with the paid choices, never the free server. With a mailbox ceiling of zero, Create mailbox is off with its reason and
// the same band leads to the paid choices.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { buyerFixtures } from '@core';
import { world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const create = () => screen.getAllByRole('button', { name: strings['empty.mail.action'] })[0]!;
const off = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled');
const noFreePromise = () => expect(document.body.textContent).not.toMatch(/Get your free server|Claim your free server/i);
const paidLinks = () => {
  expect(document.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
  expect(document.querySelector('a[href*="billing?view=servers"]')).toBeTruthy();
  expect(document.querySelector('a[href*="billing?sheet=funds"]')).toBeTruthy();
};

describe('Email for a buyer with no server', () => {
  it('the receiving plan: receive only with the paid choices, and its one mailbox can still be made', async () => {
    await renderPage(page, { rules: [...buyerFixtures('buyer'), ...world({ empty: true, noServer: true })], path: '/mail', realm: 'all', computer: false });
    await screen.findAllByText(strings['limit.receiveOnlyServer'], { exact: false }, WAIT);
    paidLinks();
    noFreePromise();
    expect(off(create())).toBe(false);
  }, 40000);

  it('a mailbox ceiling of zero: Create mailbox is off with its reason, and the band leads to the paid choices', async () => {
    await renderPage(page, { rules: [...buyerFixtures('buyer'), ...world({ empty: true, noServer: 'zero' })], path: '/mail', realm: 'all', computer: false });
    await screen.findAllByText(strings['limit.serverNeeded'], { exact: false }, WAIT);
    paidLinks();
    noFreePromise();
    await waitFor(() => expect(off(create())).toBe(true), WAIT);
  }, 40000);
});
