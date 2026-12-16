// At the mailbox limit, the person SEES why New mailbox is off and what to do: a visible band with the limit and the way
// forward (remove one, or the plan change), on Addresses and in the New mailbox drawer, never only the disabled button's
// hidden reason. The shots wait for that visible text: the first element that says it is shown (Playwright's
// getByText(...).first()). A plan with no mailboxes at all says so where Create mailbox is offered.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import shots from './shots';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const NOW = Math.floor(Date.now() / 1000);

/** Shown: no `hidden` or aria-hidden ancestor. */
const shown = (el: Element): boolean => {
  for (let p: Element | null = el; p; p = p.parentElement) if ((p as HTMLElement).hidden || p.getAttribute('aria-hidden') === 'true') return false;
  return true;
};
/** The innermost elements whose text holds `text`, in document order (as getByText finds them). */
const holders = (text: string): Element[] => Array.from(document.body.querySelectorAll('*')).filter((e) => (e.textContent ?? '').includes(text) && !Array.from(e.children).some((c) => (c.textContent ?? '').includes(text)));

describe('at the mailbox limit', () => {
  const nextStep = strings['limit.nextFullUp'];

  for (const name of ['limit-mailboxes', 'limit-mailboxes-shown']) {
    it(`${name}: the band says the limit and what to do, and the shot's text is first found shown`, async () => {
      const shot = (shots as readonly { name: string; state?: string; path?: string; waitForText?: string }[]).find((s) => s.name === name);
      expect(shot?.waitForText).toBeDefined();
      await renderPage(page, { state: shot!.state, path: `/mail${shot!.path ?? ''}` });
      await waitFor(() => expect(holders(shot!.waitForText!).length).toBeGreaterThan(0), WAIT);
      expect(shown(holders(shot!.waitForText!)[0]!)).toBe(true);
      const band = screen.getAllByRole('alert').find((b) => (b.textContent ?? '').includes(strings['limit.full'].split('{{')[0]!));
      expect(band?.textContent).toContain(nextStep);
    });
  }

  it('New mailbox is off with its reason, and the band beside it is visible', async () => {
    await renderPage(page, { state: 'limitMailboxes', path: '/mail/addresses' });
    const nb = (await screen.findAllByRole('button', { name: strings['addr.newMailbox'] }, WAIT))[0]!;
    await waitFor(() => expect(nb.getAttribute('aria-disabled') === 'true' || nb.hasAttribute('disabled')).toBe(true), WAIT);
    expect(screen.getAllByText(new RegExp(nextStep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).some(shown)).toBe(true);
  });
});

describe('a plan with no mailboxes', () => {
  it('first use: Create mailbox is off and a band says the plan does not include mailboxes', async () => {
    const zero = reply(routes.usage, () => answers.ok({
      tier: 'free', resets_at: NOW + 3600, items: usageItems({ mailboxesMax: 0, mailboxesUsed: 0 }),
      sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
    }));
    await renderPage(page, { state: 'firstUse', path: '/mail', rules: [zero] });
    const none = strings['limit.zero'].replace('{{what}}', strings['limit.what.max_mailboxes']);
    await waitFor(() => expect(screen.getAllByText(new RegExp(none.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).some(shown)).toBe(true), WAIT);
    const create = screen.getAllByRole('button', { name: strings['empty.mail.action'] })[0]!;
    expect(create.getAttribute('aria-disabled') === 'true' || create.hasAttribute('disabled')).toBe(true);
    expect(within(document.body).queryByRole('dialog')).toBeNull();
  });
});
