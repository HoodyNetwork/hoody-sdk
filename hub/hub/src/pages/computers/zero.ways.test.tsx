// Vitest: the Computers zero state's ways out, on the web. Each state has one main action (Create, the plans, Projects). An
// account with no server at all sees where its free server stands and the paid servers (the Servers page's own cards, with
// that page's dark buttons); the accent is Home's alone, where the check or a claim waits there. Servers and Projects say the same in place of their
// empty tables. An account with a computer in another realm is offered "Get a computer", not its first. A refused check
// offers Support, a hold says when it ends. A code is sent in capitals; an empty or refused one says so. When the state
// moves on by itself (here: a return to the page reads the setup again after the browser check), the computer list is
// read again too, so a computer that came is shown.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, containersRoute, fixtureWorld, freeTierRoute, redeemRoute, reply } from '@core';
import { pitchStrings as pitch } from '../noserver/fixtures.links';
import { OFFER } from '../onboarding/fixtures.links';
import { links as support } from '../support/links';
import page from './page';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const button = (name: string) => screen.queryByRole('button', { name });
const primaries = () => [...document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]')].map((e) => e.textContent?.trim());

describe('computers zero state: the ways out', () => {
  it.each([
    ['emptyClaimed', 'zero.empty.create'],
    ['emptyReinstalled', 'zero.reinstalled.projects'],
  ] as const)('%s: its main action is the one primary', async (state, key) => {
    await renderPage(page, { state, realm: R1 });
    // The zero state first: while the list loads the page header carries a button with the same words.
    if (state === 'emptyClaimed') await screen.findByText(strings['zero.empty.title'], undefined, { timeout: 8000 });
    const main = await screen.findByRole('button', { name: strings[key] }, { timeout: 8000 });
    expect(main.getAttribute('data-variant')).toBe('primary');
    expect(primaries()).toHaveLength(1);
  }, 30000);

  it('emptyExpired: the last server has ended is said, and the plans are the one primary', async () => {
    await renderPage(page, { state: 'emptyExpired', realm: R1 });
    expect(await screen.findByText(pitch.ended, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(primaries()).toEqual([pitch.plans]);
    expect(button(strings['zero.expired.renew'])).toBeNull();
  }, 30000);

  it.each([
    ['empty', 'zero.buy.title', 'offer'],
    ['emptyWaiting', 'zero.waiting.title', 'star'],
    ['emptyCapacity', 'zero.capacity.title', 'offer'],
    ['emptyReviewDenied', 'zero.reviewDenied.title', 'offer'],
    ['emptyHeld', 'zero.held.title', 'offer'],
    ['emptyCheckRefused', 'zero.checkRefused.title', 'offer'],
    ['emptyCheckRequired', 'zero.checkRequired.title', 'home'],
    ['emptyHeldClaim', 'zero.heldClaim.title', 'home'],
    // The older API's answer for the same: nothing claimed yet, and no word about it.
    ['emptyNone', 'zero.heldClaim.title', 'home'],
  ] as const)('%s, no server at all: its title, the paid servers, no second accent', async (state, title, main) => {
    await renderPage(page, { state, realm: R1 });
    expect(await screen.findByText(strings[title], undefined, { timeout: 8000 })).toBeInTheDocument();
    // One button for each server on offer, on its card; none in the row of the state's own controls.
    for (const name of [OFFER.plus, OFFER.pro, OFFER.metal]) {
      const found = await screen.findAllByRole('button', { name }, { timeout: 8000 });
      expect(found).toHaveLength(1);
      expect(found[0]!.closest('[data-offers]')).not.toBeNull();
    }
    expect(screen.getByRole('link', { name: 'See everything they include' })).toHaveAttribute('href', '#/plans');
    // The cards have the Servers page's own dark buttons: the accent is only that of the way to Plans, where the check or a claim waits.
    // On the list it is that of the star button.
    if (main === 'star') await waitFor(() => expect(primaries()).toEqual([expect.stringMatching(/^Give a star/)]), { timeout: 8000 });
    else expect(primaries()).toEqual(main === 'offer' ? [] : [strings['zero.plans']]);
  }, 30000);

  it.each([[OFFER.plus, '/plans'], [OFFER.metal, '/plans']] as const)('no server at all: %s opens Plans at it', async (name, path) => {
    const r = await renderPage(page, { state: 'empty', realm: R1 });
    await userEvent.click(await screen.findByRole('button', { name }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe(path));
    if (name === OFFER.metal) expect(r.router.state.location.hash).toBe('machines');
    else expect(r.router.state.location.searchStr).toContain('plan-plus');
  }, 30000);

  it.each(['/computers/servers', '/computers/projects'])('%s with no server at all: the same card in the empty table\'s place, no second button in the header', async (path) => {
    await renderPage(page, { state: 'emptyNoServer', realm: R1, path });
    expect(await screen.findByText(strings['zero.buy.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    for (const name of [OFFER.plus, OFFER.pro, OFFER.metal]) expect(await screen.findByRole('button', { name }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByLabelText(strings['zero.invite.label'])).toBeInTheDocument();
    for (const k of ['srv.market', 'proj.new'] as const) expect(button(strings[k])).toBeNull();
    for (const k of ['srv.empty', 'proj.empty'] as const) expect(screen.queryByText(strings[k])).toBeNull();
    expect(primaries()).toEqual([]);
  }, 30000);

  it('a code goes out in capitals; an empty field and a refused code say what to do', async () => {
    const sent: unknown[] = [];
    await renderPage(page, { state: 'empty', realm: R1, rules: [reply(redeemRoute, (r) => { sent.push((r.body as { code?: unknown }).code); return answers.refused(404, 'INVITE_NOT_FOUND'); })] });
    const field = await screen.findByLabelText(strings['zero.invite.label'], undefined, { timeout: 8000 });
    await userEvent.click(screen.getByRole('button', { name: strings['zero.invite.go'] }));
    expect(await screen.findByText(strings['zero.invite.typeFirst'])).toBeInTheDocument();
    expect(sent).toEqual([]);
    await userEvent.type(field, ' abc123 ');
    await userEvent.click(screen.getByRole('button', { name: strings['zero.invite.go'] }));
    expect(await screen.findByText(strings['zero.invite.refused'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(sent).toEqual(['ABC123']);
  }, 30000);

  it('a send refused for another reason is a failed send with its Details, not a wrong code', async () => {
    await renderPage(page, { state: 'empty', realm: R1, rules: [reply(redeemRoute, () => answers.refused(403, 'FORBIDDEN'))] });
    await userEvent.type(await screen.findByLabelText(strings['zero.invite.label'], undefined, { timeout: 8000 }), 'ABC123');
    await userEvent.click(screen.getByRole('button', { name: strings['zero.invite.go'] }));
    expect(await screen.findByRole('button', { name: /^details$/i }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['zero.invite.refused'])).toBeNull();
    expect(screen.getByLabelText(strings['zero.invite.label'])).toHaveValue('ABC123');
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
