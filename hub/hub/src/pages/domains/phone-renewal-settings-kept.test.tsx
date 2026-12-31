// Vitest: what a person has is not changed or taken away behind them. A saved phone keeps its own calling code when the
// address moves to another country. A renewal without an answer on an expired domain is not called "under way": Renew now
// stays and sends the same renewal again, and past the window no closed word is said over it. The renewal settings rest
// from the press on Save to its answer, so nothing changed in between is shown and not saved, and no read holds the save up.
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

// Each case draws a drawer and reads the domain again: over the default budget on a loaded host.
vi.setConfig({ testTimeout: 60_000 });

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const WAIT = { timeout: 20_000 };
const iso = (ms: number) => new Date(ms).toISOString();
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const say = (key: keyof typeof strings, vars: Record<string, string> = {}) => strings[key].replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
const NAME = 'ada.dev';

/** ada.dev as the API sends it. */
const view = (o: Record<string, unknown> = {}, renewal: Record<string, unknown> = {}) => ({
  id: 'd0000000000000000000a001', name: NAME, tld: 'dev', https_only: true, status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', country: 'CA' },
  created_at: iso(Date.now() - 400 * DAY), registered_at: iso(Date.now() - 400 * DAY), expires_at: iso(Date.now() + 65 * DAY), transfer_lock: true,
  nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: {
    auto_renew: true, renew_lead_days: 35, renews_at: iso(Date.now() + 30 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1,
    min_years: 1, max_years: 10, grace_days: 30, grace_renewal_online: true, ...renewal,
  },
  dns: { zone_version: 3, etag: 'zone:v3', publish_status: 'published', published_at: iso(Date.now() - DAY) }, point: null, mail: null,
  ...o,
});

describe('a phone and the address\'s country', () => {
  const pickCountry = async (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, code: string) => {
    await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['contact.f.country']) }));
    await user.type(await screen.findByRole('combobox', { name: /^Search:/ }), code);
    await user.click(await screen.findByRole('option', { name: new RegExp(`\\(${code}\\)`) }));
  };
  const dials = (dialog: HTMLElement, code: string) => within(dialog).getAllByRole('button').filter((b) => new RegExp(`\\${code}(?!\\d)`).test(b.textContent ?? ''));

  it('a saved +1 number stays +1 when the address moves to the United Kingdom: only the country is sent', async () => {
    const bodies: unknown[] = [];
    const rules = [reply(routes.contactSet, (req: FixtureRequest) => { bodies.push(req.body); return ok({}); })];
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001', rules });
    const dialog = await screen.findByRole('dialog', { name: say('contact.editTitle', { label: 'Personal' }) }, WAIT);
    const user = userEvent.setup();
    expect(dials(dialog, '+1').length).toBeGreaterThan(0);
    await pickCountry(user, dialog, 'GB');
    expect(dials(dialog, '+1').length).toBeGreaterThan(0);
    expect(dials(dialog, '+44')).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: strings['contact.save'] }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(JSON.stringify(bodies[0])).toContain('"GB"');
    expect(JSON.stringify(bodies[0])).not.toContain('phone');
  });

  it('a new number typed without a code still follows the address\'s country (control)', async () => {
    await renderPage(page, { path: '/domains/contacts?contact=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['contact.addTitle'] }, WAIT);
    const user = userEvent.setup();
    await pickCountry(user, dialog, 'CA');
    await user.type(within(dialog).getByLabelText(strings['contact.f.phone']), '4165550123');
    expect(dials(dialog, '+1').length).toBeGreaterThan(0);
    await pickCountry(user, dialog, 'GB');
    await waitFor(() => expect(dials(dialog, '+44').length).toBeGreaterThan(0));
  });

  it('at the checkout, a new owner\'s number typed without a code still follows the address after a saved owner was picked and left again', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com' });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, WAIT);
    const user = userEvent.setup();
    const owner = async (option: RegExp) => {
      await user.click(await within(dialog).findByRole('button', { name: new RegExp(strings['buy.owner.label']) }, WAIT));
      await user.click(await screen.findByRole('option', { name: option }, WAIT));
    };
    const phone = () => within(dialog).queryByLabelText(strings['contact.f.phone']) as HTMLInputElement | null;
    const someoneNew = new RegExp(`^${strings['buy.owner.new']}`);
    await owner(someoneNew);
    await waitFor(() => expect(phone()).not.toBeNull(), WAIT);
    await pickCountry(user, dialog, 'CA');
    await user.type(phone()!, '4165550123');
    await owner(/^Personal/);
    await waitFor(() => expect(phone()).toBeNull(), WAIT);
    await owner(someoneNew);
    await waitFor(() => expect(phone()?.value).toBe('4165550123'), WAIT);
    expect(dials(dialog, '+1').length).toBeGreaterThan(0);
    await pickCountry(user, dialog, 'GB');
    await waitFor(() => expect(dials(dialog, '+44').length).toBeGreaterThan(0), WAIT);
    expect(dials(dialog, '+1')).toEqual([]);
  });

  it('at the checkout, a code typed by hand stays after a saved owner was picked and left again, also when it is the address\'s own', async () => {
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com' });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, WAIT);
    const user = userEvent.setup();
    const owner = async (option: RegExp) => {
      await user.click(await within(dialog).findByRole('button', { name: new RegExp(strings['buy.owner.label']) }, WAIT));
      await user.click(await screen.findByRole('option', { name: option }, WAIT));
    };
    const phone = () => within(dialog).queryByLabelText(strings['contact.f.phone']) as HTMLInputElement | null;
    const someoneNew = new RegExp(`^${strings['buy.owner.new']}`);
    await owner(someoneNew);
    await waitFor(() => expect(phone()).not.toBeNull(), WAIT);
    await pickCountry(user, dialog, 'CA');
    await user.type(phone()!, '+1 4165550123');
    // Twice: the choice is kept each time the fields are drawn anew.
    for (let i = 0; i < 2; i += 1) {
      await owner(/^Personal/);
      await waitFor(() => expect(phone()).toBeNull(), WAIT);
      await owner(someoneNew);
      await waitFor(() => expect(phone()?.value).toBe('4165550123'), WAIT);
    }
    await pickCountry(user, dialog, 'GB');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: new RegExp(strings['contact.f.country']) }).textContent).toContain('United Kingdom'), WAIT);
    expect(dials(dialog, '+44')).toEqual([]);
    expect(dials(dialog, '+1').length).toBeGreaterThan(0);
  });

  it('a number typed with its own code goes on showing that code when the address moves', async () => {
    await renderPage(page, { path: '/domains/contacts?contact=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['contact.addTitle'] }, WAIT);
    const user = userEvent.setup();
    await pickCountry(user, dialog, 'CA');
    await user.type(within(dialog).getByLabelText(strings['contact.f.phone']), '+1 4165550123');
    await pickCountry(user, dialog, 'GB');
    expect(dials(dialog, '+1').length).toBeGreaterThan(0);
    expect(dials(dialog, '+44')).toEqual([]);
  });
});

describe('a renewal without an answer on an expired domain', () => {
  const RENEW = say('renew.title', { name: NAME });
  const HELD = say('held.renew', { name: NAME });
  /** Once the window has closed: said once, and no longer with "send the same renewal again", which can't be done. */
  const saidOnce = () => {
    expect(screen.queryByText(HELD)).toBeNull();
    expect(screen.getAllByText(say('held.renewClosed', { name: NAME }))).toHaveLength(1);
  };
  const expired = () => view({ status: 'expired', expires_at: iso(Date.now() - 2 * DAY) }, { auto_renew: false, will_renew: false, renews_at: null, wallet_coverage: null, grace_ends_at: iso(Date.now() + 28 * DAY) });
  /** Sends the renewal, whose answer is lost, and closes the drawer. */
  async function unanswered() {
    const now = { dom: expired() as Record<string, unknown> };
    const sent: unknown[] = [];
    const r = await renderPage(page, {
      path: `/domains/${NAME}?renewal=now`,
      rules: [
        reply(routes.domain, () => ok(now.dom)),
        reply(routes.quote, () => ok({
          name: NAME, action: 'renew', years: 1, total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD', new_expires_at: iso(Date.now() + 363 * DAY), grace: true, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
        })),
        reply(routes.renew, (req: FixtureRequest) => { sent.push(req.body); return answers.pending5xx(502); }),
      ],
    });
    const dialog = await screen.findByRole('dialog', { name: RENEW }, WAIT);
    const user = userEvent.setup();
    const go = await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, WAIT);
    await waitFor(() => expect(go).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
    await user.click(go);
    await within(dialog).findByText(HELD, undefined, WAIT);
    await act(async () => { await r.router.navigate({ href: `/domains/${NAME}` } as never); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: RENEW })).toBeNull(), WAIT);
    return { now, user, r, sent };
  }

  it('in its grace period: not "under way"; Renew now is there and sends the very same renewal again', async () => {
    const { user, sent } = await unanswered();
    expect(screen.getByText(HELD)).toBeTruthy();
    expect(screen.queryByText(say('renew.underwayBand', { name: NAME }))).toBeNull();
    await user.click(screen.getByRole('button', { name: strings['renew.expiredAction'] }));
    const again = await screen.findByRole('dialog', { name: RENEW }, WAIT);
    const press = await within(again).findByRole('button', { name: strings['renew.again'] }, WAIT);
    // The held renewal's own term stands in its facts; "renews for one year" is not said over it.
    expect(within(again).queryByText(strings['renew.subtitleGrace'])).toBeNull();
    await user.click(press);
    const ask = await screen.findByRole('alertdialog', { name: say('renew.againTitle', { name: NAME }) }, WAIT);
    await user.click(within(ask).getByRole('button', { name: strings['buy.againGo'] }));
    await waitFor(() => expect(sent).toHaveLength(2), WAIT);
    // The same key, years, expiry and highest charge: Hoody takes it as the same order, never a second one.
    expect(sent[0]).toMatchObject({ years: 1, max_charge_cents: 1699, idempotency_key: expect.any(String), expected_expires_at: expect.any(String) });
    expect(sent[1]).toEqual(sent[0]);
  });

  it('the window closes meanwhile: said once, with Check again, and neither "under way" nor "can no longer be renewed"', async () => {
    const { now } = await unanswered();
    now.dom = view({ status: 'expired', expires_at: iso(Date.now() - 31 * DAY) }, { auto_renew: false, will_renew: false, renews_at: null, charge_cents: null, wallet_coverage: null, grace_ends_at: iso(Date.now() - DAY) });
    await act(() => invalidate(['domain']));
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['renew.expiredAction'] })).toBeNull(), WAIT);
    saidOnce();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
    expect(screen.queryByText(say('renew.underwayBand', { name: NAME }))).toBeNull();
    expect(screen.queryByText(say('domain.closedBand', { name: NAME }))).toBeNull();
  });

  it('in redemption, where the page has no Renewal section: the page\'s own band says it, with Check again', async () => {
    const { now } = await unanswered();
    now.dom = view({ status: 'redemption', expires_at: iso(Date.now() - 35 * DAY) }, { auto_renew: false, will_renew: false, renews_at: null, charge_cents: null, wallet_coverage: null, grace_ends_at: iso(Date.now() - 5 * DAY) });
    await act(() => invalidate(['domain']));
    await waitFor(() => expect(screen.queryByText(strings['ov.renewal'])).toBeNull(), WAIT);
    saidOnce();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
    expect(screen.queryByText(say('renew.underwayBand', { name: NAME }))).toBeNull();
    expect(screen.queryByText(say('domain.closedBand', { name: NAME }))).toBeNull();
  });

  it('past the window on another tab, where the Renewal section does not show: the page\'s own band says it, once; back on the Overview it is the section\'s again', async () => {
    const { now, r } = await unanswered();
    now.dom = view({ status: 'expired', expires_at: iso(Date.now() - 31 * DAY) }, { auto_renew: false, will_renew: false, renews_at: null, charge_cents: null, wallet_coverage: null, grace_ends_at: iso(Date.now() - DAY) });
    await act(() => invalidate(['domain']));
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['renew.expiredAction'] })).toBeNull(), WAIT);
    await act(async () => { await r.router.navigate({ href: `/domains/${NAME}?tab=dns` } as never); });
    await waitFor(() => expect(screen.getByRole('tab', { name: strings['tab.dns'] })).toHaveAttribute('aria-selected', 'true'), WAIT);
    await waitFor(saidOnce, WAIT);
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
    await act(async () => { await r.router.navigate({ href: `/domains/${NAME}` } as never); });
    await waitFor(() => expect(screen.getByRole('tab', { name: strings['tab.overview'] })).toHaveAttribute('aria-selected', 'true'), WAIT);
    await waitFor(saidOnce, WAIT);
  });

  it('pending delete: the page\'s own band says it, with Check again', async () => {
    const { now } = await unanswered();
    now.dom = view({ status: 'pending_delete', expires_at: iso(Date.now() - 65 * DAY) }, { auto_renew: false, will_renew: false, renews_at: null, charge_cents: null, wallet_coverage: null, grace_ends_at: iso(Date.now() - 35 * DAY) });
    await act(() => invalidate(['domain']));
    await waitFor(() => expect(screen.queryByText(strings['ov.renewal'])).toBeNull(), WAIT);
    saidOnce();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });
});

describe('the renewal settings while they are saved', () => {
  it('the save goes out while a read of the domain gets no answer; the days and the switch rest until the save\'s own answer', async () => {
    const dom = view();
    const held = () => {
      let release!: (a: FixtureAnswer) => void;
      const answer = new Promise<FixtureAnswer>((res) => { release = res; });
      return { answer, release };
    };
    let slow = false;
    const read = held();
    const send = held();
    const bodies: unknown[] = [];
    const rules = [
      reply(routes.domain, () => (slow ? read.answer : ok(dom))),
      reply(routes.autoRenew, (req: FixtureRequest) => { bodies.push(req.body); return send.answer; }),
    ];
    await renderPage(page, { path: `/domains/${NAME}?renewal=settings`, rules });
    const title = say('renew.settingsTitle', { name: NAME });
    const dialog = await screen.findByRole('dialog', { name: title }, WAIT);
    const user = userEvent.setup();
    const days = within(dialog).getByRole('textbox', { name: new RegExp(`^${strings['renew.leadField']}`) }) as HTMLInputElement;
    await user.clear(days);
    await user.type(days, '40');
    await user.tab();
    slow = true;
    await user.click(within(dialog).getAllByRole('button', { name: strings['renew.save'] }).at(-1)!);
    // Without a connection a read waits: the save never waits for one, or the drawer would stay locked with nothing sent.
    await waitFor(() => expect(bodies).toEqual([{ auto_renew: true, renew_lead_days: 40, expected_auto_renew: true }]), WAIT);
    expect(days.disabled).toBe(true);
    expect((within(dialog).getByRole('switch', { name: strings['renew.auto'] }) as HTMLInputElement).disabled).toBe(true);
    slow = false;
    read.release(ok(dom));
    send.release(ok({ domain: dom, renews_within_hour: false }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), WAIT);
    expect(bodies).toHaveLength(1);
  });
});
