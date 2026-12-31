import { act, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { heldAttempts, holdAttempt, reply, type FixtureRequest, type FixtureRule } from '@core';
import { useSearchParam } from '@kit';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, CHANGE_STORE_KEY, readChanges, writeChanges, setChangeStoreAdapter } from '@core/change-store';
import { bump, identity, realm, resetCore, setIdentity, setRealm, startLoggingOut } from '@core/ctx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSupportView, requestLog, supportFixtures, supportRoutes, T_OPEN } from '../../support/fixtures.links';
import { links, putPrefill } from '../../support/links';
import lineup from '../lineup/strings.en.json';
// eslint-disable-next-line hub/page-boundaries -- Plans is drawn by this folder: its test mounts that page
import plansPage from '../../plans/page';
import page from '../page';
import billing from '../strings.en.json';
import strings from './strings.en.json';

const path = '/billing?view=servers';
const message = '16 cores, 64 GB RAM\nFrankfurt by Friday';
const share = strings['request.open'];
const field = 'Server requirements';
const subject = 'Custom server request';
const send = 'Send request';
const lock = 'support:create';
const writes = () => requestLog.filter((r) => r.route === 'create');
const button = (name: string) => screen.getByRole('button', { name });
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const states = supportFixtures.states;
const slow = { timeout: 10000 };

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  requestLog.length = 0;
});
afterEach(() => {
  resetCore();
  setChangeStoreAdapter(null);
  vi.useRealTimers();
});

async function open() {
  const opener = await screen.findByRole('button', { name: share }, slow);
  await userEvent.click(opener);
  const drawer = await screen.findByRole('dialog', { name: 'What kind of server do you need?' }, slow);
  const box = within(drawer).getByRole('textbox', { name: field });
  return { opener, drawer, box };
}

async function browse(fx: keyof typeof states = 'default', query = '', rules: readonly FixtureRule[] = []) {
  const result = await renderPage(page, { path: path + query, rules: [...rules, ...states[fx]] });
  return { ...result, ...await open() };
}

async function submit(box: HTMLElement, value = message) {
  type(box, value);
  await userEvent.click(button(send));
}

describe('where a server request is offered', () => {
  it.each(['', '&sort=from', '&cores=32..&price=..25'])('keeps one invitation and the normal catalogue controls %s', async (query) => {
    const { router } = await renderPage(page, { path: path + query });
    const list = await screen.findByRole('list', { name: lineup.table }, slow);
    expect(within(list).getByText(lineup['table.missing'])).toBeVisible();
    expect(screen.getAllByRole('button', { name: share })).toHaveLength(1);
    if (query.includes('cores')) {
      const nothing = screen.getByText(lineup['table.none']);
      expect(nothing).toBeVisible();
      expect(nothing).toAppearBefore(button(share));
      await userEvent.click(within(nothing).getByRole('button', { name: lineup['table.clear'] }));
      await waitFor(() => expect(router.state.location.search).not.toHaveProperty('cores'));
    }
    const machine = (await within(list).findAllByText(/Ryzen 9 5950X/))[0]!;
    expect(machine).toAppearBefore(button(share));
    expect(screen.getAllByRole('button', { name: share })).toHaveLength(1);
  });
  it('keeps the partial read warning and offers the prompt with usable listings', async () => {
    await renderPage(page, { path, state: 'servers-one-failed' });
    await screen.findByText(lineup['part.machines'], {}, slow);
    expect(button(share)).toBeVisible();
  });
  it('without any machine the one invitation stands under the shared servers', async () => {
    await renderPage(page, { path, state: 'servers-empty', rules: states.default });
    await screen.findByText(lineup.sold, { exact: false }, slow);
    expect(screen.queryByRole('list', { name: lineup.table })).toBeNull();
    expect(screen.getAllByRole('button', { name: share })).toHaveLength(1);
    const { drawer } = await open();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    expect(writes()).toHaveLength(0);
  });
  it.each(['u01', 'l01', 'o01'])('an opened machine (%s) carries no invitation of its own; the one at the end of the list stays', async (id) => {
    await renderPage(page, { path: `${path}&sel=${id}`, state: 'servers-many' });
    await screen.findByRole('list', { name: lineup.table }, slow);
    await waitFor(() => expect(document.getElementById(`row-machine:${id}`)).not.toBeNull(), slow);
    expect(within(document.getElementById(`row-machine:${id}`)!).queryByText(share)).toBeNull();
    expect(screen.getAllByRole('button', { name: share })).toHaveLength(1);
  });
  it('a link to a machine that is gone says so, and the invitation stays', async () => {
    await renderPage(page, { path: `${path}&sel=missing`, state: 'servers-many' });
    await screen.findByText(lineup['table.gone'], {}, slow);
    expect(screen.getAllByRole('button', { name: share })).toHaveLength(1);
  });
  it.each([
    ['servers-banned', billing['band.suspendedTitle']],
    ['servers-both-failed', lineup['part.machines.all']],
  ])('keeps %s free of invitations', async (state, expected) => {
    await renderPage(page, { path, state });
    await screen.findByText(expected, {}, slow);
    await screen.findByRole('button', { name: 'Get Plus' }, slow);
    expect(screen.queryByText(share)).toBeNull();
  });
  it('the window of orders, empty, carries no invitation', async () => {
    await renderPage(page, { path: `${path}&tab=reservations`, state: 'servers-res-empty' });
    const orders = await screen.findByRole('dialog', {}, slow);
    expect(within(orders).queryByText(share)).toBeNull();
  });
  it.each(['loading', 'token'])('offers nothing while %s and never reads Support limits', async (kind) => {
    const limits = vi.fn(() => ({ status: 500 }));
    await renderPage(page, {
      path, state: kind === 'loading' ? 'servers-loading' : 'servers-many',
      rules: [reply(supportRoutes.limits, limits), ...(kind === 'token' ? states.token : states.default)],
    });
    if (kind === 'loading') await screen.findByLabelText(lineup.loading, {}, slow);
    else await screen.findByRole('list', { name: lineup.table }, slow);
    expect(screen.queryByText(share)).toBeNull();
    expect(limits).not.toHaveBeenCalled();
  });
});

describe('the one-field drawer', () => {
  it('focuses a single multiline box, validates the buyer text and asks before discarding', async () => {
    const { opener, drawer, box } = await browse('default', '&country=DE');
    expect(within(drawer).getAllByRole('textbox')).toHaveLength(1);
    expect(drawer).toHaveTextContent("No commitment — we'll reply with availability and pricing.");
    expect(box.tagName).toBe('TEXTAREA');
    await waitFor(() => expect(box).toHaveFocus());
    expect(box).toHaveAttribute('rows', '4');
    expect(box).toHaveAccessibleDescription(/^0 of 4,000/);
    type(box, 'a');
    expect(box).toHaveAccessibleDescription(/^1 of 4,000/);
    type(box, '  🚀a  ');
    expect(box).toHaveAccessibleDescription(/^2 of 4,000/);
    for (const text of ['', '   ', '\u200b', 'x'.repeat(2001), 'x\n'.repeat(199)]) {
      type(box, text);
      expect(isOff(button(send))).toBe(true);
      fireEvent.click(button(send));
    }
    expect(box).toHaveValue('x\n'.repeat(199));
    await userEvent.click(button('Cancel'));
    await userEvent.click(button('Discard'));
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
    expect(writes()).toHaveLength(0);
  });
  it.each([
    ['&country=DE', 'Browsing: Germany (DE)'],
    ['&country=FR', 'Browsing: France (FR)'],
    ['&country=ZZ', ''],
    ['', ''],
  ])('sends exactly four fields and links to the returned ticket %s', async (query, note) => {
    const { drawer, box, router } = await browse('default', query);
    if (note) expect(drawer).toHaveTextContent(note);
    else expect(drawer).not.toHaveTextContent('Browsing:');
    await submit(box, '  ' + message + '  ');
    expect(await screen.findByRole('dialog', { name: 'Request sent' })).toBe(drawer);
    expect(writes().map((r) => r.body)).toEqual([{
      category: 'sales', subject, client_key: expect.stringMatching(/^.{8,64}$/),
      body: note ? message + '\n\n' + note : message,
    }]);
    expect(within(drawer).queryByRole('textbox')).toBeNull();
    expect(button('Done')).toBeVisible();
    await userEvent.click(screen.getByRole('link', { name: 'View ticket' }));
    await waitFor(() => expect(router.state.location.href).toMatch(/^\/support\?sel=[a-f0-9]{24}$/));
  });
  it('holds the country at open even if the filter changes before Send', async () => {
    const { box, router } = await browse('default', '&country=DE');
    await act(async () => { await router.navigate({ href: path + '&win=server-request&country=US' } as never); });
    await submit(box);
    await screen.findByText('Request sent');
    expect(writes()[0]?.body).toMatchObject({ body: message + '\n\nBrowsing: Germany (DE)' });
  });
  it.each(['signout', 'account', 'generation', 'suspension'])('drops the draft when the context changes (%s)', async (change) => {
    const { box } = await browse();
    type(box, message);
    act(() => {
      if (change === 'signout') startLoggingOut();
      else if (change === 'suspension') setIdentity({ ...identity()!, banned: true });
      else if (change === 'account') setIdentity({ id: 'other', banned: false });
      else bump('switch');
    });
    await waitFor(() => expect(box).not.toBeInTheDocument());
    if (change === 'account' || change === 'generation') {
      const reopened = await open();
      expect(reopened.box).toHaveValue('');
      expect(reopened.box).not.toHaveAttribute('readonly');
    }
    expect(writes()).toHaveLength(0);
  });
  it('leaves a held request locked without exposing its input in another realm, and shows it again back in its own', async () => {
    const { box } = await browse('sendUnknown');
    const own = realm();
    await submit(box);
    await screen.findByText(/Your message may have been sent/);
    const held = heldAttempts(lock)[0]!;
    act(() => { setRealm('b'.repeat(24)); bump('switch'); });
    await waitFor(() => expect(box).not.toBeInTheDocument());
    const reopened = await open();
    expect(reopened.box).toHaveValue('');
    expect(reopened.box).toHaveAttribute('readonly');
    expect(screen.getByRole('link', { name: 'Open Support' })).toBeVisible();
    act(() => { setRealm(own); bump('switch'); });
    await waitFor(() => expect(reopened.box).not.toBeInTheDocument());
    const back = await open();
    expect(back.box).toHaveValue(message);
    expect(back.box).toHaveAttribute('readonly');
    expect(screen.getByText(/Your message may have been sent/)).toBeVisible();
    expect(heldAttempts(lock)[0]?.id).toBe(held.id);
    expect(writes()).toHaveLength(1);
  });
  it('asks before Open Support drops a written message, and releases no other hold', async () => {
    const { box, router } = await browse();
    const before = router.state.location.href;
    type(box, message);
    await act(async () => {
      const got = await holdAttempt(lock, { by: lock, meta: { category: 'servers', ticket: null } });
      if (!got.ok) throw new Error(got.code);
      got.hold.sent();
    });
    const link = await screen.findByRole('link', { name: 'Open Support' });
    expect(box).toHaveAttribute('readonly');
    expect(screen.queryByText('Stop tracking')).toBeNull();
    await userEvent.click(link);
    await screen.findByText('Discard changes?');
    expect(router.state.location.href).toBe(before);
    expect(box).toHaveValue(message);
    await userEvent.click(button('Discard'));
    await waitFor(() => expect(router.state.location.href).toBe(links.newTicket));
    expect(heldAttempts(lock)).toHaveLength(1);
    expect(writes()).toHaveLength(0);
  });
  it.each([
    ['another part of Billing', '/billing'],
    ['the reservations', path + '&tab=reservations'],
    ['an opened server', path + '&sel=l01'],
  ])('a written message: %s asks first and Keep editing keeps it; nothing written goes at once', async (_what, href) => {
    const { box, router } = await browse();
    // A held step ends only with the answer, so it is never waited for.
    const go = () => act(async () => {
      void router.navigate({ href } as never);
      await new Promise((done) => setTimeout(done, 50));
    });
    type(box, message);
    await go();
    await screen.findByText('Discard changes?');
    await userEvent.click(button('Keep editing'));
    await waitFor(() => expect(screen.queryByText('Discard changes?')).toBeNull());
    expect(box).toHaveValue(message);
    type(box, '');
    await go();
    await waitFor(() => expect(box).not.toBeInTheDocument());
    expect(screen.queryByText('Discard changes?')).toBeNull();
    expect(writes()).toHaveLength(0);
  });
});

describe('late answers under the shared create lock', () => {
  // All of it on the page Plans, at its own address: a request on its way holds every step to another page, and the old
  // address (`path`) is Billing's.
  const plans = '/plans';
  // renderPage boots a fresh account context on each call. Switch real views within one test router
  // so the answer survives, just as it does on a trip from Billing to New ticket and back.
  const load = async () => {
    const { default: Plans } = await plansPage.load();
    const { default: Support } = await loadSupportView();
    return {
      default: function View() {
        const [newTicket] = useSearchParam('new');
        return newTicket ? <Support /> : <Plans />;
      },
    };
  };

  async function delayCreate(fx: 'default' | 'quotaReached') {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const rules = states[fx].map((rule) => {
      const respond = rule.answer;
      if (rule.route !== supportRoutes.create || typeof respond !== 'function') return rule;
      return {
        ...rule,
        answer: async (req: FixtureRequest) => {
          const result = await respond(req);
          await pending;
          return result;
        },
      };
    });
    const { router } = await renderPage({ ...plansPage, load }, { path: plans + '?country=DE', rules });
    const go = (href: string) => act(async () => { await router.navigate({ href } as never); });
    const answer = async () => {
      expect(heldAttempts(lock)).toHaveLength(1);
      await act(async () => { finish(); });
      await waitFor(() => expect(heldAttempts(lock)).toHaveLength(0));
    };
    return { go, answer };
  }

  it.each(['default', 'quotaReached'] as const)('only Bare metal takes its answer on remount (%s)', async (fx) => {
    const { go, answer } = await delayCreate(fx);
    const { box } = await open();
    await submit(box, '  ' + message + '  ');
    await waitFor(() => expect(writes()).toHaveLength(1));
    await go(plans + '?sel=l01');
    await waitFor(() => expect(box).not.toBeInTheDocument());
    await answer();

    await go(plans + '?new=1');
    const ordinary = await screen.findByRole('textbox', { name: 'Subject' }, slow);
    expect(ordinary).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('');
    expect(screen.queryByText(/most new tickets allowed today/)).toBeNull();
    await go(plans);
    await userEvent.click(await screen.findByRole('button', { name: share }, slow));
    if (fx === 'default') {
      await screen.findByRole('dialog', { name: 'Request sent' });
      expect(screen.getByRole('link', { name: 'View ticket' })).toBeVisible();
      await userEvent.click(button('Done'));
      expect((await open()).box).toHaveValue('');
    } else {
      await screen.findByText(/most new tickets allowed today/);
      expect(screen.getByRole('textbox', { name: field })).toHaveValue('  ' + message + '  ');
      expect(screen.getByText('Browsing: Germany (DE)')).toBeVisible();
    }
    expect(writes()).toHaveLength(1);
  });

  it('restores the original message while a remounted drawer waits for its confirmation', async () => {
    const { go, answer } = await delayCreate('default');
    const { box } = await open();
    await submit(box);
    await waitFor(() => expect(writes()).toHaveLength(1));
    await go(plans + '?sel=l01');
    await waitFor(() => expect(box).not.toBeInTheDocument());
    await go(plans);
    const reopened = await open();
    expect(reopened.box).toHaveValue(message);
    expect(reopened.box).toHaveAttribute('readonly');
    await answer();
    await screen.findByRole('dialog', { name: 'Request sent' });
    expect(writes()).toHaveLength(1);
  });

  it('leaves a late New ticket refusal for New ticket even with the same subject and category', async () => {
    const { go, answer } = await delayCreate('quotaReached');
    putPrefill({ category: 'sales', subject, body: message });
    await go(plans + '?new=1');
    await userEvent.click(await screen.findByRole('button', { name: 'Send ticket' }, slow));
    await waitFor(() => expect(writes()).toHaveLength(1));
    await go(plans);
    await screen.findByRole('button', { name: share }, slow);
    await answer();
    const { box } = await open();
    expect(box).toHaveValue('');
    expect(screen.queryByText(/most new tickets allowed today/)).toBeNull();
    await userEvent.click(button('Cancel'));
    await go(plans + '?new=1');
    await screen.findByText(/most new tickets allowed today/);
    expect(screen.getByRole('textbox', { name: 'Subject' })).toHaveValue(subject);
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue(message);
    expect(writes()).toHaveLength(1);
  });
});

describe('Support outcomes in Bare metal', () => {
  it('shows current Support limits only near the cap and lets the API decide', async () => {
    const { box } = await browse('nearLimit');
    await screen.findByText(/Near your limits: 4 of 5 open/);
    await submit(box);
    await screen.findByText('Request sent');
    expect(writes()).toHaveLength(1);
  });
  it('guards a slow write from a second press and closes with Done', async () => {
    const { box, drawer } = await browse('sendSlow');
    type(box, message);
    const primary = button(send);
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(primary);
      fireEvent.click(primary);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(writes()).toHaveLength(1);
    expect(box).toHaveAttribute('readonly');
    expect(primary).toHaveTextContent(send);
    expect(screen.queryByText('Stop tracking')).toBeNull();
    fireEvent.keyDown(drawer, { key: 'Escape' });
    expect(drawer).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(6100));
    vi.useRealTimers();
    await userEvent.click(await screen.findByRole('button', { name: 'Done' }));
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    expect((await open()).box).toHaveValue('');
    expect(writes()).toHaveLength(1);
  });
  it('keeps the editable text if Support cannot store a hold and never posts', async () => {
    const { box } = await browse();
    setChangeStoreAdapter({ read: () => null, write: () => false });
    await submit(box);
    await screen.findByText(/couldn't keep track of the message/);
    expect(writes()).toHaveLength(0);
    expect(box).toHaveValue(message);
    expect(box).not.toHaveAttribute('readonly');
  });
  it.each([
    [400, 'SUPPORT_FIELD_INVALID', /Something in this form/],
    [401, 'UNAUTHORIZED', /Support needs your own account sign-in/],
    [403, 'SUPPORT_NOT_FOR_ACCOUNT', /Support tickets are for member accounts/],
    [403, 'INSUFFICIENT_PERMISSIONS', /Support needs your own account\. Sign in/],
    [409, 'SUPPORT_IDEMPOTENCY_CONFLICT', /This send clashed/],
    [429, 'RATE_LIMIT_EXCEEDED', /Too many requests\. Wait/],
    [503, 'SUPPORT_UNAVAILABLE', /Support can't take messages/],
  ] as const)('explains %s %s without echoing API messages', async (status, error, words) => {
    const { box, drawer } = await browse('default', '', [
      reply(supportRoutes.create, { status, body: { statusCode: status, error, message: 'internal response' } }),
    ]);
    await submit(box);
    await screen.findByText(words);
    expect(drawer).not.toHaveTextContent('internal response');
    expect(box).toHaveValue(message);
    expect(box).not.toHaveAttribute('readonly');
    expect(isOff(button(send))).toBe(false);
  });
  it('shows a text refusal against the field and clears it on edit', async () => {
    const { box } = await browse('textInvalid');
    await submit(box);
    await waitFor(() => expect(box).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getAllByText(/hidden character at character 12/)).toHaveLength(1);
    expect(box).toHaveValue(message);
    expect(box).toHaveFocus();
    type(box, '64 GB RAM');
    expect(box).not.toHaveAttribute('aria-invalid', 'true');
  });
  it.each([
    ['quotaReached', /most new tickets allowed today/],
    ['busy', /Support is taking no new messages/],
  ] as const)('keeps Send off on %s even after editing', async (state, words) => {
    const { box } = await browse(state);
    await submit(box);
    await screen.findByText(words);
    type(box, '64 GB RAM');
    expect(isOff(button(send))).toBe(true);
    expect(writes()).toHaveLength(1);
  });
  it('honours Retry-After, never sending again when the wait ends', async () => {
    const refused = vi.fn(() => ({
      status: 429, headers: { 'retry-after': '5' },
      body: { statusCode: 429, error: 'RATE_LIMIT_EXCEEDED', message: 'refused' },
    }));
    const { box } = await browse('default', '', [reply(supportRoutes.create, refused)]);
    type(box, message);
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(button(send));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.getByText(/Too many requests. Try again in/)).toBeVisible();
    expect(isOff(button(send))).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(isOff(button(send))).toBe(false);
    expect(heldAttempts(lock)).toHaveLength(0);
    expect(refused).toHaveBeenCalledTimes(1);
  });
  it('opens the earlier ticket on a duplicate without a discard prompt', async () => {
    const { box, router } = await browse('duplicate');
    await submit(box);
    await userEvent.click(await screen.findByRole('link', { name: 'View ticket' }));
    await waitFor(() => expect(router.state.location.href).toBe(links.ticket(String(T_OPEN.id))));
    expect(screen.queryByText('Discard changes?')).toBeNull();
    expect(writes()).toHaveLength(1);
  });
  it('clears the duplicate wait only on change', async () => {
    const { box } = await browse('duplicate');
    await submit(box);
    await screen.findByText(/You already sent this.*42 seconds/);
    expect(screen.queryByText('Request sent')).toBeNull();
    expect(isOff(button(send))).toBe(true);
    expect(box).toHaveValue(message);
    type(box, '32 cores');
    expect(screen.queryByText(/You already sent/)).toBeNull();
    expect(isOff(button(send))).toBe(false);
    expect(writes()).toHaveLength(1);
  });
  it.each(['sendUnknownApplied', 'sendUnknown'] as const)('reopens a held draft, checks by reading and releases only after warning (%s)', async (fx) => {
    const { box, drawer } = await browse(fx, '&country=DE');
    await submit(box);
    await screen.findByText(/Your message may have been sent/);
    const held = heldAttempts(lock)[0]!;
    expect(held).toBeDefined();
    expect(JSON.stringify(readChanges())).not.toContain('Frankfurt');
    expect(box).toHaveAttribute('readonly');
    expect(drawer.querySelector('[data-outcome="failed"]')).toBeNull();
    await userEvent.click(button('Cancel'));
    const reopened = await open();
    expect(reopened.box).toHaveValue(message);
    expect(reopened.box).toHaveAccessibleDescription(new RegExp('^' + message.length + ' of 4,000'));
    expect(reopened.box).toHaveAttribute('readonly');
    expect(reopened.drawer).toHaveTextContent('Browsing: Germany (DE)');
    const start = requestLog.length;
    await userEvent.click(button('Check again'));
    if (fx === 'sendUnknownApplied') {
      await screen.findByText(/A message like this one/);
      expect(screen.getByRole('link', { name: 'Open it' })).toBeVisible();
    } else {
      await screen.findByText(/Not found \(checked/);
    }
    const checks = requestLog.slice(start).map((r) => r.route);
    expect(checks).toContain('list');
    expect(checks.every((route) => route === 'list' || route === 'get')).toBe(true);
    if (fx === 'sendUnknownApplied') expect(checks).toContain('get');
    expect(heldAttempts(lock)[0]?.id).toBe(held.id);
    await userEvent.click(button('Stop tracking'));
    expect(reopened.box).toHaveAttribute('readonly');
    await userEvent.click(await screen.findByRole('button', { name: 'Stop tracking anyway' }));
    await waitFor(() => expect(reopened.box).not.toHaveAttribute('readonly'));
    expect(reopened.box).toHaveValue(message);
    expect(heldAttempts(lock)).toHaveLength(0);
    expect(writes()).toHaveLength(1);
  });
  it('keeps the same hold and locked text when Check again cannot read', async () => {
    const { box } = await browse('sendUnknown', '', [
      reply(supportRoutes.list, { status: 503, body: { error: 'SUPPORT_UNAVAILABLE' } }),
    ]);
    await submit(box);
    await screen.findByText(/Your message may have been sent/);
    const held = heldAttempts(lock)[0]!;
    await userEvent.click(button('Check again'));
    await screen.findByText(/Couldn't read your tickets/);
    expect(heldAttempts(lock).map((h) => h.id)).toEqual([held.id]);
    expect(box).toHaveValue(message);
    expect(box).toHaveAttribute('readonly');
    expect(writes()).toHaveLength(1);
  });
  it('abandons the stop question when another tab replaces the hold', async () => {
    const { box } = await browse('sendUnknown');
    await submit(box);
    await screen.findByText(/Your message may have been sent/);
    await userEvent.click(button('Stop tracking'));
    await screen.findByRole('alertdialog');
    const held = heldAttempts(lock)[0]!;
    const replacement = held.id.slice(0, held.id.lastIndexOf('\u0000') + 1) + 'later';
    act(() => {
      writeChanges((readChanges() ?? []).map((r) => r.id === held.id ? { ...r, id: replacement } : r));
      window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY }));
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(heldAttempts(lock).map((h) => h.id)).toEqual([replacement]);
    expect(screen.getByRole('link', { name: 'Open Support' })).toBeVisible();
    expect(writes()).toHaveLength(1);
  });
  it('leaves an unreadable success unconfirmed', async () => {
    const { box } = await browse('default', '', [reply(supportRoutes.create, { status: 201, body: { statusCode: 201, data: {} } })]);
    await submit(box);
    await screen.findByText(/Your message may have been sent/);
    expect(box).toHaveAttribute('readonly');
    expect(heldAttempts(lock)).toHaveLength(1);
    expect(screen.queryByText('Request sent')).toBeNull();
  });
});

describe('an older API without the sales category', () => {
  /** Its create refuses `sales` for the category (400 SUPPORT_FIELD_INVALID, nothing stored, `refusal` as data) and
   *  answers every other create as the state `fx` does; every create is in the request log. */
  function olderApi(fx: keyof typeof states, refusal: Record<string, unknown> = { field: 'category' }): FixtureRule[] {
    let n = 0;
    return states[fx].map((rule) => {
      const respond = rule.answer;
      if (rule.route !== supportRoutes.create || typeof respond !== 'function') return rule;
      return {
        ...rule,
        answer: (req: FixtureRequest) => {
          if ((req.body as { category?: unknown } | null)?.category !== 'sales') return respond({ ...req, n: ++n });
          requestLog.push({ route: 'create', path: req.path, query: { ...req.query }, body: req.body });
          return { status: 400, body: { statusCode: 400, error: 'SUPPORT_FIELD_INVALID', message: 'refused', data: refusal } };
        },
      };
    });
  }
  async function browseOlder(fx: keyof typeof states, refusal?: Record<string, unknown>) {
    const result = await renderPage(page, { path: path + '&country=DE', rules: olderApi(fx, refusal) });
    return { ...result, ...await open() };
  }
  const sentBodies = () => writes().map((r) => r.body as Record<string, unknown>);

  it('sends the request once more as servers, with the same key and the same body, and confirms one ticket', async () => {
    const { box, drawer, router } = await browseOlder('default');
    await submit(box, '  ' + message + '  ');
    expect(await screen.findByRole('dialog', { name: 'Request sent' })).toBe(drawer);
    const body = message + '\n\nBrowsing: Germany (DE)';
    expect(sentBodies()).toEqual([
      { category: 'sales', subject, body, client_key: expect.stringMatching(/^.{8,64}$/) },
      { category: 'servers', subject, body, client_key: sentBodies()[0]!.client_key },
    ]);
    expect(heldAttempts(lock)).toHaveLength(0);
    await userEvent.click(screen.getByRole('link', { name: 'View ticket' }));
    await waitFor(() => expect(router.state.location.href).toMatch(/^\/support\?sel=[a-f0-9]{24}$/));
    expect(writes()).toHaveLength(2);
  });

  it('a lost answer to the fallback is held; Check again finds it saved as servers and sends nothing', async () => {
    const { box } = await browseOlder('sendUnknownApplied');
    await submit(box);
    await screen.findByText(/Your message may have been sent/);
    expect(sentBodies().map((b) => b.category)).toEqual(['sales', 'servers']);
    const held = heldAttempts(lock)[0]!;
    const start = requestLog.length;
    await userEvent.click(button('Check again'));
    await screen.findByText(/A message like this one/);
    expect(requestLog.slice(start).every((r) => r.route === 'list' || r.route === 'get')).toBe(true);
    expect(heldAttempts(lock).map((h) => h.id)).toEqual([held.id]);
    expect(box).toHaveAttribute('readonly');
    expect(writes()).toHaveLength(2);
  });

  it('a lost answer to the sales send itself is never sent again', async () => {
    const { box } = await browse('sendUnknown');
    await submit(box);
    await screen.findByText(/Your message may have been sent/);
    expect(sentBodies().map((b) => b.category)).toEqual(['sales']);
    expect(heldAttempts(lock)).toHaveLength(1);
  });

  it('a refusal of another field is said once, with the text kept, and never sent again', async () => {
    const { box } = await browseOlder('default', { field: 'body' });
    await submit(box);
    await waitFor(() => expect(heldAttempts(lock)).toHaveLength(0));
    await waitFor(() => expect(isOff(button(send))).toBe(false));
    expect(screen.queryByText('Request sent')).toBeNull();
    expect(box).toHaveValue(message);
    expect(sentBodies().map((b) => b.category)).toEqual(['sales']);
  });
});
