// The New Bot drawer opened directly (?drawer=new) by an account with no computer anywhere. When the owner read offers
// no Free plan, the drawer gives the paid choices (View shared plans, Bare metal, Add funds) in place of a form that has
// nothing to run a Bot on, with no Create Bot. An eligible account keeps the form.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import availability from '../../kit/states/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const open = async (state: string) => {
  await renderPage(page, { path: '/bots?drawer=new', state, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
  return screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 30000 });
};

describe('New Bot with no computer', () => {
  it('a buyer gets the paid choices instead of the form', async () => {
    const d = await open('buyer');
    await within(d).findByText(availability['availability.unavailable'], { exact: false }, { timeout: 20000 });
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    expect(d.querySelector('a[href*="billing?view=servers"]')).toBeTruthy();
    expect(d.querySelector('a[href*="billing?sheet=funds"]')).toBeTruthy();
    expect(within(d).queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
    expect(d).not.toHaveTextContent(strings['newbot.chooseHost']);
    expect(d).not.toHaveTextContent(/Get your free server|Claim your free server/i);
  }, 60000);

  it('a buyer in a named realm, with no computer in any realm, gets the same choices', async () => {
    const realm = 'f3f3f3f3f3f3f3f3f3f3f3f3';
    await renderPage(page, { path: '/bots?drawer=new', state: 'buyer', realm, computer: false, shell: { realms: [{ id: realm, name: 'Lab', computers: 0 }], realmId: realm, computers: [] } });
    const d = await screen.findByRole('dialog', { name: strings['newBot.title'] }, { timeout: 30000 });
    await within(d).findByText(availability['availability.unavailable'], { exact: false }, { timeout: 20000 });
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    expect(within(d).queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
  }, 60000);

  it('a first read that fails with no answer: the failure with Try again and the paid links, not a disabled form', async () => {
    const d = await open('availabilityUnread');
    await within(d).findByText(availability['availability.unknown'], { exact: false }, { timeout: 20000 });
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeTruthy();
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    expect(within(d).queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
  }, 60000);

  it('an eligible account keeps the form', async () => {
    const d = await open('eligible');
    expect(await within(d).findByRole('button', { name: strings['newBot.create'] }, { timeout: 20000 })).toBeTruthy();
    expect(d).not.toHaveTextContent(availability['availability.unavailable']);
  }, 60000);
});
