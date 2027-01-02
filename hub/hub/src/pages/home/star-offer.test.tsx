// The star button beside the greeting of a person who waits for a free server (parts/StarOffer.tsx): when it stands there
// (never for a paying account, nor while that is not known), its number (read once per page load from the Hoody API,
// never from GitHub), and what a press does. The Welcome panel's own link is github-call.test.tsx.
import { answers, commerce, FIXTURE_REALM, freeTierRoute, reply, subsListRoute } from '@core';
import { switchRealm } from '@core/shell';
import { act, cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calmSetup, parsePrefs } from './logic';
import { SDK_REPO, socialStatsRoute, starsOf, starsRead } from './stars';
import page from './page';
import en from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const button = () => document.querySelector('[data-star-button] a');
const planRow = (state: string, op: string | null = null) => ({ id: 'sub_1', state, server_id: 'a'.repeat(24), server_name: 'p-a', paid_through: '2099-01-01T00:00:00.000Z', active_operation_id: op });
const planList = (rows: unknown[]) => answers.ok({ data: rows, total: rows.length, limit: 200, offset: 0 });
const plans = (state: string, op?: string) => reply(subsListRoute, planList([planRow(state, op)]));
const rentals = (status: string) => reply(commerce.commerceRoutes.rentalsRoute, answers.ok({ data: [{ id: 'b'.repeat(24), status, is_free_tier: false, server_id: 'c'.repeat(24) }] }));
const named = (n: string) => en['star.named_other'].replace('{{n}}', n);

// A followed link opens nothing here, or each run would load the real repository page.
const { open } = window;

beforeEach(() => {
  starsRead.now = null;
  starsRead.stars = null;
  // Set, not spied on: only an assignment reaches the simulated browser's own window, through which its links open.
  window.open = () => null;
});

afterEach(() => { window.open = open; });

describe('Home: the star button of an account with no computer', () => {
  it('stands in the page header with the number, one name and a new-tab link', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    const star = await screen.findByRole('link', { name: named('1,000') });
    expect(star.textContent).toBe(`${en['star.go']}1,000`);
    expect(star.getAttribute('href')).toBe(SDK_REPO);
    expect(star.getAttribute('target')).toBe('_blank');
    expect(star.getAttribute('rel') ?? '').toContain('noopener');
    expect(document.querySelectorAll('[data-star-button]').length).toBe(1);
    // In the header beside the title, never in the card that speaks of the free server.
    expect(star.closest('header')?.querySelector('h1')).not.toBeNull();
    // The Welcome panel keeps its own link, which shows no number.
    expect(screen.getByRole('link', { name: en['sdk.star'] }).textContent).toBe(en['sdk.star']);
  });

  it('groups a large number as the Hub language does', async () => {
    await renderPage(page, { state: 'starsMany', realm: 'all' });
    expect((await screen.findByRole('link', { name: named('1,024') })).textContent).toBe(`${en['star.go']}1,024`);
  });

  for (const state of ['starsNone', 'starsFailed'])
    it(`shows the words alone when there is no number: ${state}`, async () => {
      await renderPage(page, { state, realm: 'all' });
      const star = await screen.findByRole('link', { name: en['star.name'] });
      await starsRead.now;
      expect(star.textContent).toBe(en['star.go']);
    });

  it('reads the number once per page load, a failed read too', async () => {
    let reads = 0;
    const rules = [reply(socialStatsRoute, () => { reads += 1; return answers.refused(500, 'SERVER_ERROR'); })];
    for (let i = 0; i < 2; i += 1) {
      await renderPage(page, { state: 'waiting', realm: 'all', rules });
      await waitFor(() => expect(button()).not.toBeNull());
      await starsRead.now;
      cleanup();
    }
    expect(reads).toBe(1);
  });

  it('goes with an Enter whose key-up went to the new tab, and the focus moves to the page title', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    const star = await screen.findByRole('link', { name: named('1,000') });
    const title = star.closest('header')?.querySelector('h1');
    act(() => star.focus());
    await userEvent.setup().keyboard('{Enter>}');
    await waitFor(() => expect(button()).toBeNull());
    expect(title).toBeTruthy();
    expect(document.activeElement).toBe(title);
  });

  for (const [how, keys] of [['a mouse click', null], ['an Enter whose key-up went to the new tab', '{Enter>}']] as const)
    it(`does not ask who followed the Welcome panel's link: ${how}`, async () => {
      await renderPage(page, { state: 'waiting', realm: 'all' });
      await screen.findByRole('link', { name: named('1,000') });
      const link = screen.getByRole('link', { name: en['sdk.star'] });
      const user = userEvent.setup();
      if (keys) {
        act(() => link.focus());
        await user.keyboard(keys);
      } else await user.click(link);
      await waitFor(() => expect(button()).toBeNull());
      // The panel's own link stays, and the keyboard stays on it.
      expect(link.isConnected).toBe(true);
      expect(document.activeElement).toBe(link);
    });

  for (const which of ['the button itself', "the Welcome panel's link"] as const)
    it(`a middle click opens the repository too: the button goes (${which})`, async () => {
      await renderPage(page, { state: 'waiting', realm: 'all' });
      const star = await screen.findByRole('link', { name: named('1,000') });
      const target = which === 'the button itself' ? star : screen.getByRole('link', { name: en['sdk.star'] });
      await userEvent.setup().pointer({ keys: '[MouseMiddle]', target });
      await waitFor(() => expect(button()).toBeNull());
    });

  it('a realm switch while the number is read: it is read once more, and comes', async () => {
    await renderPage(page, { state: 'starsSlow', realm: 'all' });
    await waitFor(() => expect(button()).not.toBeNull());
    expect(button()!.textContent).toBe(en['star.go']);
    await act(async () => { expect(await switchRealm(FIXTURE_REALM)).toBe(true); });
    let stars: number | null = null;
    await act(async () => { stars = await starsRead.now; });
    expect(stars).toBe(1000);
  }, 30_000);

  it('goes away once followed, and the focus moves to the page title', async () => {
    const user = userEvent.setup();
    // Another page the shell keeps loaded but hidden, first in the document: its title is never the one.
    const kept = document.createElement('div');
    kept.setAttribute('data-hub-page-hidden', '');
    kept.appendChild(Object.assign(document.createElement('h1'), { tabIndex: -1 })).setAttribute('data-hub-title', '');
    document.body.prepend(kept);
    await renderPage(page, { state: 'waiting', realm: 'all' });
    const star = await screen.findByRole('link', { name: named('1,000') });
    const title = star.closest('header')?.querySelector('h1');
    await user.click(star);
    await waitFor(() => expect(button()).toBeNull());
    expect(title).toBeTruthy();
    expect(document.activeElement).toBe(title);
    kept.remove();
    // Kept with the account's Home preference: it stays away on the next visit, until a sign-out in this browser.
    expect(parsePrefs({ starHidden: true }).starHidden).toBe(true);
  });

  for (const [state, title] of [['reviewDenied', 'setup.reviewDenied.title'], ['mailbox', 'setup.mailbox.title'], ['capacity', 'setup.capacity.title'], ['inviteFailed', 'setup.inviteFailed.fieldError'], ['checkRefused', 'setup.checkRefused.title']] as const)
    it(`never beside a refusal: ${state}`, async () => {
      await renderPage(page, { state, realm: 'all' });
      await waitFor(() => expect(document.body.textContent).toContain(en[title]));
      expect(button()).toBeNull();
      expect(starsRead.now).toBeNull();
    });

  for (const [state, title] of [['checkWaiting', 'setup.checkWaiting.title'], ['checkPassed', 'setup.checkPassed.title']] as const)
    it(`stands for an account that waits another way than on the list: ${state}`, async () => {
      await renderPage(page, { state, realm: 'all' });
      await waitFor(() => expect(button()).not.toBeNull());
      expect(document.body.textContent).toContain(en[title]);
    });

  for (const [state, title] of [['invite', 'setup.invite.redeem'], ['held', 'setup.held.title'], ['review', 'setup.review.title'], ['checkRequired', 'setup.checkRequired.title'], ['checkReview', 'setup.checkReview.title']] as const)
    it(`not while something is asked of the account, on hold or under review: ${state}`, async () => {
      const r = await renderPage(page, { state, realm: 'all' });
      await waitFor(() => expect(document.body.textContent).toContain(en[title]));
      await waitFor(() => expect(r.queryClient.isFetching()).toBe(0));
      expect(button()).toBeNull();
      expect(starsRead.now).toBeNull();
    });

  for (const refused of [false, true])
    it(refused ? 'not beside a refusal of a press here that still stands' : 'comes on the open page once the account is on the list', async () => {
      const user = userEvent.setup();
      let listed = false;
      const claim = reply(freeTierRoute, () => answers.ok({ data: listed ? { gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: true } : { gate_enabled: true, claim_blocked_reason: 'invite_required' } }));
      const r = await renderPage(page, { state: 'inviteTrouble', realm: 'all', rules: [claim] });
      const code = await screen.findByRole('textbox');
      if (refused) {
        await user.type(code, 'HOODY-TEST');
        await user.click(screen.getByRole('button', { name: en['setup.invite.redeem'] }));
        await waitFor(() => expect(r.queryClient.isMutating()).toBe(0));
      }
      expect(button()).toBeNull();
      listed = true;
      await act(async () => { await r.queryClient.refetchQueries(); });
      await waitFor(() => expect(document.body.textContent).toContain(en['setup.waiting.title']));
      if (refused) expect(button()).toBeNull();
      else await waitFor(() => expect(button()).not.toBeNull());
    });

  it('is not drawn once there is a computer', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('link', { name: en['intro.tour'] });
    expect(button()).toBeNull();
    expect(starsRead.now).toBeNull();
  });

  // The words of the waiting state stand on the page in these (billing says the rest), so the button's absence is the plan's.
  for (const [name, rule] of [['a plan past due', plans('past_due')], ['a plan with a change running', plans('active', 'op1')], ['a rented server on hold', rentals('hold')]] as const)
    it(`never for a paying account while it waits: ${name}`, async () => {
      await renderPage(page, { state: 'waiting', realm: 'all', rules: [rule] });
      await waitFor(() => expect(document.body.textContent).toContain(en['setup.waiting.title']));
      expect(button()).toBeNull();
      expect(starsRead.now).toBeNull();
    });

  it('never for a paying account that waits for its invitation', async () => {
    const r = await renderPage(page, { state: 'checkWaiting', realm: 'all', rules: [plans('past_due')] });
    await waitFor(() => expect(document.body.textContent).toContain(en['setup.checkWaiting.title']));
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0));
    expect(button()).toBeNull();
  });

  for (const [name, rule] of [['live', plans('active')],['being set up', plans('provisioning')], ['a rented server', rentals('active')]] as const)
    it(`never for a paying account: ${name}`, async () => {
      const r = await renderPage(page, { state: 'waiting', realm: 'all', rules: [rule] });
      await waitFor(() => expect(r.queryClient.isFetching()).toBe(0));
      expect(document.querySelector('h1')).not.toBeNull();
      expect(button()).toBeNull();
    });

  for (const [name, rule] of [['the plans', reply(subsListRoute, answers.refused(500, 'SERVER_ERROR'))], ['the orders', reply(commerce.commerceRoutes.reservationsRoute, answers.refused(500, 'SERVER_ERROR'))]] as const)
    it(`not while it is unknown whether the account pays: ${name} could not be read`, async () => {
      const r = await renderPage(page, { state: 'waiting', realm: 'all', rules: [rule] });
      await waitFor(() => expect(r.queryClient.isFetching()).toBe(0));
      expect(button()).toBeNull();
    });

  it('comes only with the answer about plans, never before it', async () => {
    let answered = false;
    await renderPage(page, { state: 'waiting', realm: 'all', rules: [reply(subsListRoute, () => { answered = true; return answers.slow({ data: [], total: 0, limit: 200, offset: 0 }, 400); })] });
    await waitFor(() => expect(answered).toBe(true));
    expect(button()).toBeNull();
    await waitFor(() => expect(button()).not.toBeNull());
  });

  it('not once the free server is the account\'s and its computer is being made', async () => {
    await renderPage(page, { state: 'provisioning', realm: 'all' });
    await waitFor(() => expect(document.querySelector('h1')).not.toBeNull());
    expect(button()).toBeNull();
  });

  // On the open page, without a reload: the next read of the state (a return to the tab does it) says something else.
  for (const [name, next] of [
    ['a plan is bought', (on: () => boolean) => reply(subsListRoute, () => planList(on() ? [planRow('active')] : []))],
    ['the server is there and being made', (on: () => boolean) => reply(freeTierRoute, () => answers.ok({ data: on() ? { claim_blocked_reason: 'already_claimed' } : { gate_enabled: true, claim_blocked_reason: 'pool_empty', free_server_waiting: true } }))],
  ] as const)
    for (const held of [true, false])
      it(`goes on the open page when ${name}${held ? '; the keyboard on it moves to the page title' : ', and leaves the focus where it is'}`, async () => {
        let changed = false;
        const r = await renderPage(page, { state: 'waiting', realm: 'all', rules: [next(() => changed)] });
        await waitFor(() => expect(button()).not.toBeNull());
        // The other place: outside the page, so it stays when the page changes.
        const other = document.body.appendChild(document.createElement('button'));
        act(() => (held ? (button() as HTMLElement) : other).focus());
        expect(document.activeElement).toBe(held ? button() : other);
        changed = true;
        await act(async () => { await r.queryClient.refetchQueries(); });
        await waitFor(() => expect(button()).toBeNull());
        const title = document.querySelector('h1[data-hub-title]');
        expect(title).not.toBeNull();
        expect(document.activeElement).toBe(held ? title : other);
        other.remove();
      });

  it('knows the waiting states and a real count', () => {
    for (const kind of ['checkWaiting', 'waiting', 'checkPassed'] as const) expect(calmSetup(kind)).toBe(true);
    for (const kind of ['invite', 'held', 'review', 'checkRequired', 'checkPhone', 'checkReview', 'capacity', 'unavailable', 'provisioning', 'paidSetup', 'owned'] as const) expect(calmSetup(kind)).toBe(false);
    expect(starsOf({ data: { github: 1000 } })).toBe(1000);
    for (const raw of [undefined, null, 'x', {}, { data: null }, { data: { github: null } }, { data: { github: '1000' } }, { data: { github: 0 } }, { data: { github: 1.5 } }, { data: { github: -3 } }])
      expect(starsOf(raw)).toBeNull();
  });

  it('starts its name with the words shown, and promises nothing for a star, in every language', () => {
    const files = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });
    expect(Object.keys(files).length).toBe(12);
    for (const [file, words] of Object.entries(files)) {
      const keys = Object.keys(words).filter((k) => k.startsWith('star.'));
      expect(keys.length, file).toBeGreaterThanOrEqual(3);
      for (const key of keys) {
        expect(words[key]!.startsWith(words['star.go']!), `${file} ${key}`).toBe(true);
        expect(words[key], `${file} ${key}`).not.toMatch(/[$€£¥]|\d/);
      }
    }
  });
});
