// Home of an account with no computer here and a reservation that is still being prepared. Whether a computer can be made is the
// servers' answer: with a server that takes one, Home never tells the person to wait for the reserved one.
import { answers, reply, setupFixtures } from '@core';
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import availability from '@kit/states/strings.en.json';
import { containersRoute } from './data';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

const none = reply(containersRoute, answers.ok({ data: { computers: [] } }), { when: (r) => !r.query.include_expired });
const open = (servers: boolean, realm?: 'all') => renderPage(page, { path: '/home', state: 'emptyRealm', rules: [none, ...setupFixtures('paidReserved', { servers })], ...(realm ? { realm } : {}), computer: false });

describe('home: a reservation beside the account\'s servers', () => {
  it.each([['a named realm', undefined], ['All realms', 'all']] as const)('%s, a server takes computers: the reserved one is one more, and nothing says to wait', async (_where, realm) => {
    await open(true, realm);
    expect(await screen.findByText(availability['availability.reservedMore'])).toBeInTheDocument();
    expect(screen.queryByText(availability['availability.paidReserved'])).toBeNull();
    // A new computer stays offered, by a link or by a button.
    const offered = new RegExp('^' + strings['action.getComputer']);
    expect([...screen.queryAllByRole('button', { name: offered }), ...screen.queryAllByRole('link', { name: offered })]).not.toHaveLength(0);
  });

  it('no server yet: a computer can be made once the reserved one is ready', async () => {
    await open(false, 'all');
    expect(await screen.findByText(availability['availability.paidReserved'])).toBeInTheDocument();
    expect(screen.queryByText(availability['availability.reservedMore'])).toBeNull();
  });
});
