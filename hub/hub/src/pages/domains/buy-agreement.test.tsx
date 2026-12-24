// Buying a domain, and a new legal owner: the agreement they accept. When the read names its address, its words are a link that
// opens a new tab, and a press on it never ticks the box; without one the same sentence stands in words. An acceptance
// belongs to the agreement it was given beside: another address is asked again, the same one is not.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => { cleanup(); resetFixtureServer(); });

const LONG = { timeout: 20000 };
const FIRST = 'https://example.com/domain-registration-agreement';
const OTHER = 'https://example.com/another-agreement';
const SENTENCE = strings['buy.agree'];
const WORDS = new RegExp(`^${strings['agreement.words']}`);

/** The checkout with a price answer that names `at.url` (null: none), read again on demand. */
async function open(url: string | null) {
  const at = { url };
  await renderPage(page, {
    path: '/domains/new?quote=ada-studio.com',
    rules: [reply(routes.quote, () => ({
      status: 200,
      body: { statusCode: 200, message: 'OK', data: {
        action: 'register', name: 'ada-studio.com', years: 1, currency: 'USD', total_cents: 1899, renewal_charge_cents: 1899, new_expires_at: '2027-12-22T00:00:00.000Z',
        https_only: false, first_year_discount: null, wallet_coverage: 'covers_term', ...(at.url === null ? {} : { agreement_url: at.url }),
      } },
    }))],
  });
  const box = await screen.findByRole('checkbox', { name: new RegExp(`^${SENTENCE.slice(0, 20)}`) }, LONG);
  await waitFor(() => expect(box).toBeEnabled(), LONG);
  return { at, box, label: box.closest('label') as HTMLElement, again: () => act(async () => { await invalidate(['quote']); }) };
}

describe('the agreement in the checkout', () => {
  it('with an address: its words are the link in the same sentence, and a press on it leaves the box empty', async () => {
    const { box, label } = await open(FIRST);
    expect(label.textContent).toBe(SENTENCE);
    const link = within(label).getByRole('link', { name: WORDS });
    expect(link).toHaveAttribute('href', FIRST);
    expect(link).toHaveAttribute('target', '_blank');
    link.addEventListener('click', (e) => e.preventDefault());
    await userEvent.click(link);
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    expect(box).toBeChecked();
  });

  it.each([null, 'http://example.com/a', 'javascript:alert(1)'])('without a usable address (%s): the same sentence in words, no link, and it can be accepted', async (url) => {
    const { box, label } = await open(url);
    expect(label.textContent).toBe(SENTENCE);
    expect(within(label).queryAllByRole('link')).toHaveLength(0);
    await userEvent.click(box);
    expect(box).toBeChecked();
  });

  it('read again with the same address it stays accepted; with another it is asked again', async () => {
    const { at, box, label, again } = await open(FIRST);
    await userEvent.click(box);
    expect(box).toBeChecked();
    await again();
    expect(box).toBeChecked();
    at.url = OTHER;
    await again();
    await waitFor(() => expect(within(label).getByRole('link', { name: WORDS })).toHaveAttribute('href', OTHER), LONG);
    await waitFor(() => expect(box).not.toBeChecked());
  });
});

// Making someone else the legal owner: the new owner accepts the same agreement, and the read of the owner names it.
describe('the agreement in the owner panel', () => {
  const OWNER = strings['owner.agree'];
  async function openOwner(state?: string) {
    await renderPage(page, { ...(state ? { state } : {}), path: '/domains/ada.dev?owner=change' });
    const box = await screen.findByRole('checkbox', { name: new RegExp(`^${OWNER.slice(0, 20)}`) }, LONG);
    await waitFor(() => expect(box).toBeEnabled(), LONG);
    return { box, label: box.closest('label') as HTMLElement };
  }

  it('with an address: its words are the link in the same sentence, and a press on it leaves the box as it was', async () => {
    const { box, label } = await openOwner('agreement');
    expect(label.textContent).toBe(OWNER);
    const link = within(label).getByRole('link', { name: WORDS });
    expect(link).toHaveAttribute('href', FIRST);
    expect(link).toHaveAttribute('target', '_blank');
    link.addEventListener('click', (e) => e.preventDefault());
    await userEvent.click(link);
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    expect(box).toBeChecked();
    await userEvent.click(link);
    expect(box).toBeChecked();
  });

  it('without an address: the same sentence in words, no link, and it can be accepted', async () => {
    const { box, label } = await openOwner();
    expect(label.textContent).toBe(OWNER);
    expect(within(label).queryAllByRole('link')).toHaveLength(0);
    await userEvent.click(box);
    expect(box).toBeChecked();
  });
});
