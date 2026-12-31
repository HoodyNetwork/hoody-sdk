// Vitest: the main link card and Your own codes counter/form across code counts.
// Earning accounts show Copy link on the main link and the active-code counter on Your own codes;
// full or non-earning accounts hide the New code form.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const T = 8000;
const ready = async (state?: string, title: string = strings['link.title']) => {
  await renderPage(page, { path: '/referrals', ...(state ? { state } : {}) });
  // The first read is in: the waiting page has the same area names already, so a heading alone does not tell.
  await waitFor(() => expect(document.getElementById('referral-link')).not.toBeNull(), { timeout: T });
  expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
};

describe('referral link and custom code slots', () => {
  it.each([
    ['walletEmpty', '0 of 3 active, 3 more can be made now'],
    [undefined, '1 of 3 active, 2 more can be made now'],
    ['walletTwoActive', '2 of 3 active, 1 more can be made now'],
  ])('%s: main link shows Copy link and full signup address; Your own codes shows "%s"', async (state, counter) => {
    await ready(state);
    const main = document.getElementById('referral-link') as HTMLElement;
    expect(within(main).getByText('k7m2q9xa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['link.copyMain'] })).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: /api\.hoody\.com\/auth\/signup\?ref=k7m2q9xa/ })).toBeInTheDocument();
    const own = document.getElementById('referral-custom') as HTMLElement;
    expect(within(own).getByText(counter)).toBeInTheDocument();
    expect(within(own).getByRole('textbox', { name: strings['create.label'] })).toBeInTheDocument();
    expect(within(own).getByRole('button', { name: strings['create.action'] })).toBeInTheDocument();
  }, 20000);

  it('walletFull: 3 of 3 active hides the New code form and states the limit once in the header', async () => {
    await ready('walletFull');
    const own = document.getElementById('referral-custom') as HTMLElement;
    expect(within(own).getByText('3 of 3 active. No more codes of your own can be made now.')).toBeInTheDocument();
    expect(within(own).queryByRole('textbox', { name: strings['create.label'] })).toBeNull();
  }, 20000);

  it('earning paused: all codes sit in one Your codes card with no Copy or New code form', async () => {
    await ready('earningPaused', strings['link.codes']);
    const card = document.getElementById('referral-link') as HTMLElement;
    expect(within(card).getByText('k7m2q9xa')).toBeInTheDocument();
    expect(within(card).getByText('maya-builds')).toBeInTheDocument();
    expect(document.getElementById('referral-custom')).toBeNull();
    expect(screen.queryByRole('button', { name: strings['link.copyMain'] })).toBeNull();
    expect(within(card).queryByRole('textbox', { name: strings['create.label'] })).toBeNull();
  }, 20000);
});
