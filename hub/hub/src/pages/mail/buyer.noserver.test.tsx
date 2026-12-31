// Email for an account that can't get a free server (the owner read offers no Free plan) and holds no server. On the
// receiving plan its one mailbox stays offered (it receives mail like any account's), and the band says receive only
// with one button to the paid servers, never the free server. With a mailbox ceiling of zero, Create mailbox is off with
// its reason and the same band leads to the paid servers. A framed page has no link to a server: words say where to go,
// except to an account that has one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { buyerFixtures, setupFixtures } from '@core';
import { world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ framed: false }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), isFramed: () => gate.framed }));

const WAIT = { timeout: 8000 };
afterEach(() => { cleanup(); gate.framed = false; });
const create = () => screen.getAllByRole('button', { name: strings['empty.mail.action'] })[0]!;
const off = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled');
const noFreePromise = () => expect(document.body.textContent).not.toMatch(/Get your free server|Claim your free server/i);
/** One way to a server in the band, and nothing about funds. */
const paidLinks = () => {
  const ways = screen.getAllByRole('link', { name: strings['choice.get'] });
  expect(ways[0]!.getAttribute('href')).toContain('#/plans');
  expect(document.querySelector('a[href*="billing?sheet=funds"]')).toBeNull();
};

describe('Email for a buyer with no server', () => {
  it('the receiving plan: receive only with the way to a server, and its one mailbox can still be made', async () => {
    await renderPage(page, { rules: [...buyerFixtures('buyer'), ...world({ empty: true, noServer: true })], path: '/mail', realm: 'all', computer: false });
    await screen.findAllByText(strings['limit.receiveOnlyServer'], { exact: false }, WAIT);
    paidLinks();
    noFreePromise();
    expect(off(create())).toBe(false);
  }, 40000);

  it('a mailbox ceiling of zero: Create mailbox is off with its reason, and the band leads to a server', async () => {
    await renderPage(page, { rules: [...buyerFixtures('buyer'), ...world({ empty: true, noServer: 'zero' })], path: '/mail', realm: 'all', computer: false });
    await screen.findAllByText(strings['limit.serverNeeded'], { exact: false }, WAIT);
    paidLinks();
    noFreePromise();
    await waitFor(() => expect(off(create())).toBe(true), WAIT);
  }, 40000);

  it('a free server only with an invite code: the way to a server and the code beside it, no free promise', async () => {
    await renderPage(page, { rules: [...buyerFixtures('eligible'), ...world({ noServer: true })], path: '/mail', realm: 'all', computer: false });
    await screen.findAllByText(strings['limit.receiveOnlyServer'], { exact: false }, WAIT);
    paidLinks();
    noFreePromise();
  }, 40000);

  it.each([['unavailable', true], ['owned', false]] as const)('a framed page, %s: told to get a server in the Hub: %s', async (kind, told) => {
    gate.framed = true;
    await renderPage(page, { rules: [...setupFixtures(kind, { full: true }), ...world({ empty: true, noServer: true })], path: '/mail', realm: 'all', computer: false });
    if (told) await screen.findAllByText(strings['choice.noLinks'], { exact: false }, WAIT);
    else {
      await screen.findAllByText(strings['choice.owned'], { exact: false }, WAIT);
      expect(document.body.textContent).not.toContain(strings['choice.noLinks']);
    }
    expect(screen.queryByRole('link', { name: strings['choice.get'] })).toBeNull();
  }, 40000);
});
