// Vitest: the Computers zero state's ways out, on the web. Each state has one main action (Create, Renew, Rent a server
// when the free servers are full; See plans beside it is not a second one). An account with a computer in another realm
// is offered "Get a computer", not its first. A refused check offers Support, a hold says when it ends. When the state
// moves on by itself (here: a return to the page reads the setup again after the browser check), the computer list is
// read again too, so a computer that came is shown.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, containersRoute, fixtureWorld, freeTierRoute, reply } from '@core';
import { links as support } from '../support/links';
import page from './page';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const button = (name: string) => screen.queryByRole('button', { name });
const primaries = () => [...document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]')].map((e) => e.textContent?.trim());

describe('computers zero state: the ways out', () => {
  it.each([
    ['emptyNone', 'zero.empty.create'],
    ['emptyExpired', 'zero.expired.renew'],
    ['emptyCapacity', 'zero.capacity.rent'],
    ['emptyReinstalled', 'zero.reinstalled.projects'],
  ] as const)('%s: its main action is the one primary', async (state, key) => {
    await renderPage(page, { state, realm: R1 });
    // The zero state first: while the list loads the page header carries a button with the same words.
    if (state === 'emptyNone') await screen.findByText(strings['zero.empty.title'], undefined, { timeout: 8000 });
    const main = await screen.findByRole('button', { name: strings[key] }, { timeout: 8000 });
    expect(main.getAttribute('data-variant')).toBe('primary');
    expect(primaries()).toHaveLength(1);
    // See plans is there, beside Rent a server, as the quiet way (ghost): a missing button fails here.
    if (state === 'emptyCapacity') expect(screen.getByRole('button', { name: strings['zero.plans'] }).getAttribute('data-variant')).toBe('ghost');
  }, 30000);

  it('an account with a computer in another realm is offered Get a computer, not its first', async () => {
    await renderPage(page, { path: '/computers', state: 'emptyElsewhere', realm: fixtureWorld.realm('Lab').id });
    // The zero state first: while the list loads the page header offers its own Get a computer.
    await screen.findByText(strings['zero.empty.bodyElsewhere'], undefined, { timeout: 8000 });
    expect(button(strings['action.get'])).not.toBeNull();
    expect(screen.queryByText(strings['zero.empty.body'])).toBeNull();
  }, 30000);

  it('a refused check offers Support, which opens Support', async () => {
    const r = await renderPage(page, { state: 'emptyCheckRefused', realm: R1 });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.support'] }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(support.list));
  }, 30000);

  it('a hold says when it ends', async () => {
    await renderPage(page, { state: 'emptyHeld', realm: R1 });
    await screen.findByText(strings['zero.held.title'], undefined, { timeout: 8000 });
    expect(screen.getByText(new RegExp('^' + strings['zero.held.until'].split('{{time}}')[0]!))).toBeInTheDocument();
  }, 30000);

  it('the check passed while away: the state moves on and the computer list is read again', async () => {
    let passed = false;
    let lists = 0;
    await renderPage(page, {
      state: 'emptyCheckRequired',
      realm: R1,
      rules: [
        reply(freeTierRoute, () => answers.ok({ data: { gate_enabled: true, claim_blocked_reason: 'check_hold', claim_check: { state: 'hold' } } }), { when: () => passed }),
        reply(containersRoute, () => { lists += 1; return answers.ok({ data: { computers: [] } }); }, { when: (r) => r.query.include_expired !== 'true' }),
      ],
    });
    expect(await screen.findByText(strings['zero.checkRequired.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    const before = lists;
    passed = true;
    // A return to the page: the setup read listens to the window's focus (core useSetupState).
    act(() => { window.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByText(strings['zero.checkPassed.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(lists).toBeGreaterThan(before));
  }, 30000);
});
