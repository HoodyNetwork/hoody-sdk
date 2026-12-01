// The Security summary when a read fails: an unread status is never shown as a bad one (an unread two-step status is
// not "off", an unread profile is not "not verified"), and the unread row has its own Try again, so no failed read is
// left without a way on. When none of the three reads answered, the summary is one line with one Try again for all of
// them (never three of each).
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 8000 };

describe('account: the Security summary with failed reads', () => {
  it('says the one status that could not be read, with its own Try again, and keeps the others', async () => {
    await renderPage(page, { state: 'twofa-unreadable' });
    const list = await screen.findByRole('list', { name: strings['sum.railTitle'] }, SLOW);
    expect(within(list).queryByText(strings['sum.twofaOff'])).toBeNull();
    const row = within(list).getByText(strings['sum.twofaUnknown']).closest('li') as HTMLElement;
    expect(within(row).getByRole('button', { name: strings['sum.tryAgain'] })).toBeInTheDocument();
    expect(within(list).getByText(strings['sum.emailOk'])).toBeInTheDocument();
    expect(within(list).getAllByRole('button', { name: strings['sum.tryAgain'] })).toHaveLength(1);
  });

  it('with no read answered: one line, one Try again, and never "not verified" or "off"', async () => {
    await renderPage(page, { state: 'error' });
    const list = await screen.findByRole('list', { name: strings['sum.railTitle'] }, SLOW);
    expect(within(list).queryByText(strings['sum.emailNo'])).toBeNull();
    expect(within(list).queryByText(strings['sum.twofaOff'])).toBeNull();
    const row = within(list).getByText(strings['sum.allUnknown']).closest('li') as HTMLElement;
    expect(within(row).getByRole('button', { name: strings['sum.tryAgain'] })).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
  });
});
