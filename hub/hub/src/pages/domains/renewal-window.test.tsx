// Vitest: a closed renewal window (an ending without a grace period, or past its grace end, at once on the clock) offers no
// renewal and no Support recovery; Support only where a restore can really be made, or renews in an open grace window.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureAnswer } from '@core';
import { invalidate } from './data';
import { BOUNDARY_WAKE_MAX_MS, boundaryWake, graceNeedsSupport, parseDomain, renewYears, renewalTerms, renewalWindowClosed, type Domain } from './logic';
import { concern } from './parts/List';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { detailsOf } from './details.testing';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const DAY = 86_400_000;
const MIN = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const say = (key: keyof typeof strings, vars: Record<string, string> = {}) => strings[key].replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');

/** A held domain read as the API sends it. */
const view = (o: Record<string, unknown> = {}, renewal: Record<string, unknown> = {}) => ({
  id: 'd0000000000000000000a001', name: 'ada-shop.de', tld: 'de', https_only: false, status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', country: 'DE' },
  created_at: iso(Date.now() - 400 * DAY), registered_at: iso(Date.now() - 400 * DAY), expires_at: iso(Date.now() - 25 * MIN), transfer_lock: true,
  nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: {
    auto_renew: false, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: false, wallet_coverage: null, years: 1,
    min_years: 1, max_years: 10, grace_days: 0, grace_renewal_online: false, grace_ends_at: iso(Date.now() - 25 * MIN), restore_available: false, ...renewal,
  },
  dns: { zone_version: 3, etag: 'zone:v3', publish_status: 'published', published_at: iso(Date.now() - DAY) }, point: null, mail: null,
  ...o,
});
/** The parts of a domain read the renewal rules look at. */
const held = (status: Domain['status'], expiresAt: number, renewal: Partial<NonNullable<Domain['renewal']>>): Pick<Domain, 'status' | 'expiresAt' | 'renewal'> => ({
  status, expiresAt: iso(expiresAt),
  renewal: { autoRenew: false, leadDays: 35, renewsAt: null, chargeCents: null, years: 1, willRenew: false, coverage: null, ...renewal },
});

describe('the renewal window, by the rules', () => {
  const now = Date.parse('2026-12-15T12:00:00Z');

  it('a grace-0 ending 25 minutes past its expiry, still "active": closed, no Support renewal, no renewal at all', () => {
    const d = held('active', now - 25 * MIN, { graceDays: 0, graceOnline: false, graceEndsAt: iso(now - 25 * MIN), minYears: 1 });
    const terms = renewalTerms(d, undefined, now);
    expect(renewalWindowClosed(d, terms, now)).toBe(true);
    expect(graceNeedsSupport(d, terms, now)).toBe(false);
    expect(renewYears(d.expiresAt, terms, true, now)).toEqual({ min: 1, max: 0, why: 'closed' });
  });

  it('a 30-day grace whose end has passed while the status still reads "expired": closed at once', () => {
    const d = held('expired', now - 31 * DAY, { graceDays: 30, graceOnline: false, graceEndsAt: iso(now - DAY) });
    const terms = renewalTerms(d, undefined, now);
    expect(renewalWindowClosed(d, terms, now)).toBe(true);
    expect(graceNeedsSupport(d, terms, now)).toBe(false);
    // the closing instant itself is closed (renewal is refused from it on)
    const atEnd = held('expired', now - 30 * DAY, { graceDays: 30, graceEndsAt: iso(now) });
    expect(renewalWindowClosed(atEnd, renewalTerms(atEnd, undefined, now), now)).toBe(true);
  });

  it('without grace_ends_at the window closes at the expiry plus the grace days', () => {
    const d = held('active', now - MIN, { graceDays: 0 });
    expect(renewalWindowClosed(d, renewalTerms(d, undefined, now), now)).toBe(true);
    const open = held('expired', now - 5 * DAY, { graceDays: 30 });
    expect(renewalWindowClosed(open, renewalTerms(open, undefined, now), now)).toBe(false);
  });

  it('a 2-year ending inside its open grace window: Support renews it', () => {
    const d = held('expired', now - 5 * DAY, { graceDays: 30, graceOnline: false, graceEndsAt: iso(now + 25 * DAY), minYears: 2 });
    const terms = renewalTerms(d, undefined, now);
    expect(renewalWindowClosed(d, terms, now)).toBe(false);
    expect(graceNeedsSupport(d, terms, now)).toBe(true);
    expect(renewYears(d.expiresAt, terms, true, now)).toEqual({ min: 1, max: 0, why: 'graceTerm' });
  });
});

describe('the page of a domain whose window has closed', () => {
  it('a grace-0 ending past its expiry (status still active): says plainly it can\'t be renewed or restored; no Renew now, no Support', async () => {
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(view()))] });
    expect(await screen.findByText(say('domain.closedBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: strings['renew.expiredAction'] })).toEqual([]);
    expect(screen.queryAllByRole('button', { name: strings['renew.now'] })).toEqual([]);
    expect(screen.queryByText(say('renew.graceSupport', { name: 'ada-shop.de' }))).toBeNull();
    expect(screen.queryAllByRole('link', { name: strings.contactSupport })).toEqual([]);
  });

  it('past a 30-day grace end while the status still reads expired: the closed words, never "contact support to keep it"', async () => {
    const stale = view({ status: 'expired', expires_at: iso(Date.now() - 31 * DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() - DAY) });
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(stale))] });
    expect(await screen.findByText(say('domain.closedBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/if you'd like to keep it/)).toBeNull();
    expect(screen.queryAllByRole('link', { name: strings.contactSupport })).toEqual([]);
  });

  it('a paid renewal still to be confirmed goes before the closed words: "under way", never "can no longer be renewed"', async () => {
    const paid = view({ status: 'expired', expires_at: iso(Date.now() - 31 * DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() - DAY), renewing: true });
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(paid))] });
    expect(await screen.findByText(say('renew.underwayBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(say('domain.closedBand', { name: 'ada-shop.de' }))).toBeNull();
    cleanup();
    resetFixtureServer();
    // also on a grace-0 ending still read "active"
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(view({}, { renewing: true })))] });
    expect(await screen.findByText(say('renew.underwayBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(say('domain.closedBand', { name: 'ada-shop.de' }))).toBeNull();
  });

  it('closed: the renewal settings and Renew now are not reachable through the address', async () => {
    await renderPage(page, { path: '/domains/ada-shop.de?renewal=settings', rules: [reply(routes.domain, () => ok(view()))] });
    await screen.findByText(say('domain.closedBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 });
    expect(screen.queryByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada-shop.de' }) })).toBeNull();
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/ada-shop.de?renewal=now', rules: [reply(routes.domain, () => ok(view()))] });
    await screen.findByText(say('domain.closedBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 });
    expect(screen.queryByRole('dialog', { name: say('renew.title', { name: 'ada-shop.de' }) })).toBeNull();
  });

  it('past the expiry, still in grace: no renewal settings (auto-renew can\'t be turned on then), Renew now still offered', async () => {
    const grace = view({ expires_at: iso(Date.now() - 2 * DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() + 28 * DAY), charge_cents: 1999, grace_renewal_online: true });
    await renderPage(page, { path: '/domains/ada-shop.de?renewal=settings', rules: [reply(routes.domain, () => ok(grace))] });
    expect((await screen.findAllByRole('button', { name: strings['renew.now'] }, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada-shop.de' }) })).toBeNull();
    expect(screen.queryAllByRole('button', { name: strings['renew.settings'] })).toEqual([]);
  });

  it('the clock passing the expiry (30 days of grace): the settings drawer closes, the automatic renewal\'s facts go, the domain is read again', async () => {
    const expiry = Date.now() + 2500;
    const live = view({ expires_at: iso(expiry) }, {
      grace_days: 30, grace_ends_at: iso(expiry + 30 * DAY), auto_renew: true, renews_at: iso(Date.now() - DAY), charge_cents: 1999, will_renew: true, wallet_coverage: 'covers_term', grace_renewal_online: null,
    });
    let reads = 0;
    await renderPage(page, { path: '/domains/ada-shop.de?renewal=settings', rules: [reply(routes.domain, () => { reads += 1; return ok(live); })] });
    expect(await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada-shop.de' }) }, { timeout: 20000 })).toBeTruthy();
    // before: the row says the day it renews by itself
    const onDate = strings['renew.autoOnDate'].split('{{')[0]!;
    expect(screen.getAllByText((text) => text.includes(onDate)).length).toBeGreaterThan(0);
    const before = reads;
    await waitFor(() => expect(screen.queryByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada-shop.de' }) })).toBeNull(), { timeout: 10000 });
    // after: no wallet answer, auto-renew "on, not scheduled" (no date), and the header no longer says "Auto-renews"
    expect(screen.getAllByText((text) => text.includes(strings['renew.autoOnUnscheduled'])).length).toBeGreaterThan(0);
    expect(screen.queryAllByText((text) => text.startsWith(strings['portfolio.renew'].split('{{')[0]!))).toEqual([]);
    await waitFor(() => expect(reads).toBeGreaterThan(before), { timeout: 5000 });
    expect(within(await detailsOf(strings['ov.renewal'])).queryByText(strings['renew.wallet'])).toBeNull();
  }, 40000);

  it('a stale tab that turns auto-renew on in open online grace: only automatic renewal is refused, Renew now stays offered', async () => {
    const before = view({ expires_at: iso(Date.now() + 40 * DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() + 70 * DAY), auto_renew: false, charge_cents: 1999, grace_renewal_online: null });
    // what a read says once the expiry has passed: in an open grace period, renewed online
    const grace = view({ status: 'expired', expires_at: iso(Date.now() - 2 * DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() + 28 * DAY), auto_renew: false, charge_cents: 1999, grace_renewal_online: true });
    let expired = false;
    const refused: FixtureAnswer = { status: 409, body: { statusCode: 409, error: 'DOMAIN_NOT_RENEWABLE', message: 'Automatic renewal cannot be turned on after the expiry.' } };
    await renderPage(page, { path: '/domains/ada-shop.de?renewal=settings', rules: [
      reply(routes.domain, () => ok(expired ? grace : before)),
      reply(routes.autoRenew, () => { expired = true; return refused; }),
    ] });
    const dialog = await screen.findByRole('dialog', { name: say('renew.settingsTitle', { name: 'ada-shop.de' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('switch', { name: strings['renew.auto'] }));
    const save = within(dialog).getAllByRole('button', { name: strings['renew.save'] });
    await user.click(save[save.length - 1]!);
    expect(await screen.findByText(strings['renew.autoRefused'], undefined, { timeout: 20000 })).toBeTruthy();
    // never "can't be renewed" while renewing by hand is open
    expect(screen.queryByText(strings['refusal.DOMAIN_NOT_RENEWABLE'])).toBeNull();
    expect((await screen.findAllByRole('button', { name: strings['renew.now'] }, { timeout: 20000 })).length).toBeGreaterThan(0);
  });

  it('closed, owner email unconfirmed: the email band says nothing of renewing', async () => {
    const unconfirmed = view(
      { status: 'expired', expires_at: iso(Date.now() - 31 * DAY), verification: { status: 'pending', deadline_at: iso(Date.now() + 5 * DAY), email_masked: 'a**@example.com' } },
      { grace_days: 30, grace_ends_at: iso(Date.now() - DAY) },
    );
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(unconfirmed))] });
    expect(await screen.findByText(strings['verify.band.closed'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(strings['verify.band.expired'])).toBeNull();
  });

  it('in redemption: Support only where a restore can be made', async () => {
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(view({ status: 'redemption' })))] });
    expect(await screen.findByText(say('domain.closedBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryAllByRole('link', { name: strings.contactSupport })).toEqual([]);
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(view({ status: 'redemption' }, { restore_available: true })))] });
    expect(await screen.findByText(strings['domain.redemptionBand'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: strings.contactSupport }).length).toBeGreaterThan(0);
  });
});

describe('the clock\'s boundaries, however far away', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  const advance = (ms: number) => act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

  it('the wake-up steps: a boundary over a day away is reached by plain one-day wake-ups; a near one wakes a second past it', () => {
    const now = Date.parse('2026-12-15T00:00:00Z');
    expect(boundaryWake(now, [now + 25 * 60 * MIN])).toEqual({ delay: BOUNDARY_WAKE_MAX_MS, reaches: false });
    expect(boundaryWake(now, [now + MIN, now + 30 * DAY])).toEqual({ delay: MIN + 1000, reaches: true });
    // a boundary just passed (under a second) still counts; one passed longer ago, or none, arms nothing
    expect(boundaryWake(now, [now - 500])).toEqual({ delay: 1000, reaches: true });
    expect(boundaryWake(now, [now - 5000, Number.NaN])).toBeNull();
  });

  it('an expiry 25 hours away: no read at the one-day wake-up, a read once the expiry is reached', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const live = view({ expires_at: iso(Date.now() + 25 * 60 * MIN) }, { grace_days: 30, grace_ends_at: iso(Date.now() + 25 * 60 * MIN + 30 * DAY), auto_renew: true, will_renew: true });
    let reads = 0;
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => { reads += 1; return ok(live); })] });
    await waitFor(() => expect(screen.getAllByText('ada-shop.de').length).toBeGreaterThan(0), { timeout: 20000 });
    const before = reads;
    await advance(24 * 60 * MIN + 1000);
    expect(reads).toBe(before);
    await advance(60 * MIN + 2000);
    await waitFor(() => expect(reads).toBeGreaterThan(before));
  }, 60_000);

  it('an expiry in a minute with 30 days of grace: a read at the expiry, then one at the window\'s close', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const expiry = Date.now() + MIN;
    const live = view({ expires_at: iso(expiry) }, { grace_days: 30, grace_ends_at: iso(expiry + 30 * DAY), auto_renew: false, will_renew: false });
    let reads = 0;
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => { reads += 1; return ok(live); })] });
    await waitFor(() => expect(screen.getAllByText('ada-shop.de').length).toBeGreaterThan(0), { timeout: 20000 });
    const start = reads;
    await advance(MIN + 2000);
    await waitFor(() => expect(reads).toBeGreaterThan(start));
    const afterExpiry = reads;
    // to just before the close: plain one-day wake-ups read nothing
    for (let i = 0; i < 29; i += 1) await advance(DAY);
    expect(reads).toBe(afterExpiry);
    await advance(DAY + 5000);
    await waitFor(() => expect(reads).toBeGreaterThan(afterExpiry));
  }, 120_000);
});

describe('a renewal drawer open across the expiry', () => {
  it('a cached pre-expiry quote ($18.99) is never sent in grace: Renew waits until the grace quote ($22.99) arrives', async () => {
    const expiry = Date.now() + 2500;
    const live = view({ expires_at: iso(expiry) }, {
      grace_days: 30, grace_ends_at: iso(expiry + 30 * DAY), auto_renew: false, will_renew: false, charge_cents: 1899, grace_renewal_online: true,
    });
    const quoteOf = (grace: boolean, cents: number) => ok({
      name: 'ada-shop.de', action: 'renew', years: 1, total_cents: cents, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: iso(expiry + 365 * DAY),
      grace, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term',
    });
    // the grace quote takes a while, so the moment between the two is seen
    const rules = [
      reply(routes.domain, () => ok(live)),
      reply(routes.quote, () => (Date.now() < expiry ? quoteOf(false, 1899) : { ...quoteOf(true, 2299), delayMs: 1500 })),
    ];
    await renderPage(page, { path: '/domains/ada-shop.de?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada-shop.de' }) }, { timeout: 20000 });
    const before = await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$18.99' }) }, { timeout: 20000 });
    await waitFor(() => expect(isOff(before)).toBe(false));
    // past the expiry: the $18.99 button is never on again
    await waitFor(() => {
      const old = within(dialog).queryByRole('button', { name: say('renew.cta', { price: '$18.99' }) });
      expect(old === null || isOff(old)).toBe(true);
    }, { timeout: 10000 });
    const after = await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$22.99' }) }, { timeout: 15000 });
    await waitFor(() => expect(isOff(after)).toBe(false), { timeout: 15000 });
  }, 60_000);
});

describe('a domain seen moved to another registrar', () => {
  const moved = () => view({ status: 'expired', expires_at: iso(Date.now() - 2 * DAY) }, {
    grace_days: 30, grace_ends_at: iso(Date.now() + 28 * DAY), charge_cents: null, grace_renewal_online: false, moved_away: true, auto_renew: true, will_renew: false,
  });
  it('one friendly line; no renewal price, no Renew, no "renew by"', async () => {
    await renderPage(page, { path: '/domains/ada-shop.de?renewal=now', rules: [reply(routes.domain, () => ok(moved()))] });
    expect(await screen.findByText(strings['renew.movedAway'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryAllByText(/ a year/)).toEqual([]);
    expect(screen.queryAllByRole('button', { name: strings['renew.expiredAction'] })).toEqual([]);
    expect(screen.queryAllByRole('button', { name: strings['renew.now'] })).toEqual([]);
    expect(screen.queryByRole('dialog', { name: say('renew.title', { name: 'ada-shop.de' }) })).toBeNull();
    expect(screen.queryByText((text) => text.includes(say('domain.expiredBandRenew', { name: 'ada-shop.de', date: '' }).split(' Renew')[0]!) && text.includes('Renew it soon'))).toBeNull();
    // its grace is Support-only (grace_renewal_online false), yet nobody renews it here: no Support renewal band or action
    expect(screen.queryByText(say('renew.graceSupport', { name: 'ada-shop.de' }))).toBeNull();
    expect(screen.queryAllByRole('link', { name: strings.contactSupport })).toEqual([]);
  });

  it('also on a 2-year ending in grace (Support-only by its term): no "contact Support to renew"', async () => {
    const ai = view({ status: 'expired', expires_at: iso(Date.now() - 2 * DAY) }, {
      grace_days: 30, grace_ends_at: iso(Date.now() + 28 * DAY), min_years: 2, years: 2, charge_cents: null, grace_renewal_online: false, moved_away: true, will_renew: false,
    });
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(ai))] });
    expect(await screen.findByText(strings['renew.movedAway'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(say('renew.graceSupport', { name: 'ada-shop.de' }))).toBeNull();
    expect(screen.queryAllByRole('link', { name: strings.contactSupport })).toEqual([]);
    const d = parseDomain(ai)!;
    expect(graceNeedsSupport(d, renewalTerms(d, undefined))).toBe(false);
  });
  it('a held renewal on a domain then read moved away: the open "send again" question closes and sends nothing, the drawer says it moved, no Support or grace words, and Check again still works', async () => {
    let movedNow = false;
    let reads = 0;
    let sends = 0;
    const before = () => view({ name: 'ada.dev', tld: 'dev', expires_at: iso(Date.now() + 40 * DAY) }, {
      grace_days: 30, grace_ends_at: iso(Date.now() + 70 * DAY), auto_renew: false, will_renew: false, charge_cents: 1699, grace_renewal_online: null,
    });
    const after = () => view({ name: 'ada.dev', tld: 'dev', status: 'expired', expires_at: iso(Date.now() - 2 * DAY) }, {
      grace_days: 30, grace_ends_at: iso(Date.now() + 28 * DAY), charge_cents: null, grace_renewal_online: false, moved_away: true, auto_renew: false, will_renew: false,
    });
    const rules = [
      reply(routes.domain, () => { reads += 1; return ok(movedNow ? after() : before()); }),
      reply(routes.renew, () => { sends += 1; return answers.pending5xx(502); }),
    ];
    await renderPage(page, { path: '/domains/ada.dev?renewal=now', rules });
    const dialog = await screen.findByRole('dialog', { name: say('renew.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await within(dialog).findByRole('button', { name: say('renew.cta', { price: '$16.99' }) }, { timeout: 20000 }));
    await within(dialog).findByText(say('held.renew', { name: 'ada.dev' }), undefined, { timeout: 20000 });
    // "Send the same renewal again" asks first; that question is open when the domain is read moved away
    await user.click(within(dialog).getByRole('button', { name: strings['renew.again'] }));
    const ask = await screen.findByRole('alertdialog', { name: say('renew.againTitle', { name: 'ada.dev' }) }, { timeout: 20000 })
      .catch(() => screen.findByRole('dialog', { name: say('renew.againTitle', { name: 'ada.dev' }) }));
    expect(ask).toBeTruthy();
    const sentBefore = sends;
    // the domain is now read moved away (its grace would be Support-only): the held drawer stays, saying it moved
    movedNow = true;
    await act(() => invalidate(['domain']));
    // the question goes, and nothing is sent again
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog', { name: say('renew.againTitle', { name: 'ada.dev' }) })).toBeNull();
      expect(screen.queryByRole('dialog', { name: say('renew.againTitle', { name: 'ada.dev' }) })).toBeNull();
    }, { timeout: 20000 });
    expect(sends).toBe(sentBefore);
    await waitFor(() => expect(within(dialog).getAllByText(strings['renew.movedAway']).length).toBeGreaterThan(0), { timeout: 20000 });
    // the band no longer offers what can't be done
    expect(within(dialog).queryByText(say('held.renew', { name: 'ada.dev' }))).toBeNull();
    expect(within(dialog).getByText(say('held.renewClosed', { name: 'ada.dev' }))).toBeTruthy();
    expect(within(dialog).queryByText(say('renew.graceSupport', { name: 'ada.dev' }))).toBeNull();
    expect(within(dialog).queryAllByText(strings['renew.off.graceSupport'])).toEqual([]);
    expect(within(dialog).queryByText(strings['renew.subtitleGrace'])).toBeNull();
    // checking the earlier attempt still works: Check again reads again
    const readsBefore = reads;
    await user.click(within(dialog).getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(reads).toBeGreaterThan(readsBefore), { timeout: 20000 });
  }, 60_000);

  it('the list says it moved, never a renewal to review', () => {
    const t = ((key: string) => strings[key as keyof typeof strings]) as never;
    expect(concern(t, parseDomain(moved())!)).toMatchObject({ label: strings['portfolio.movedAway'], action: strings['portfolio.open'] });
  });
  it('a read without the field reads as not moved', () => {
    const { moved_away: _m, ...renewal } = (moved() as { renewal: Record<string, unknown> }).renewal;
    expect(parseDomain({ ...moved(), renewal })!.renewal?.movedAway).toBe(false);
  });
});

describe('the renewal price shown is the one that applies now', () => {
  it('a closed grace-0 domain (still read "active") shows no "Renewal price"', async () => {
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(view({}, { charge_cents: 1899, will_renew: false })))] });
    await screen.findByText(say('domain.closedBand', { name: 'ada-shop.de' }), undefined, { timeout: 20000 });
    expect(screen.queryAllByText(/ a year/)).toEqual([]);
    expect(within(await detailsOf(strings['ov.renewal'])).queryByText(strings['renew.price'])).toBeNull();
  });
  it('renewed only through Support in grace (a 2-year ending): its earlier 2-year price is not kept', async () => {
    const ai = view({ status: 'expired', expires_at: iso(Date.now() - 2 * DAY) }, {
      grace_days: 30, grace_ends_at: iso(Date.now() + 28 * DAY), min_years: 2, years: 2, charge_cents: 13998, grace_renewal_online: false, will_renew: false,
    });
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(ai))] });
    await screen.findAllByText(say('renew.graceSupport', { name: 'ada-shop.de' }), undefined, { timeout: 20000 });
    expect(screen.queryAllByText(/\$139\.98/)).toEqual([]);
    expect(within(await detailsOf(strings['ov.renewal'])).queryByText(strings['renew.price'])).toBeNull();
  });
  it('crossing the expiry with a read that fails: the pre-expiry price goes, and is not kept from the last good read', async () => {
    const expiry = Date.now() + 2500;
    const live = view({ expires_at: iso(expiry) }, { grace_days: 30, grace_ends_at: iso(expiry + 30 * DAY), charge_cents: 1899, grace_renewal_online: null, auto_renew: true, will_renew: true });
    const down: FixtureAnswer = { status: 500, body: { statusCode: 500, error: 'INTERNAL', message: 'down' } };
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => (Date.now() < expiry ? ok(live) : down))] });
    // (Its row says the price while it stands: auto-renew is on, with no day of its own.)
    const price = () => screen.queryAllByText((text) => text.includes('$18.99 a year'));
    await waitFor(() => expect(price().length).toBeGreaterThan(0), { timeout: 20000 });
    await waitFor(() => expect(price()).toEqual([]), { timeout: 10000 });
    expect(within(await detailsOf(strings['ov.renewal'])).queryByText(strings['renew.price'])).toBeNull();
  }, 40_000);
  it('in an open online grace, a read made after the expiry shows its (grace) price', async () => {
    const grace = view({ status: 'expired', expires_at: iso(Date.now() - 2 * DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() + 28 * DAY), charge_cents: 2299, grace_renewal_online: true });
    await renderPage(page, { path: '/domains/ada-shop.de', rules: [reply(routes.domain, () => ok(grace))] });
    const facts = within(await detailsOf(strings['ov.renewal']));
    expect(facts.getByText(strings['renew.price'])).toBeTruthy();
    expect(facts.getByText('$22.99 a year')).toBeTruthy();
  });
});

describe('the list\'s concern for a domain past its expiry', () => {
  const t = ((key: string, vars?: Record<string, unknown>) => say(key as keyof typeof strings, Object.fromEntries(Object.entries(vars ?? {}).map(([k, v]) => [k, String(v)])))) as never;
  const held = (o: Record<string, unknown>, renewal: Record<string, unknown>) => parseDomain(view(o, renewal))!;
  it('closed (grace 0, still read "active"): Expired, View details; never "Expires soon" or "Manage renewal"', () => {
    const c = concern(t, held({}, { will_renew: false }));
    expect(c).toMatchObject({ label: strings['status.expired'], action: strings['portfolio.open'] });
    expect(c?.route).toBeUndefined();
  });
  it('in an open grace window (still read "active"): Expired, Review renewal', () => {
    const c = concern(t, held({ expires_at: iso(Date.now() - DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() + 29 * DAY), will_renew: false }));
    expect(c).toMatchObject({ label: strings['status.expired'], action: strings['portfolio.fees'] });
    expect(c?.label).not.toBe(strings['portfolio.due']);
  });
  it('past the grace end while still read "expired": Expired, View details (no "Review renewal")', () => {
    const c = concern(t, held({ status: 'expired', expires_at: iso(Date.now() - 31 * DAY) }, { grace_days: 30, grace_ends_at: iso(Date.now() - DAY) }));
    expect(c).toMatchObject({ label: strings['status.expired'], action: strings['portfolio.open'] });
  });
});
