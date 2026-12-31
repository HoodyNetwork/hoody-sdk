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
    const line = (await screen.findByText(strings['sum.allUnknown'], undefined, SLOW)).closest('[role="alert"]') as HTMLElement;
    // The card "Is my account safe?" holds the line.
    const card = line.closest('section') as HTMLElement;
    expect(within(card).queryByText(strings['sum.emailNo'])).toBeNull();
    expect(within(card).queryByText(strings['safe.unread'])).toBeNull();
    expect(screen.queryByText(strings['2fa.off'])).toBeNull();
    expect(within(line).getByRole('button', { name: strings['sum.tryAgain'] })).toBeInTheDocument();
    expect(within(card).getAllByRole('button', { name: strings['sum.tryAgain'] })).toHaveLength(1);
    expect(within(card).queryByRole('list', { name: strings['sum.railTitle'] })).toBeNull();
  });

  it('with no read answered, that line still says why: Details, with the facts to copy for support', async () => {
    await renderPage(page, { state: 'error' });
    const line = (await screen.findByText(strings['sum.allUnknown'], undefined, SLOW)).closest('[role="alert"]') as HTMLElement;
    expect(within(line).getByRole('button', { name: /details/i })).toBeInTheDocument();
  });
});
