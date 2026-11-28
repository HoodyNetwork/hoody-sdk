// Vitest: the wallet. The main code is one ticket with Copy link in its stub; the main list carries
// data-w5-slots (the 3 custom-code slots) and data-w5-active (active custom codes, at most the slots), read from the
// code list, and the ticket draws one ticket behind per slot, the active ones filled nearest first. No wallet (and no
// attributes) where nothing can be copied. New code is the next blank ticket.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const T = 8000;
const ready = async (state?: string, title: string = strings['link.title']) => {
  await renderPage(page, { path: '/referrals', ...(state ? { state } : {}) });
  await screen.findByRole('heading', { name: title }, { timeout: T });
};
const mainList = () => screen.getByRole('list', { name: strings['link.main'] });
const marks = () => [mainList().getAttribute('data-w5-slots'), mainList().getAttribute('data-w5-active')];
const backs = () =>
  [...document.querySelectorAll('#referral-main [data-stack-slots]')].map((s) => [s.getAttribute('data-stack-slots'), s.getAttribute('data-stack-active')]);

describe('the wallet', () => {
  it.each([
    ['walletEmpty', '0'],
    [undefined, '1'],
    ['walletTwoActive', '2'],
  ])('%s: 3 slots, %s active, on the list and on the ticket behind it', async (state, active) => {
    await ready(state);
    expect(marks()).toEqual(['3', active]);
    expect(backs()).toEqual([['3', active]]);
    const ticket = mainList().querySelector('[data-ticket=wallet]') as HTMLElement;
    expect(ticket.hasAttribute('data-owned')).toBe(true);
    // the page's one primary, Copy link, is in the ticket's stub; the link shows whole in the ticket
    const stub = ticket.querySelector('[data-ticket-seam]') as HTMLElement;
    expect(within(stub).getByRole('button', { name: strings['link.copyMain'] })).toBeInTheDocument();
    expect(within(ticket).getByRole('link', { name: /api\.hoody\.com\/auth\/signup\?ref=k7m2q9xa/ })).toBeInTheDocument();
  }, 20000);

  it('earning paused: the codes are listed alone, no wallet and no slot marks', async () => {
    await ready('earningPaused', strings['link.codes']);
    expect(marks()).toEqual([null, null]);
    expect(document.querySelector('[data-ticket=wallet]')).toBeNull();
  }, 20000);

  it('New code is a blank ticket with Create and its tip in the stub', async () => {
    await ready('walletEmpty');
    const own = document.getElementById('referral-custom') as HTMLElement;
    const blank = own.querySelector('[data-ticket=blank]') as HTMLElement;
    expect(within(blank).getByRole('textbox', { name: strings['create.label'] })).toBeInTheDocument();
    const stub = blank.querySelector('[data-ticket-seam]') as HTMLElement;
    expect(within(stub).getByRole('button', { name: strings['create.action'] })).toBeInTheDocument();
    expect(within(own).getByText('0 of 3 active · 3 more can be made now')).toBeInTheDocument();
  }, 20000);
});
