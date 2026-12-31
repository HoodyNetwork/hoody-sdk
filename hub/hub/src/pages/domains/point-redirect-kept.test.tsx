// Vitest: a redirect the domain itself already has (to www) is removed only by the person's own choice. While the limits
// are loading or failed the form says it can't tell, and a saved port sends the redirect as it is; once new redirects are
// not offered any more, the box still shows, ticked, and only unticking it removes the redirect.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const hex = (prefix: string, n: number) => `${prefix}${n.toString(16).padStart(24 - prefix.length, '0')}`;
const LIMITS = { registrations_day: { used: 0, max: 5 }, domains_held: { used: 1, max: 50 }, contacts: { used: 3, max: 20 }, years_per_order: { max: 3 }, dns_writes_enabled: true, point_enabled: true, purchase_enabled: true };
const ada = (apex: 'redirect' | 'none') => ({
  id: hex('d0', 1), name: 'ada.dev', tld: 'dev', https_only: true, status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: null, last_name: null, organization: null, email: null, country: 'CA' }, created_at: '2026-01-01T00:00:00.000Z', registered_at: '2026-01-01T00:00:00.000Z',
  expires_at: '2027-01-27T00:00:00.000Z', transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: '2026-12-23T00:00:00.000Z', charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term' },
  dns: { zone_version: 8, etag: 'zone:v8', publish_status: 'published', published_at: '2026-12-06T12:00:00.000Z' },
  point: { computer_id: fixtureWorld.computer('atlas').id, host: 'www', apex, status: 'active', port: 3000, program: 'http', target_path: null }, mail: null,
});
const BOX = strings['point.apexLabel'].replaceAll('{{name}}', 'ada.dev');
const WWW_ONLY = strings['point.wwwOnly'].replaceAll('{{name}}', 'ada.dev');
const LOADING = answers.slow({ statusCode: 200, data: LIMITS }, 600_000);
const FAILED = answers.pending5xx(503);
const offered = (on: boolean) => ok({ ...LIMITS, apex_redirect_enabled: on });
const REFUSED: FixtureAnswer = { status: 409, body: { statusCode: 409, error: 'DOMAIN_APEX_REDIRECT_UNAVAILABLE', message: 'Redirecting the domain itself to www is not offered.' } };
const unread = [['loading', LOADING], ['failed', FAILED]] as const;
/** The sentences as the person reads them. */
const UNKNOWN = "We don't know yet whether this can be changed, so it stays as it is.";
const UNREAD = "We couldn't check whether this can be changed, so it stays as it is.";
const says = (how: string) => (how === 'failed' ? UNREAD : UNKNOWN);
const KEPT = "New redirects aren't offered right now. If you untick this and save, the redirect is removed and can't be added back for now.";
const KEPT_REFUSED = "The redirect can't be saved again right now, so nothing was changed. Untick it to save the rest; it can't be added back for now.";

async function open(limits: FixtureAnswer | (() => FixtureAnswer), apex: 'redirect' | 'none' = 'redirect', answer?: FixtureAnswer, mode: 'hoody' | 'custom' = 'hoody', more: Record<string, unknown> = {}) {
  const bodies: Record<string, unknown>[] = [];
  await renderPage(page, {
    path: '/domains/ada.dev?tab=point',
    rules: [
      reply(routes.limits, () => (typeof limits === 'function' ? limits() : limits)),
      reply(routes.domain, () => ok({ ...ada(apex), nameservers: { mode, hosts: mode === 'custom' ? ['ns1.example.net', 'ns2.example.net'] : [] }, ...more })),
      reply(routes.records, () => ok({ items: [], zone_version: 8, etag: 'zone:v8' })),
      reply(routes.point, (req: FixtureRequest) => {
        bodies.push(req.body as Record<string, unknown>);
        return answer ?? ok({ point: ada(apex).point, publish_status: 'published', https_only: true });
      }),
    ],
  });
  await screen.findByRole('textbox', { name: strings['point.port'] }, { timeout: 20000 });
  return { bodies, user: userEvent.setup() };
}
const save = () => screen.getAllByRole('button', { name: strings['point.goAgain'] })[0]!;
const findBox = () => screen.queryByRole('checkbox', { name: new RegExp(`^${BOX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }) as HTMLInputElement | null;
async function savePort(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: strings['point.port'] }), '{Control>}a{/Control}8080');
  await user.tab();
  await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 10000 });
  await user.click(save());
}

describe('the limits are not read', () => {
  it.each(unread)('%s: a new port keeps the redirect', async (_how, limits) => {
    const { bodies, user } = await open(limits as FixtureAnswer);
    await savePort(user);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ apex: 'redirect', port: 8080 });
  }, 60_000);

  it.each(unread)('%s: the redirect shows as it is, can\'t be changed, the form says why, and there is nothing to save', async (how, limits) => {
    await open(limits as FixtureAnswer);
    await waitFor(() => expect(findBox()?.checked).toBe(true));
    expect(findBox()?.disabled).toBe(true);
    expect(await screen.findByText(says(how))).toBeTruthy();
    expect(isOff(save())).toBe(true);
  }, 60_000);

  it.each(unread)('%s, no redirect: none is added, and the form says it can\'t tell', async (how, limits) => {
    const { bodies, user } = await open(limits as FixtureAnswer, 'none');
    await waitFor(() => expect(findBox()?.disabled).toBe(true));
    expect(findBox()?.checked).toBe(false);
    expect(await screen.findByText(says(how))).toBeTruthy();
    await savePort(user);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ apex: 'none', port: 8080 });
  }, 60_000);

  it('failed once: Try again reads them, and the same box is free', async () => {
    let limits: FixtureAnswer = FAILED as FixtureAnswer;
    const { user } = await open(() => limits);
    expect(await screen.findByText(UNREAD)).toBeTruthy();
    // Nothing is being read any more, so it never says "yet".
    expect(screen.queryByText(UNKNOWN)).toBeNull();
    const box = findBox()!;
    expect(box.disabled).toBe(true);
    limits = offered(true);
    await user.click(screen.getByRole('button', { name: strings.tryAgain }));
    await waitFor(() => expect(box.disabled).toBe(false));
    expect(box.isConnected).toBe(true);
    expect(box.checked).toBe(true);
    expect(screen.queryByText(UNREAD)).toBeNull();
    expect(screen.queryByText(KEPT)).toBeNull();
  }, 60_000);

  it.each([
    ['offered again', 'redirect', true],
    ['still not offered, the redirect kept', 'redirect', false],
    ['not offered, no redirect: the box goes', 'none', false],
  ] as const)('Try again pressed (%s): the button and the focus stay while they are read, then the focus goes to what it was about', async (_how, apex, on) => {
    let limits: FixtureAnswer = FAILED as FixtureAnswer;
    const { user } = await open(() => limits, apex);
    await screen.findByText(UNREAD);
    const again = screen.getByRole('button', { name: strings.tryAgain });
    const box = findBox()!;
    limits = answers.slow({ statusCode: 200, message: 'OK', data: { ...LIMITS, apex_redirect_enabled: on } }, 1500);
    await user.click(again);
    // Being read again: nothing on screen moved, and the pressed button still has the focus.
    await new Promise((r) => { setTimeout(r, 300); });
    expect(again.isConnected).toBe(true);
    expect(document.activeElement).toBe(again);
    expect(screen.getByText(UNREAD)).toBeTruthy();
    await waitFor(() => expect(again.isConnected).toBe(false), { timeout: 10000 });
    if (apex === 'redirect') await waitFor(() => expect(document.activeElement).toBe(box));
    else await waitFor(() => expect(document.activeElement?.closest('#domains-point')).toBeTruthy());
    expect(screen.queryByText(UNREAD)).toBeNull();
  }, 60_000);

  it('Try again, and pointing turns out to be switched off: the box can\'t take the focus, so the form\'s heading does', async () => {
    let limits: FixtureAnswer = FAILED as FixtureAnswer;
    const { user } = await open(() => limits);
    await screen.findByText(UNREAD);
    const again = screen.getByRole('button', { name: strings.tryAgain });
    limits = ok({ ...LIMITS, point_enabled: false, apex_redirect_enabled: true });
    await user.click(again);
    await waitFor(() => expect(again.isConnected).toBe(false), { timeout: 10000 });
    expect(findBox()?.disabled).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: strings['point.again'] }));
  }, 60_000);

  it('Try again, and the person moves on while they are read: the focus stays where they put it', async () => {
    let limits: FixtureAnswer = FAILED as FixtureAnswer;
    const { user } = await open(() => limits);
    await screen.findByText(UNREAD);
    const again = screen.getByRole('button', { name: strings.tryAgain });
    const port = screen.getByRole('textbox', { name: strings['point.port'] });
    limits = answers.slow({ statusCode: 200, message: 'OK', data: { ...LIMITS, apex_redirect_enabled: true } }, 1500);
    await user.click(again);
    await user.click(port);
    expect(document.activeElement).toBe(port);
    expect(again.isConnected).toBe(true);
    await waitFor(() => expect(again.isConnected).toBe(false), { timeout: 10000 });
    expect(findBox()?.disabled).toBe(false);
    expect(document.activeElement).toBe(port);
  }, 60_000);
});

describe('Stop pointing says what becomes of the redirect', () => {
  const NOT_BACK = "www.ada.dev stops leading to your computer and ada.dev stops redirecting. You can point www again, but the redirect can't be added back for now.";
  const NOT_KNOWN = "www.ada.dev stops leading to your computer and ada.dev stops redirecting. You can point www again. We don't know if the redirect can come back.";
  const OWN_NOT_BACK = "www.ada.dev and ada.dev stop leading to your computer. Delete both records at your DNS provider too. The redirect can't be added back for now.";
  const OWN_NOT_KNOWN = "www.ada.dev and ada.dev stop leading to your computer. Delete both records at your DNS provider too. We don't know if the redirect can come back.";
  const AS_BEFORE = 'www.ada.dev stops leading to your computer, and the DNS records added for it are removed. You can point it again any time.';
  const OWN_AS_BEFORE = 'www.ada.dev stops leading to your computer and ada.dev stops sending visitors there. Delete the www and ada.dev records at your DNS provider too.';
  it.each([
    ['not offered', offered(false), 'redirect', 'hoody', NOT_BACK],
    ['limits still loading', LOADING, 'redirect', 'hoody', NOT_KNOWN],
    ['limits not read', FAILED, 'redirect', 'hoody', NOT_KNOWN],
    ['own nameservers, not offered', offered(false), 'redirect', 'custom', OWN_NOT_BACK],
    ['own nameservers, limits not read', FAILED, 'redirect', 'custom', OWN_NOT_KNOWN],
    ['offered: as before', offered(true), 'redirect', 'hoody', AS_BEFORE],
    ['own nameservers, offered: as before', offered(true), 'redirect', 'custom', OWN_AS_BEFORE],
    ['no redirect: as before', offered(false), 'none', 'hoody', AS_BEFORE],
  ] as const)('%s', async (how, limits, apex, mode, text) => {
    const { user } = await open(limits as FixtureAnswer, apex, undefined, mode);
    if (how.startsWith('limits not read')) await screen.findByText(UNREAD);
    // The limits are in: only then the box is free (or, with no redirect, gone).
    if (limits !== LOADING && limits !== FAILED) await waitFor(() => expect(findBox()?.disabled ?? false).toBe(false));
    await user.click((await screen.findAllByRole('button', { name: strings['point.stop'] }))[0]!);
    expect(await screen.findByText(text)).toBeTruthy();
  }, 60_000);

  it.each([
    ['with a redirect, offered', offered(true), 'redirect', "www.ada.dev stops leading to your computer and ada.dev stops redirecting. The redirect can't be added back for now."],
    ['with a redirect, not offered', offered(false), 'redirect', "www.ada.dev stops leading to your computer and ada.dev stops redirecting. The redirect can't be added back for now."],
    ['no redirect', offered(false), 'none', 'www.ada.dev stops leading to your computer, and the DNS records added for it are removed.'],
  ] as const)('a paused domain, %s: no word that it can be pointed again', async (_how, limits, apex, text) => {
    const { user } = await open(limits, apex, undefined, 'hoody', { holds: [{ kind: 'abuse', since: '2026-12-01T00:00:00.000Z' }] });
    await user.click((await screen.findAllByRole('button', { name: strings['point.stop'] }))[0]!);
    expect(await screen.findByText(text)).toBeTruthy();
  }, 60_000);

  it('a save refused because redirects are unavailable, and the limits can\'t be read again: not offered, also in this question', async () => {
    let limits: FixtureAnswer = offered(true);
    const { bodies, user } = await open(() => limits, 'redirect', REFUSED);
    await waitFor(() => expect(findBox()?.disabled).toBe(false));
    limits = FAILED as FixtureAnswer;
    await savePort(user);
    expect(await screen.findByText(KEPT_REFUSED)).toBeTruthy();
    expect(bodies).toHaveLength(1);
    expect(await screen.findByText(KEPT)).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!);
    expect(await screen.findByText(NOT_BACK)).toBeTruthy();
  }, 60_000);
});

describe('a point made here with the redirect unticked, then stopped', () => {
  it('leaves the form as for a new point: the choice the point was made with is no change of the person\'s', async () => {
    let point: unknown = ada('redirect').point;
    const sent: string[] = [];
    await renderPage(page, {
      path: '/domains/ada.dev?tab=point',
      rules: [
        reply(routes.limits, () => offered(true)),
        reply(routes.domain, () => ok({ ...ada('redirect'), point })),
        reply(routes.records, () => ok({ items: [], zone_version: 8, etag: 'zone:v8' })),
        reply(routes.point, (req: FixtureRequest) => {
          sent.push(String((req.body as { apex?: string }).apex));
          point = ada('none').point;
          return ok({ point, publish_status: 'published', https_only: true });
        }),
        reply(routes.unpoint, () => { point = null; return ok({ point: null, publish_status: 'published', was_pointed: true }); }),
      ],
    });
    const user = userEvent.setup();
    const port = () => screen.getByRole('textbox', { name: strings['point.port'] }) as HTMLInputElement;
    await screen.findByRole('textbox', { name: strings['point.port'] }, { timeout: 20000 });
    await waitFor(() => expect(findBox()?.disabled).toBe(false));
    await user.click(findBox()!);
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 10000 });
    await user.click(save());
    await waitFor(() => expect(sent).toEqual(['none']));
    // Read again: the point is as it was sent, so there is nothing to save.
    await waitFor(() => expect(isOff(save())).toBe(true), { timeout: 10000 });
    expect(findBox()?.checked).toBe(false);
    expect(port().value).toBe('3000');
    await user.click(screen.getAllByRole('button', { name: strings['point.stop'] })[0]!);
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['point.stop'] }));
    // As for a new point: no computer is chosen, so its program is a choice that rests and the old port is gone.
    await waitFor(() => expect(isOff(screen.getByRole('button', { name: new RegExp(strings['one.point.program']) }))).toBe(true), { timeout: 10000 });
    expect(screen.queryByRole('textbox', { name: strings['point.port'] })).toBeNull();
    expect(findBox()?.checked).toBe(true);
    // A computer where nothing runs shows the port itself: a new point's 80, not the old 3000.
    await user.click(screen.getByRole('button', { name: new RegExp(strings['point.computer']) }));
    await user.click(await screen.findByRole('option', { name: /atlas/ }));
    await waitFor(() => expect(port().value).toBe('80'), { timeout: 10000 });
  }, 60_000);
});

describe('the redirect changed on another device while this form is open', () => {
  /** The form with a redirect and port 3000; `elsewhere` changes the point as another device would, and this page has read it. */
  const openLive = async () => {
    let point = ada('redirect').point;
    let reads = 0;
    const sent: Record<string, unknown>[] = [];
    await renderPage(page, {
      path: '/domains/ada.dev?tab=point',
      rules: [
        reply(routes.limits, () => offered(true)),
        reply(routes.domain, () => { reads++; return ok({ ...ada('redirect'), point }); }),
        reply(routes.records, () => ok({ items: [], zone_version: 8, etag: 'zone:v8' })),
        reply(routes.point, (req: FixtureRequest) => {
          const body = req.body as { apex: 'redirect' | 'none'; port: number };
          sent.push(body);
          point = { ...point, apex: body.apex, port: body.port };
          return ok({ point, publish_status: 'published', https_only: true });
        }),
      ],
    });
    const user = userEvent.setup();
    const port = () => screen.getByRole('textbox', { name: strings['point.port'] }) as HTMLInputElement;
    await screen.findByRole('textbox', { name: strings['point.port'] }, { timeout: 20000 });
    await waitFor(() => expect(findBox()?.disabled).toBe(false));
    const elsewhere = async (apex: 'redirect' | 'none', to = point.port) => {
      const before = reads;
      point = { ...point, apex, port: to };
      await act(async () => { await invalidate(['domain']); });
      await waitFor(() => expect(reads).toBeGreaterThan(before), { timeout: 10000 });
      await act(async () => { await new Promise((r) => { setTimeout(r, 100); }); });
    };
    return { sent, user, port, elsewhere };
  };

  it('the box was unticked and saved here: a redirect added on another device shows, with nothing to save', async () => {
    const { sent, user, elsewhere } = await openLive();
    await user.click(findBox()!);
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 10000 });
    await user.click(save());
    await waitFor(() => expect(sent).toHaveLength(1));
    await waitFor(() => expect(isOff(save())).toBe(true), { timeout: 10000 });
    await elsewhere('redirect');
    await waitFor(() => expect(findBox()?.checked).toBe(true), { timeout: 10000 });
    expect(isOff(save())).toBe(true);
  }, 60_000);

  it.each([
    ['only the redirect', 3000],
    ['the redirect and the port', 9191],
  ] as const)('a digit typed and taken back while another device changes %s: Enter shows it and sends nothing', async (_what, to) => {
    const { sent, user, port, elsewhere } = await openLive();
    // Unticked and ticked again: touched, and as the point has it.
    await user.click(findBox()!);
    await user.click(findBox()!);
    expect(findBox()?.checked).toBe(true);
    await user.click(port());
    await user.type(port(), '7');
    await elsewhere('none', to);
    await user.type(port(), '{Backspace}');
    expect(port().value).toBe('3000');
    await user.type(port(), '{Enter}');
    await waitFor(() => expect(findBox()?.checked).toBe(false), { timeout: 10000 });
    expect(port().value).toBe(String(to));
    expect(sent).toEqual([]);
  }, 60_000);

  it('the box unticked and not saved yet: another device\'s port shows, and the person\'s choice stays to be saved', async () => {
    const { sent, user, port, elsewhere } = await openLive();
    await user.click(findBox()!);
    await elsewhere('redirect', 9191);
    await waitFor(() => expect(port().value).toBe('9191'), { timeout: 10000 });
    expect(findBox()?.checked).toBe(false);
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 10000 });
    await user.click(save());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ apex: 'none', port: 9191 });
  }, 60_000);
});

describe('new redirects are not offered any more', () => {
  it('a new port sends the redirect as it is', async () => {
    const { bodies, user } = await open(offered(false));
    await savePort(user);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ apex: 'redirect', port: 8080 });
    expect(screen.queryByText(WWW_ONLY)).toBeNull();
  }, 60_000);

  it('the API refuses it: the refusal shows, and the box stays ticked (never sent again without it)', async () => {
    const { bodies, user } = await open(offered(false), 'redirect', REFUSED);
    await savePort(user);
    // Its own sentence for a redirect the domain already has: never "not available yet", and how to go on.
    expect(await screen.findByText(KEPT_REFUSED)).toBeTruthy();
    expect(screen.queryByText(strings['refusal.DOMAIN_APEX_REDIRECT_UNAVAILABLE'])).toBeNull();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ apex: 'redirect' });
    expect(findBox()?.checked).toBe(true);
  }, 60_000);

  it('refused while the limits still say "offered": the refusal itself says that unticking is not taken back for now', async () => {
    const { user } = await open(offered(true), 'redirect', REFUSED);
    await savePort(user);
    expect(await screen.findByText(KEPT_REFUSED)).toBeTruthy();
    // Read again since, and offered: the box is as before.
    await waitFor(() => expect(screen.queryByText(KEPT)).toBeNull());
    expect(findBox()?.checked).toBe(true);
  }, 60_000);

  it('the box says that unticking removes the redirect for now', async () => {
    await open(offered(false));
    expect(await screen.findByText(KEPT)).toBeTruthy();
    expect(findBox()?.checked).toBe(true);
  });

  it('a new redirect refused (the domain has none): the old sentence, not the one for an existing redirect', async () => {
    const { bodies, user } = await open(offered(true), 'none', REFUSED);
    await waitFor(() => expect(findBox()?.disabled).toBe(false));
    expect(screen.queryByText(KEPT)).toBeNull();
    await user.click(findBox()!);
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 10000 });
    await user.click(save());
    expect(await screen.findByText(strings['refusal.DOMAIN_APEX_REDIRECT_UNAVAILABLE'])).toBeTruthy();
    expect(screen.queryByText(KEPT_REFUSED)).toBeNull();
    expect(bodies[0]).toMatchObject({ apex: 'redirect' });
  }, 60_000);

  it('unticked by the person: only then it is removed', async () => {
    const { bodies, user } = await open(offered(false));
    await waitFor(() => expect(findBox()?.disabled).toBe(false));
    expect(findBox()?.checked).toBe(true);
    await user.click(findBox()!);
    await waitFor(() => expect(isOff(save())).toBe(false), { timeout: 10000 });
    await user.click(save());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ apex: 'none', port: 3000 });
  }, 60_000);

  it('no redirect to keep: no box, www only as before', async () => {
    await open(offered(false), 'none');
    expect(await screen.findByText(WWW_ONLY)).toBeTruthy();
    expect(findBox()).toBeNull();
  });
});
