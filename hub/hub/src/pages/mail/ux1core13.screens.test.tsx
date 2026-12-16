// A paused account on the settings screens: a paused (frozen) account says so on every screen, with the way to support, and
// each change that is off names the pause (the shared manageOff/sendOff), never "This key can't…" to a person whose
// sign-in is fine. The mail list, the reader and Compose have their own tests.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const PAUSED = strings['account.stopped.frozen'];
/** A button's reason: the short words (the band says the rest). */
const WHY = strings['account.stopped.why.frozen'];
afterEach(() => cleanup());

/** The paused band is up: its words (on the page, not only as a button's description) and its way to support. */
async function bandShown() {
  await waitFor(() => {
    const band = screen.getAllByRole('link', { name: strings['sus.ask'] }).map((l) => l.closest('[role="alert"], [role="status"]'));
    expect(band.some((b) => (b?.textContent ?? '').includes(PAUSED))).toBe(true);
  }, WAIT);
}

/** Some button of that name is off and says the account is paused (a phone and a wide screen may draw it twice). */
async function offForPause(name: string) {
  await waitFor(() => {
    const bs = screen.getAllByRole('button', { name });
    const off = bs.filter((b) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled'));
    expect(off.length).toBeGreaterThan(0);
    expect(off.some((b) => accessibleDescription(b) === WHY)).toBe(true);
  }, WAIT);
}

function accessibleDescription(el: HTMLElement): string {
  return (el.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .map((id) => (id ? (document.getElementById(id)?.textContent ?? '') : ''))
    .join(' ')
    .trim();
}

describe('a paused account on every Email screen', () => {
  it('Addresses: the band, and New mailbox says the account is paused', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail/addresses' });
    await bandShown();
    await offForPause(strings['addr.newMailbox']);
  });

  it('Domains: the band, and Add domain says the account is paused', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail/domains' });
    await bandShown();
    await offForPause(strings['domain.add']);
  });

  it('Forwarding: the band, and New rule says the account is paused', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail/forwarding' });
    await bandShown();
    await offForPause(strings['fwd.newRule']);
  });

  it('Webhooks: the band, and Add webhook says the account is paused', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail/hooks' });
    await bandShown();
    await offForPause(strings['hook.add']);
  });

  it('Senders: the band, and Block a sender says the account is paused', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail/senders' });
    await bandShown();
    await offForPause(strings['senders.addBlock']);
  });

  it('a mailbox\'s settings (Sharing among them): the band is up', async () => {
    await renderPage(page, { state: 'accountFrozen', path: `/mail/addresses/${MB_MAIN}` });
    await bandShown();
  });
});
