// The Security card when a read fails: an unread status is never shown as a bad one (an unread two-step status is
// not "off", an unread profile is not "not verified"), and what is unread has its own Try again, so no failed read is
// left without a way on. When none of the three reads answered, one line over the card's rows has one Try again for all
// of them.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 8000 };

describe('account: the Security card with failed reads', () => {
  it('says the one status that could not be read once, with its own Try again, and keeps the others', async () => {
    await renderPage(page, { state: 'twofa-unreadable' });
    const card = (await screen.findByText(strings['2fa.unreadLine'], undefined, SLOW)).closest('[data-section="security"]') as HTMLElement;
    expect(within(card).queryByText(strings['2fa.off'])).toBeNull();
    expect(within(card).getAllByRole('button', { name: strings['sum.tryAgain'] })).toHaveLength(1);
    // The other lines keep their state, and nothing else waits.
    expect(await within(card).findByText(strings['state.set'], undefined, SLOW)).toBeInTheDocument();
    expect(within(card).queryByRole('list', { name: strings['sum.railTitle'] })).toBeNull();
  });

  it('with no read answered: one line for all, one Try again in it, and never "not verified" or "off"', async () => {
    await renderPage(page, { state: 'error' });
    const list = await screen.findByRole('list', { name: strings['sum.railTitle'] }, SLOW);
    const card = list.closest('[data-section="security"]') as HTMLElement;
    expect(within(card).queryByText(strings['sum.emailNo'])).toBeNull();
    expect(within(card).queryByText(strings['2fa.off'])).toBeNull();
    const row = within(list).getByText(strings['sum.allUnknown']).closest('li') as HTMLElement;
    expect(within(row).getByRole('button', { name: strings['sum.tryAgain'] })).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
  });
});
