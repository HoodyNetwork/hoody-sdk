// Get a computer with no server at all. A settled owner answer that offers no Free plan (the at-risk buyer) replaces the
// form that cannot make anything with the paid choices: View shared plans, Bare metal and Add funds, no Get computer
// button and no form fields. An eligible account keeps the form (its free path), and so does an account with a
// server, even a full one (its "no room" reason and Get a new server).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import availability from '@kit/states/strings.en.json';
import page from './page';
import strings from './strings.en.json';

async function open(state: string) {
  await renderPage(page, { path: '/computers?get=1', state, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 30000 });
}

describe('Get a computer with no server', () => {
  it('a buyer gets the paid choices instead of an unusable form', async () => {
    const d = await open('buyer');
    await within(d).findByText(availability['availability.unavailable'], { exact: false }, { timeout: 20000 });
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    expect(d.querySelector('a[href*="billing?view=servers"]')).toBeTruthy();
    expect(d.querySelector('a[href*="billing?sheet=funds"]')).toBeTruthy();
    // One of the three is a button, the first; the other two are links beside it.
    expect([...d.querySelectorAll('a[data-variant][href*="billing?"]')].map((a) => a.textContent)).toEqual([availability['availability.plans']]);
    expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
    expect(within(d).queryByRole('textbox', { name: strings['field.name'] })).toBeNull();
    expect(d).not.toHaveTextContent(/Get your free server|Claim your free server/i);
  }, 60000);

  it('a first read that fails with no answer: the failure with Try again and the paid links, not the form', async () => {
    const d = await open('availabilityUnread');
    await within(d).findByText(availability['availability.unknown'], { exact: false }, { timeout: 20000 });
    expect(within(d).getByRole('button', { name: availability['availability.retry'] })).toBeTruthy();
    expect(d.querySelector('a[href*="billing?view=plans"]')).toBeTruthy();
    expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
  }, 60000);

  it('an eligible account keeps the form', async () => {
    const d = await open('eligible');
    expect(await within(d).findByRole('button', { name: strings['create.go'] }, { timeout: 20000 })).toBeTruthy();
    expect(d).not.toHaveTextContent(availability['availability.unavailable']);
  }, 60000);
});
