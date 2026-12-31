// A throwaway with an end says until which day it works: in its row, and in the window that shows the new address. Without
// an end nothing speaks of one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { WORLD_NOW } from '@core';
import { formatDate } from '@kit';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const T = { timeout: 40_000 };
const DAY = 86_400_000;
const rowOf = (name: string) => waitFor(() => {
  const row = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes(name));
  expect(row, name).toBeDefined();
  return row!;
}, WAIT);
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the address an alias delivers to', () => {
  it('goes on two lines before its @ where the column is too narrow, never cut', T, async () => {
    await renderPage(page, { path: '/mail/addresses?q=invoices' });
    const row = await rowOf('invoices@');
    const to = within(row).getByText('work@ada.hoody.email');
    expect(to.closest('[data-cell-wraps]')).not.toBeNull();
    expect(Array.from(to.childNodes, (n) => (n.nodeName === 'WBR' ? '|' : n.textContent)).join('')).toBe('work|@ada.hoody.email');
  });
});

describe('the last day of a throwaway', () => {
  it('its row says until when; an address without an end stays Active', T, async () => {
    // The day the fixture's addresses are dated from: by today's clock this one has ended.
    vi.useFakeTimers({ now: WORLD_NOW, toFake: ['Date'] });
    await renderPage(page, { path: '/mail/addresses' });
    const box = await rowOf('ada@');
    expect(within(box).getByText(strings['addr.state.active'])).toBeInTheDocument();
    cleanup();
    // Searched for: the list draws its first rows only, and this one stands further down.
    await renderPage(page, { path: '/mail/addresses?q=quiet-otter' });
    const row = await rowOf('quiet-otter');
    expect(within(row).getByText(strings['addr.until'].replace('{{date}}', formatDate(WORLD_NOW + 6 * DAY)))).toBeInTheDocument();
    expect(within(row).queryByText(strings['addr.state.active'])).toBeNull();
  });

  it.each([['7', true], ['never', false]] as const)('the window of a new one, %s days: says it %s', T, async (days, said) => {
    await renderPage(page, { path: '/mail/addresses?new=throwaway' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) }, WAIT);
    if (days !== 'never') {
      await userEvent.click(within(d).getAllByRole('button').find((b) => (b.textContent ?? '').includes(strings['addr.never']))!);
      await userEvent.click(await screen.findByRole('option', { name: strings['addr.days_other'].replace('{{count}}', days) }, WAIT));
    }
    const create = within(d).getByRole('button', { name: strings['addr.createThrowaway'] });
    await waitFor(() => expect(create).toBeEnabled(), WAIT);
    await userEvent.click(create);
    await within(d).findByText(strings['addr.made'], undefined, WAIT);
    const words = plain(d.textContent);
    const start = plain(strings['addr.stopsOn'].split('{{when}}')[0]);
    if (said) expect(words).toContain(`${start}${plain(formatDate(Date.now() + Number(days) * DAY))}`);
    else expect(words).not.toContain(start);
  });
});
