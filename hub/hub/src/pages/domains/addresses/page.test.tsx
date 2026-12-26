// Vitest: free addresses on the Domains page. Hidden while the API has none; both ways offered to an account with nothing;
// a create with its key, checked as it is typed, ready later; a lost create sent again as it was; the wait said before a
// stop; and each state in plain words with what can be done about it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, chooseComputer, computerRuntime, computerRuntimeRoute, fixtureWorld, probeRoute, reply, type FixtureRequest } from '@core';
import { resetFixtureServer } from '../fixtures';
import page from '../page';
import pageStrings from '../strings.en.json';
import { limitsRetryMs } from './limits';
import type { Address, DomainReason } from './logic';
import { addressRoutes as routes } from './routes';
import strings from './strings.en.json';
import { noDomainText, noteOf, type Computers, type T } from './words';

// Whole forms filled key by key: slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  resetFixtureServer();
});

const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const starts = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const SLOW = { timeout: 20_000 };
const open = (state: string, path = '/domains/addresses', rules: unknown[] = []) => renderPage(page, { path, state, rules: rules as never });
const drawer = (name: string) => screen.findByRole('dialog', { name: starts(name) }, SLOW);
const button = (scope: HTMLElement, name: string) => within(scope).getAllByRole('button', { name }).at(-1)!;
const ask = async (name: string) => screen.findByRole('alertdialog', { name }, SLOW);

/** Picks atlas and, when no app of it is offered yet, types the port. */
const fill = async (user: ReturnType<typeof userEvent.setup>, form: HTMLElement) => {
  await user.click(within(form).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`) }));
  await user.click(await screen.findByRole('radio', { name: /atlas/ }, SLOW));
  await waitFor(() => expect((within(form).getByRole('textbox', { name: starts(strings['f.name']) }) as HTMLInputElement).value).toMatch(/^[a-z]+-[a-z]+-[a-z]+-\d\d$/), SLOW);
  const port = within(form).queryByRole('textbox', { name: starts(strings['f.port']) });
  if (port) await user.type(port, '3000');
};

describe('where free addresses show', () => {
  it('nowhere while they are switched off, and a link to them lands on the domains', async () => {
    await open('addressesOff');
    expect(await screen.findByText(pageStrings['empty.body'], undefined, SLOW)).toBeTruthy();
    expect(screen.queryByText(strings.title)).toBeNull();
  });
  it('nowhere on an API without them', async () => {
    await open('empty', '/domains');
    expect(await screen.findByText(pageStrings['empty.body'], undefined, SLOW)).toBeTruthy();
    expect(screen.queryByText(strings.title)).toBeNull();
  });
  it('with no domain and no address the empty state offers both', async () => {
    await open('addressesNone', '/domains');
    expect(await screen.findByText(strings['empty.domains'], undefined, SLOW)).toBeTruthy();
    expect(screen.getByRole('button', { name: strings.get })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: pageStrings['find.go'] }).length).toBeGreaterThan(0);
  });
  it('the numbers are the ones the API says', async () => {
    await open('addresses');
    expect(await screen.findByText(say('limit.usedOf', { used: 7, total: 25 }), undefined, SLOW)).toBeTruthy();
    expect(screen.getByText('21')).toBeTruthy();
  });
});

describe('creating one', () => {
  it('a typed name is checked, created with a key, and gets ready', async () => {
    const sent: FixtureRequest[] = [];
    await open('addressesNone', '/domains/addresses?new=1', [reply(routes.create, answers.ok(null), { when: (req) => { sent.push(req); return false; } })]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    await fill(user, form);
    const name = within(form).getByRole('textbox', { name: starts(strings['f.name']) });
    await user.clear(name);
    await user.type(name, 'taken-shop');
    expect(await within(form).findByText(strings['name.taken'], undefined, SLOW)).toBeTruthy();
    await user.clear(name);
    await user.type(name, 'corner-cafe');
    expect(await within(form).findByText(say('name.free', { host: 'corner-cafe.link.example' }), undefined, SLOW)).toBeTruthy();
    await user.click(button(form, strings['new.go']));
    const made = await drawer('corner-cafe.link.example');
    expect(within(made).getByText(strings['state.getting_ready'])).toBeTruthy();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.idem).toBeTruthy();
    expect(sent[0]!.body).toMatchObject({ label: 'corner-cafe', domain: 'link.example' });
  });

  it('starts on the computer open in the Hub', async () => {
    await open('addresses');
    act(() => void chooseComputer(fixtureWorld.computer('cedar')));
    await screen.findByRole('link', { name: 'corner-bakery.link.example' }, SLOW);
    await userEvent.click(button(document.body, strings.get));
    const form = await drawer(strings['new.title']);
    const picked = () => within(form).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`) });
    await waitFor(() => expect(picked()).toHaveTextContent('cedar'), SLOW);
    // What was shown first stays, whatever is opened in the Hub after it.
    act(() => void chooseComputer(fixtureWorld.computer('atlas')));
    expect(picked()).toHaveTextContent('cedar');
  });

  it('the app shown first stays when a later read finds another one', async () => {
    let found = [5173];
    const service = (port: number) => ({ port, program: 'node', protocol: 'tcp', ip: '0.0.0.0' });
    await open('addresses', '/domains/addresses?new=1', [reply(computerRuntimeRoute, () => ({ status: 200, body: { data: { runtime_info: { network_services: found.map(service), terminals: [], displays: [] } } } }))]);
    act(() => void chooseComputer(fixtureWorld.computer('atlas')));
    const form = await drawer(strings['new.title']);
    const opens = await within(form).findByRole('button', { name: /port 5173/ }, SLOW);
    found = [3000, 5173];
    await act(async () => { await computerRuntime.invalidate(); });
    await userEvent.click(opens);
    expect(await screen.findByRole('option', { name: /port 3000/ }, SLOW)).toBeTruthy();
    expect(screen.getByRole('option', { name: /port 5173/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('with every address in use it says so and nothing can be sent', async () => {
    await open('addressesFull', '/domains/addresses?new=1');
    const form = await drawer(strings['new.title']);
    expect((await within(form).findAllByText(say('limit.full', { total: 1 }), undefined, SLOW)).length).toBeGreaterThan(0);
    expect(isOff(button(form, strings['new.go']))).toBe(true);
  });
});

describe('what an address can\'t open', () => {
  it('a typed port of a built-in program says so and is not sent', async () => {
    const sent: FixtureRequest[] = [];
    await open('addressesNone', '/domains/addresses?new=1', [reply(routes.create, answers.ok(null), { when: (req) => { sent.push(req); return false; } })]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    await fill(user, form);
    const port = within(form).getByRole('textbox', { name: starts(strings['f.port']) });
    await user.clear(port);
    await user.type(port, '8501');
    expect(await within(form).findByText(strings['refusal.ADDRESS_PORT_RESERVED'], undefined, SLOW)).toBeTruthy();
    await user.click(button(form, strings['new.go']));
    expect(sent).toHaveLength(0);
    await user.clear(port);
    await user.type(port, '8500');
    await waitFor(() => expect(within(form).queryByText(strings['refusal.ADDRESS_PORT_RESERVED'])).toBeNull(), SLOW);
    await user.click(button(form, strings['new.go']));
    await waitFor(() => expect(sent).toHaveLength(1), SLOW);
  });

  it('a running app on such a port is listed with why, and the form starts on one that can be opened', async () => {
    await open('addressesApps', '/domains/addresses?new=1');
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    const opens = await within(form).findByRole('button', { name: /node, port 3000/ }, SLOW);
    await user.click(opens);
    const app = await screen.findByRole('option', { name: /streamlit, port 8501/ }, SLOW);
    expect(app).toHaveTextContent(strings['f.portReserved']);
    expect(app).toHaveAttribute('aria-disabled', 'true');
  });

  it('a port only the API knows as taken: its refusal in the same words', async () => {
    await open('addressesNone', '/domains/addresses?new=1', [reply(routes.create, answers.refused(400, 'ADDRESS_PORT_RESERVED'))]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    await fill(user, form);
    await user.click(button(form, strings['new.go']));
    expect(await within(form).findByText(strings['refusal.ADDRESS_PORT_RESERVED'], undefined, SLOW)).toBeTruthy();
  });

  it('a script path with % says what a path may hold', async () => {
    await open('addressesNone', '/domains/addresses?new=1');
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    await user.click(await within(form).findByRole('button', { name: new RegExp(strings['f.byPort']) }, SLOW));
    await user.click(await screen.findByRole('option', { name: strings['f.script'] }, SLOW));
    await user.type(await within(form).findByRole('textbox', { name: starts(strings['f.path']) }, SLOW), '/my%20script');
    expect(await within(form).findByText(strings['f.pathRule'], undefined, SLOW)).toBeTruthy();
  });
});

/** The numbers of the sample account, with these changed. */
const limitsBody = (o: Record<string, unknown>) => ({ statusCode: 200, data: {
  enabled: true, domains: [{ name: 'link.example', usable: true, reason: null, min_plan: 'free' }], plan: 'pro', total: 100, used: 7,
  changes_per_day: 100, changes_left: 80, next_change_at: null, new_names_per_month: 50, new_names_left: 40, next_new_name_at: null, ...o,
} });
const limitsRule = (o: Record<string, unknown>) => reply(routes.limits, answers.ok(limitsBody(o)));
/** atlas's address "team-dashboard" as the API answers it, with these fields changed: in the list and by itself. */
const served = (o: Record<string, unknown>) => {
  const a = {
    id: `ad_${'3'.padStart(24, '0')}`, url: 'https://team-dashboard.link.example/', domain: 'link.example', label: 'team-dashboard', state: 'live', state_reason: null, frozen_reason: null, enabled: true,
    dns: 'ready', target: { protocol: 'http', port: 8443 }, computer_id: fixtureWorld.computer('atlas').id, project_id: null, move: null, created_at: '2026-12-22T18:00:00.000Z', changed_at: '2026-12-22T18:00:00.000Z', ...o,
  };
  return [reply(routes.one, answers.ok({ statusCode: 200, data: a })), reply(routes.list, answers.ok({ statusCode: 200, data: { addresses: [a], next_cursor: null } }))];
};
/** The realm's projects, atlas's owned by another account. */
const atlasShared = reply(probeRoute, answers.ok({ data: { projects: fixtureWorld.projects.map((p) => ({ id: p.id, user_id: p.id === fixtureWorld.computer('atlas').project_id ? 'f'.repeat(24) : fixtureWorld.account.id })) } }));
const inMinutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
const patches = (sent: FixtureRequest[]) => reply(routes.update, answers.ok(null), { when: (req) => { sent.push(req); return false; } });
const EMPTY_TEXT = (key: keyof typeof strings) => starts(strings[key].split('{{at}}')[0]!);

describe('with every domain closed to new addresses', () => {
  it('the addresses there show and can be turned off and deleted; only a new one can\'t be made', async () => {
    await open('addressesNoNew');
    expect(await screen.findByRole('link', { name: 'corner-bakery.link.example' }, SLOW)).toBeTruthy();
    expect(isOff(button(document.body, strings.get))).toBe(true);
    expect(screen.getByText(`${strings['need.domainsFull']} ${strings['need.yoursKeep']}`)).toBeTruthy();
    const user = userEvent.setup();
    cleanup();
    await open('addressesNoNew', '/domains/addresses?address=corner-bakery.link.example');
    const edit = await drawer('corner-bakery.link.example');
    await user.click(button(edit, strings['act.off']));
    await user.click(button(await ask(say('off.title', { host: 'corner-bakery.link.example' })), strings['act.off']));
    expect(await within(edit).findByText(strings['state.off'], undefined, SLOW)).toBeTruthy();
    await user.click(button(edit, strings['act.delete']));
    await user.click(button(await ask(say('delete.title', { host: 'corner-bakery.link.example' })), strings['act.delete']));
    await waitFor(() => expect(screen.queryByText('corner-bakery.link.example')).toBeNull(), SLOW);
  });
  it('an access key that is not told how many there are asks its own list', async () => {
    await open('addressesNoNew', '/domains/addresses', [limitsRule({ enabled: false, domains: [], used: null, changes_left: null, new_names_left: null })]);
    expect(await screen.findByRole('link', { name: 'corner-bakery.link.example' }, SLOW)).toBeTruthy();
    cleanup();
    await open('addressesNone', '/domains/addresses', [limitsRule({ enabled: false, domains: [], used: null, changes_left: null, new_names_left: null })]);
    expect(await screen.findByText(pageStrings['empty.body'], undefined, SLOW)).toBeTruthy();
    expect(screen.queryByText(strings.title)).toBeNull();
  });
});

describe('when the limits can\'t be read', () => {
  const failing = reply(routes.limits, answers.pending5xx(503));
  it('the addresses there show all the same, with no new one', async () => {
    await open('addresses', '/domains/addresses', [failing]);
    expect(await screen.findByRole('link', { name: 'corner-bakery.link.example' }, SLOW)).toBeTruthy();
    expect(isOff(button(document.body, strings.get))).toBe(true);
  });
  it('an open address stays open while a change sends the failed read again', async () => {
    await open('addresses', '/domains/addresses?address=summer-menu.link.example', [failing]);
    const edit = await drawer('summer-menu.link.example');
    await userEvent.click(button(edit, strings['act.on']));
    expect(await within(edit).findByText(strings['state.live'], undefined, SLOW)).toBeTruthy();
    expect(edit.isConnected).toBe(true);
  });
  it('and with none known, a link to them says so and offers Retry', async () => {
    await open('addressesNone', '/domains/addresses', [failing]);
    expect(await screen.findByRole('button', { name: /Retry|Try again/ }, SLOW)).toBeTruthy();
  });
});

describe('when the limits are read too often (429)', () => {
  const tooMany = { status: 429, headers: { 'retry-after': '1' }, body: { statusCode: 429, error: 'RATE_LIMIT_EXCEEDED', message: 'RATE_LIMIT_EXCEEDED' } };
  it('the last known numbers stay, with no error, and a new address can still be asked for', async () => {
    let asked = 0;
    await open('addresses', '/domains/addresses?address=corner-bakery.link.example', [reply(routes.limits, tooMany, { when: () => (asked += 1) > 1 })]);
    const edit = await drawer('corner-bakery.link.example');
    const user = userEvent.setup();
    await user.click(button(edit, strings['act.off']));
    await user.click(button(await ask(say('off.title', { host: 'corner-bakery.link.example' })), strings['act.off']));
    expect(await within(edit).findByText(strings['state.off'], undefined, SLOW)).toBeTruthy();
    await waitFor(() => expect(asked).toBeGreaterThan(1), SLOW);
    await user.click(button(edit, strings.close));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
    expect(screen.getByText(say('limit.usedOf', { used: 7, total: 25 }))).toBeTruthy();
    expect(isOff(button(document.body, strings.get))).toBe(false);
    expect(screen.queryByRole('button', { name: /Retry|Try again/ })).toBeNull();
  });
  it('with nothing known yet a link says it could not be read, never that there are none, and comes back by itself', async () => {
    let asked = 0;
    await open('addressesNone', '/domains/addresses', [reply(routes.limits, tooMany, { when: () => (asked += 1) === 1 })]);
    expect(await screen.findByRole('button', { name: /Retry|Try again/ }, SLOW)).toBeTruthy();
    expect(screen.queryByText(pageStrings['empty.body'])).toBeNull();
    expect(await screen.findByText(strings['empty.title'], undefined, SLOW)).toBeTruthy();
    // One read for all who show the limits, not one each.
    expect(asked).toBeLessThan(4);
  });
  it('only that answer is asked again by itself, not at once and not after hours', () => {
    expect(limitsRetryMs({ status: 429, retryAfter: 1 })).toBe(5_000);
    expect(limitsRetryMs({ status: 429 })).toBe(30_000);
    expect(limitsRetryMs({ status: 429, retryAfter: 3600 })).toBe(120_000);
    for (const status of [403, 404, 500, 503]) expect(limitsRetryMs({ status })).toBe(false);
  });
});

it('a change refused because of many writes of any kind says to try again in a minute', async () => {
  await open('addresses', '/domains/addresses?address=summer-menu.link.example', [reply(routes.update, { status: 429, body: { statusCode: 429, error: 'WRITE_SLOWDOWN', message: 'WRITE_SLOWDOWN' } })]);
  const edit = await drawer('summer-menu.link.example');
  await userEvent.click(button(edit, strings['act.on']));
  expect(await within(edit).findByText(strings['refusal.RATE_LIMIT_EXCEEDED'], undefined, SLOW)).toBeTruthy();
});

describe('many changes in a short time, with changes left', () => {
  it('turning on and another app stay possible, and the question before a stop says nothing of a wait', async () => {
    const sent: FixtureRequest[] = [];
    await open('addresses', '/domains/addresses?address=summer-menu.link.example', [limitsRule({ next_change_at: inMinutes(40) }), patches(sent)]);
    const user = userEvent.setup();
    const edit = await drawer('summer-menu.link.example');
    const port = await within(edit).findByRole('textbox', { name: starts(strings['f.port']) }, SLOW);
    await user.clear(port);
    await user.type(port, '5000');
    await waitFor(() => expect(isOff(button(edit, strings['edit.save']))).toBe(false), SLOW);
    expect(isOff(button(edit, strings['act.on']))).toBe(false);
    await user.click(button(edit, strings['act.delete']));
    const q = await ask(say('delete.title', { host: 'summer-menu.link.example' }));
    expect(within(q).getByText(strings['delete.body'])).toBeTruthy();
    await user.click(within(q).getByRole('button', { name: /Cancel/ }));
    await user.click(button(edit, strings['act.on']));
    await waitFor(() => expect(sent.map((r) => r.body)).toEqual([{ enabled: true }]), SLOW);
  });
  it('a new address waits, and says for how long', async () => {
    await open('addresses', '/domains/addresses?new=1', [limitsRule({ next_change_at: inMinutes(40) })]);
    const form = await drawer(strings['new.title']);
    expect((await within(form).findAllByText(EMPTY_TEXT('limit.soon'), undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(form).queryByText(EMPTY_TEXT('limit.wait'))).toBeNull();
    expect(isOff(button(form, strings['new.go']))).toBe(true);
  });
  it('the numbers are read again once a wait is over', async () => {
    let reads = 0;
    const data = (left: number, next: string | null) => ({ statusCode: 200, data: {
      enabled: true, domains: [{ name: 'link.example', usable: true, reason: null, min_plan: 'free' }], plan: 'pro', total: 100, used: 7,
      changes_per_day: 100, changes_left: left, next_change_at: next, new_names_per_month: 50, new_names_left: 40, next_new_name_at: null,
    } });
    await open('addresses', '/domains/addresses', [reply(routes.limits, () => ({ status: 200, body: (reads += 1) === 1 ? data(0, new Date(Date.now() + 1_000).toISOString()) : data(63, null) }))]);
    expect(await screen.findByText('63', undefined, SLOW)).toBeTruthy();
  });
});

describe('another computer for a picked app', () => {
  it('sends the port that was picked, also when the apps of the new computer can\'t be read', async () => {
    const sent: FixtureRequest[] = [];
    const cedar = fixtureWorld.computer('cedar').id;
    await open('addressesApps', '/domains/addresses?address=team-dashboard.link.example', [
      reply(routes.one, answers.ok({ statusCode: 200, data: {
        id: `ad_${'3'.padStart(24, '0')}`, url: 'https://team-dashboard.link.example/', domain: 'link.example', label: 'team-dashboard', state: 'live', state_reason: null, frozen_reason: null, enabled: true,
        dns: 'ready', target: { protocol: 'http', port: 8443 }, computer_id: fixtureWorld.computer('atlas').id, project_id: null, move: null, created_at: '2026-12-22T18:00:00.000Z', changed_at: '2026-12-22T18:00:00.000Z',
      } })),
      reply(computerRuntimeRoute, answers.pending5xx(503), { when: (req) => req.path.includes(cedar) }),
      patches(sent),
    ]);
    const user = userEvent.setup();
    const edit = await drawer('team-dashboard.link.example');
    await user.click(await within(edit).findByRole('button', { name: new RegExp(strings['f.byPort']) }, SLOW));
    await user.click(await screen.findByRole('option', { name: /node, port 3000/ }, SLOW));
    await user.click(within(edit).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`) }));
    await user.click(await screen.findByRole('radio', { name: /cedar/ }, SLOW));
    await waitFor(() => expect(isOff(button(edit, strings['edit.save']))).toBe(false), SLOW);
    await user.click(button(edit, strings['edit.save']));
    await waitFor(() => expect(sent.map((r) => r.body)).toEqual([{ target: { protocol: 'http', port: 3000 }, computer_id: cedar }]), SLOW);
  });
});

describe('changing an address while it moves', () => {
  const MOVING = '/domains/addresses?address=team-dashboard.link.example';
  const pickComputer = async (user: ReturnType<typeof userEvent.setup>, edit: HTMLElement, name: RegExp) => {
    await user.click(within(edit).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`) }));
    await user.click(await screen.findByRole('radio', { name }, SLOW));
  };
  it('another app has to wait for the end of the move', async () => {
    await open('addresses', MOVING);
    const edit = await drawer('team-dashboard.link.example');
    const opens = await within(edit).findByRole('button', { name: new RegExp(strings['f.opens']) }, SLOW);
    await waitFor(() => expect(isOff(opens)).toBe(true), SLOW);
  });
  it('back to the old computer sends the app that is shown, so the old one does not come back', async () => {
    const sent: FixtureRequest[] = [];
    await open('addresses', MOVING, [patches(sent)]);
    const user = userEvent.setup();
    const edit = await drawer('team-dashboard.link.example');
    await pickComputer(user, edit, /cedar/);
    await waitFor(() => expect(isOff(button(edit, strings['edit.save']))).toBe(false), SLOW);
    await user.click(button(edit, strings['edit.save']));
    await waitFor(() => expect(sent.map((r) => r.body)).toEqual([{ target: { protocol: 'https', port: 8443 }, computer_id: fixtureWorld.computer('cedar').id }]), SLOW);
  });
});

describe('while no new address is possible', () => {
  it('the form says it is for now, never that the plan is too small', async () => {
    await open('addressesClosed', '/domains/addresses?new=1');
    const form = await drawer(strings['new.title']);
    expect((await within(form).findAllByText(strings['need.domainsFull'], undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(form).queryByText(strings['need.noDomain'])).toBeNull();
    expect(isOff(button(form, strings['new.go']))).toBe(true);
  });
  it('only a plan too small for every domain is said as that', () => {
    const t = ((key: string) => key) as unknown as T;
    const domain = (reason: DomainReason | null) => ({ name: 'link.example', usable: reason === null, reason, minPlan: null });
    expect(noDomainText(t, [domain('plan'), domain(null)])).toBeUndefined();
    expect(noDomainText(t, [domain('plan'), domain('plan')])).toBe('need.noDomain');
    for (const reason of ['full', 'unavailable', 'other'] as const) expect(noDomainText(t, [domain('plan'), domain(reason)])).toBe('need.domainsFull');
  });
  it('a check or a random name refused for it says so at the name, and nothing is sent', async () => {
    const sent: FixtureRequest[] = [];
    const full = answers.refused(503, 'ADDRESS_DOMAIN_FULL');
    await open('addressesNone', '/domains/addresses?new=1', [
      reply(routes.suggest, full), reply(routes.availability, full), reply(routes.create, answers.ok(null), { when: (req) => { sent.push(req); return false; } }),
    ]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    expect(await within(form).findByText(strings['refusal.ADDRESS_DOMAIN_FULL'], undefined, SLOW)).toBeTruthy();
    await user.type(within(form).getByRole('textbox', { name: starts(strings['f.name']) }), 'corner-cafe');
    await user.type(within(form).getByRole('textbox', { name: starts(strings['f.port']) }), '3000');
    expect(await within(form).findByText(strings['refusal.ADDRESS_DOMAIN_FULL'], undefined, SLOW)).toBeTruthy();
    await user.click(button(form, strings['new.go']));
    expect(sent).toHaveLength(0);
  });
  it('no name could be suggested, for any other reason: it says so, and a typed one is created', async () => {
    await open('addressesNone', '/domains/addresses?new=1', [reply(routes.suggest, answers.refused(429, 'RATE_LIMIT_EXCEEDED'))]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    expect(await within(form).findByText(strings['refusal.ADDRESS_NAME_GENERATION_FAILED'], undefined, SLOW)).toBeTruthy();
    await user.click(within(form).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`) }));
    await user.click(await screen.findByRole('radio', { name: /atlas/ }, SLOW));
    await user.type(within(form).getByRole('textbox', { name: starts(strings['f.name']) }), 'corner-cafe');
    const port = within(form).queryByRole('textbox', { name: starts(strings['f.port']) });
    if (port) await user.type(port, '3000');
    expect(await within(form).findByText(say('name.free', { host: 'corner-cafe.link.example' }), undefined, SLOW)).toBeTruthy();
    await user.click(button(form, strings['new.go']));
    expect(await drawer('corner-cafe.link.example')).toBeTruthy();
  });
});

describe('a plan that no domain takes', () => {
  const small = limitsRule({ domains: [{ name: 'link.example', usable: false, reason: 'plan', min_plan: 'pro' }], plan: 'free', total: 1, used: 0 });
  it('Your domains does not offer what can\'t be sent', async () => {
    await open('addressesNone', '/domains', [small]);
    // The tab shows, so the limits are read.
    expect(await screen.findByRole('tab', { name: strings.title }, SLOW)).toBeTruthy();
    expect(await screen.findByText(pageStrings['empty.body'], undefined, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings.get })).toBeNull();
    expect(screen.queryByText(strings['empty.domains'])).toBeNull();
  });
  it('the addresses and the form say so, with the way to the plans', async () => {
    await open('addressesNone', '/domains/addresses', [small]);
    expect(await screen.findByRole('link', { name: strings['limit.plans'] }, SLOW)).toBeTruthy();
    cleanup();
    await open('addressesNone', '/domains/addresses?new=1', [small]);
    expect(await within(await drawer(strings['new.title'])).findByRole('link', { name: strings['limit.plans'] }, SLOW)).toBeTruthy();
  });
});

describe('a computer in a project shared with this account', () => {
  const atlasRow = async (user: ReturnType<typeof userEvent.setup>, scope: HTMLElement) => {
    await user.click(within(scope).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`) }));
    return screen.findByRole('radio', { name: /atlas/ }, SLOW);
  };
  it('can\'t be picked for a new address, says why, and is not what the form starts on', async () => {
    await open('addresses', '/domains/addresses', [atlasShared]);
    act(() => void chooseComputer(fixtureWorld.computer('atlas')));
    await screen.findByRole('link', { name: 'corner-bakery.link.example' }, SLOW);
    const user = userEvent.setup();
    await user.click(button(document.body, strings.get));
    const form = await drawer(strings['new.title']);
    const row = await atlasRow(user, form);
    await waitFor(() => expect(row).toHaveAttribute('aria-disabled', 'true'), SLOW);
    expect(screen.getAllByText(strings['refusal.ADDRESS_OWNER_ONLY']).length).toBeGreaterThan(0);
    expect(within(form).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`), hidden: true })).not.toHaveTextContent('atlas');
  });
  it('nor for an address that is there', async () => {
    await open('addresses', '/domains/addresses?address=signup-form.link.example', [atlasShared]);
    const row = await atlasRow(userEvent.setup(), await drawer('signup-form.link.example'));
    await waitFor(() => expect(row).toHaveAttribute('aria-disabled', 'true'), SLOW);
  });
  it('with the owners not known every computer can be picked', async () => {
    await open('addresses', '/domains/addresses?new=1', [reply(probeRoute, answers.pending5xx(503))]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    const row = await atlasRow(user, form);
    expect(row).not.toHaveAttribute('aria-disabled', 'true');
    await user.click(row);
    await waitFor(() => expect(within(form).getByRole('button', { name: new RegExp(`${strings['f.computer']}$`) })).toHaveTextContent('atlas'), SLOW);
  });
});

describe('before an address stops opening', () => {
  it('with no change left it says when it can be turned on again, and still turns off', async () => {
    await open('addressesNoChanges', '/domains/addresses?address=corner-bakery.link.example');
    const user = userEvent.setup();
    const d = await drawer('corner-bakery.link.example');
    await user.click(await within(d).findByRole('button', { name: strings['act.off'] }));
    const q = await ask(say('off.title', { host: 'corner-bakery.link.example' }));
    expect(within(q).getByText(starts(strings['off.wait'].split('{{at}}')[0]!))).toBeTruthy();
    await user.click(within(q).getByRole('button', { name: strings['act.off'] }));
    expect(await within(await drawer('corner-bakery.link.example')).findByText(strings['note.off'], undefined, SLOW)).toBeTruthy();
  });
  it('with changes left it says only what happens', async () => {
    await open('addresses', '/domains/addresses?address=corner-bakery.link.example');
    const user = userEvent.setup();
    const d = await drawer('corner-bakery.link.example');
    await user.click(await within(d).findByRole('button', { name: strings['act.delete'] }));
    const q = await ask(say('delete.title', { host: 'corner-bakery.link.example' }));
    expect(q).toHaveTextContent(strings['delete.body']);
    expect(within(q).queryByText(starts(strings['delete.wait'].split('{{at}}')[0]!))).toBeNull();
    await user.click(within(q).getByRole('button', { name: strings['act.delete'] }));
    await waitFor(() => expect(screen.queryByText('corner-bakery.link.example')).toBeNull(), SLOW);
  });
  it.each(['off', 'detach', 'delete'] as const)('%s: it stops opening and open connections stay, said with changes left and with none', async (kind) => {
    for (const state of ['addresses', 'addressesNoChanges']) {
      await open(state, '/domains/addresses?address=corner-bakery.link.example');
      await userEvent.click(button(await drawer('corner-bakery.link.example'), strings[`act.${kind}`]));
      const q = await ask(say(`${kind}.title`, { host: 'corner-bakery.link.example' }));
      expect(q).toHaveTextContent(kind === 'off' && state === 'addresses' ? strings['off.body'] : /It stops opening/);
      expect(q).toHaveTextContent(strings['stop.open']);
      cleanup();
    }
  });
  it('who can\'t undo it is told in every language that it stops opening', () => {
    const files = Object.entries(import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' }));
    expect(files).toHaveLength(12);
    for (const [file, words] of files) {
      // "It stops opening", as the question before taking it off says it with changes left.
      const stops = words['detach.body']!.split(/[.。]/)[0]!;
      for (const key of ['off.wait', 'detach.wait', 'delete.wait', 'limit.last', 'delete.body']) expect(words[key]!.startsWith(stops), `${file} ${key}`).toBe(true);
    }
  });
  it('on no computer nothing is open, so nothing is said of it', async () => {
    await open('addresses', '/domains/addresses?address=photo-wall.link.example');
    await userEvent.click(button(await drawer('photo-wall.link.example'), strings['act.delete']));
    expect(await ask(say('delete.title', { host: 'photo-wall.link.example' }))).not.toHaveTextContent(strings['stop.open']);
  });
  it('no language names a time for it', () => {
    const files = Object.entries(import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' }));
    expect(files).toHaveLength(12);
    for (const [file, words] of files) {
      for (const key of ['about.off.a', 'note.off', 'stop.open', ...['off', 'detach', 'delete'].flatMap((k) => [`${k}.body`, `${k}.frozen`])]) {
        expect(words[key], `${file} ${key}`).toBeTruthy();
        expect(words[key], `${file} ${key}`).not.toMatch(/\p{Nd}/u);
      }
    }
  });
  it('the changes left are read again for the question: used up elsewhere, it says when it can be undone', async () => {
    let left = 80;
    await open('addresses', '/domains/addresses?address=corner-bakery.link.example', [
      reply(routes.limits, () => ({ status: 200, body: limitsBody({ changes_left: left, next_change_at: left ? null : inMinutes(300) }) })),
    ]);
    const d = await drawer('corner-bakery.link.example');
    left = 0;
    await userEvent.click(button(d, strings['act.off']));
    const q = await ask(say('off.title', { host: 'corner-bakery.link.example' }));
    expect(await within(q).findByText(EMPTY_TEXT('off.wait'), undefined, SLOW)).toBeTruthy();
  });
});

describe('the words in every language', () => {
  const files = Object.entries(import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' }));
  it('the changes left are of any 24 hours, never "today"', () => {
    expect(files).toHaveLength(12);
    for (const [file, words] of files)
      for (const key of ['limit.changes', 'limit.line'])
        expect(words[key], `${file} ${key}`).not.toMatch(/today|heute|\bhoy\b|aujourd|hari ini|oggi|今日|本日|오늘|hoje|bugün|今天|اليوم/i);
  });
  // Measured on 24 Dec 2026: 172 to 296 seconds from the press until the address opened.
  it('getting ready says how long it usually takes: 3 to 5 minutes, never an exact time', () => {
    for (const [file, words] of files)
      for (const key of ['note.getting_ready', 'line.getting_ready'])
        expect(words[key]!.match(/\p{Nd}+/gu), `${file} ${key}`).toEqual(['3', '5']);
  });
  it('what counts as a change names moving an address and taking it off its computer', () => {
    const names: Record<string, [string, string]> = {
      ar: ['نقله', 'إزالته'], de: ['umziehen', 'lösen'], en: ['moving', 'taking it off'], es: ['mudarla', 'quitarla'], fr: ['déplacer', 'retirer'],
      id: ['memindahkan', 'melepas'], it: ['spostarlo', 'toglierlo'], ja: ['移動', '外す'], ko: ['이동', '떼기'], 'pt-BR': ['mudá-lo', 'tirá-lo'],
      tr: ['taşımak', 'çıkarmak'], 'zh-Hans': ['迁移', '移除'],
    };
    for (const [file, words] of files) {
      // The first sentence is the list; the second one names taking off for another reason.
      const list = words['about.count.a']!.split(/[.。]/)[0]!;
      for (const word of names[/strings\.(.+)\.json/.exec(file)![1]!]!) expect(list, file).toContain(word);
    }
  });
});

it('the numbers on an open page are read again every minute', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let reads = 0;
  await open('addresses', '/domains/addresses', [reply(routes.limits, () => { reads += 1; return { status: 200, body: limitsBody({ changes_left: 80 }) }; })]);
  expect(await screen.findByText('80', undefined, SLOW)).toBeTruthy();
  const before = reads;
  await act(() => vi.advanceTimersByTimeAsync(62_000));
  expect(reads).toBeGreaterThan(before);
});

describe('each state', () => {
  it('stopped by Hoody: the reason, support, and no change but the ones that stop it', async () => {
    await open('addresses', '/domains/addresses?address=login-helper.link.example');
    const d = await drawer('login-helper.link.example');
    expect(within(d).getByText(say('note.frozen', { reason: 'It looked like a sign-in page of another company.' }))).toBeTruthy();
    expect(within(d).getByRole('link', { name: strings.support })).toBeTruthy();
    expect(isOff(button(d, strings['edit.save']))).toBe(true);
    expect(isOff(button(d, strings['act.delete']))).toBe(false);
  });
  it('stopped by Hoody: deleting it promises no way back', async () => {
    await open('addresses', '/domains/addresses?address=login-helper.link.example');
    const user = userEvent.setup();
    const edit = await drawer('login-helper.link.example');
    await user.click(button(edit, strings['act.delete']));
    const q = await ask(say('delete.title', { host: 'login-helper.link.example' }));
    expect(within(q).getByText(strings['delete.frozen'])).toBeTruthy();
  });
  it.each(['off', 'detach'] as const)('stopped by Hoody: the question before %s promises nothing that is not possible', async (kind) => {
    await open('addresses', '/domains/addresses?address=login-helper.link.example');
    await userEvent.click(button(await drawer('login-helper.link.example'), strings[`act.${kind}`]));
    expect(within(await ask(say(`${kind}.title`, { host: 'login-helper.link.example' }))).getByText(strings[`${kind}.frozen`])).toBeTruthy();
  });
  it.each([
    ['detached', { state: 'detached', computer_id: null }, 'note.detached'],
    ['suspended', { state: 'suspended' }, 'note.suspendedOff'],
  ] as const)('%s and turned off by its owner: it stays off, and nothing says it opens again', async (_, o, note) => {
    await open('addresses', '/domains/addresses?address=team-dashboard.link.example', served({ ...o, enabled: false }));
    const d = await drawer('team-dashboard.link.example');
    expect(await within(d).findByText(`${strings[note]} ${strings['note.staysOff']}`, undefined, SLOW)).toBeTruthy();
    expect(d).not.toHaveTextContent(strings['note.suspended']);
  });
  it('off with a move still being prepared: it says so, and both the move and the stop can be taken back', async () => {
    const move = { phase: 'preparing', from_computer_id: fixtureWorld.computer('cedar').id, to_computer_id: fixtureWorld.computer('atlas').id, started_at: '2026-12-22T18:00:00.000Z', grace_until: null, can_cancel: true, reason: null };
    const moving = served({ state: 'off', state_reason: 'owner', enabled: false, move });
    await open('addresses', '/domains/addresses?address=team-dashboard.link.example', moving);
    const d = await drawer('team-dashboard.link.example');
    expect(await within(d).findByText(`${strings['note.off']} ${strings['note.movePending']}`, undefined, SLOW)).toBeTruthy();
    for (const act of ['act.cancel', 'act.on'] as const) expect(isOff(button(d, strings[act]))).toBe(false);
    cleanup();
    await open('addresses', '/domains/addresses', moving);
    const row = (await screen.findByText('team-dashboard.link.example', undefined, SLOW)).closest('tr') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: /Row actions/ }));
    const menu = await screen.findByRole('menu', undefined, SLOW);
    for (const act of ['act.cancel', 'act.on'] as const) expect(within(menu).getByRole('menuitem', { name: strings[act] })).not.toHaveAttribute('aria-disabled', 'true');
  });
  it('moving: taken back while it can be', async () => {
    await open('addresses', '/domains/addresses?address=team-dashboard.link.example');
    const user = userEvent.setup();
    const d = await drawer('team-dashboard.link.example');
    expect(await within(d).findByText(say('note.moving', { from: 'cedar', to: 'atlas' }), undefined, SLOW)).toBeTruthy();
    await user.click(within(d).getByRole('button', { name: strings['act.cancel'] }));
    await waitFor(() => expect(within(d).queryByRole('button', { name: strings['act.cancel'] })).toBeNull(), SLOW);
    expect(await within(d).findByText(strings['state.live'], undefined, SLOW)).toBeTruthy();
  });
  it('moving with a computer this realm does not show: said without its name', () => {
    const t = ((key: string) => key) as unknown as T;
    const moving = (phase: 'preparing' | 'switching', from: string | null, to: string | null) =>
      ({ state: 'live', move: { phase, from, to, canCancel: false, reason: null } }) as unknown as Address;
    const known = new Map([['a', { name: 'atlas' }], ['b', { name: 'cedar' }]]) as unknown as Computers['byId'];
    expect(noteOf(t, moving('preparing', 'a', 'b'), known)).toBe('note.moving');
    for (const [from, to] of [[null, 'b'], ['a', null], [null, null], ['a', 'z']] as const) expect(noteOf(t, moving('preparing', from, to), known)).toBe('note.movingOther');
    expect(noteOf(t, moving('switching', null, 'b'), known)).toBe('note.finishing');
    expect(noteOf(t, moving('switching', 'a', null), known)).toBe('note.finishingOther');
  });
  it('on no computer: says so and keeps the name', async () => {
    await open('addresses', '/domains/addresses?address=photo-wall.link.example');
    expect(within(await drawer('photo-wall.link.example')).getByText(strings['note.detached'])).toBeTruthy();
  });
});

describe('a change whose answer was lost', () => {
  it('is held; Check again finds what went through', async () => {
    await open('addressesLost', '/domains/addresses?address=corner-bakery.link.example');
    const user = userEvent.setup();
    await user.click(await within(await drawer('corner-bakery.link.example')).findByRole('button', { name: strings['act.off'] }));
    await user.click(within(await ask(say('off.title', { host: 'corner-bakery.link.example' }))).getByRole('button', { name: strings['act.off'] }));
    // Core reads back by itself first; when that proves it, the band never stays.
    expect((await screen.findAllByText(strings['note.off'], undefined, SLOW)).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByText(say('held.set', { host: 'corner-bakery.link.example' }))).toBeNull(), SLOW);
  });
  it('a create is sent again as it was, with its own key', async () => {
    const sent: FixtureRequest[] = [];
    await open('addressesHeld', '/domains/addresses?new=1', [reply(routes.create, answers.ok(null), { when: (req) => { sent.push(req); return false; } })]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    await fill(user, form);
    await user.click(button(form, strings['new.go']));
    await user.click(await within(form).findByRole('button', { name: strings['new.again'] }, SLOW));
    await waitFor(() => expect(sent.length).toBeGreaterThan(1), SLOW);
    expect(sent[1]!.idem).toBe(sent[0]!.idem);
    expect(sent[1]!.body).toEqual(sent[0]!.body);
  });
  it('one that went through and is no longer tracked: the same name says it is theirs, and no second one is made', async () => {
    let gaveUp = false;
    // Core's own read-back would find it: the list can't be read until the person gave up on it.
    await open('addressesLost', '/domains/addresses?new=1', [reply(routes.list, answers.pending5xx(503), { when: () => !gaveUp })]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    await fill(user, form);
    const field = () => within(form).getByRole('textbox', { name: starts(strings['f.name']) }) as HTMLInputElement;
    const label = field().value;
    await user.click(button(form, strings['new.go']));
    await within(form).findByRole('button', { name: strings['new.again'] }, SLOW);
    await user.click(within(form).getAllByRole('button', { name: /Stop tracking/ })[0]!);
    await user.click(button(await screen.findByRole('alertdialog', undefined, SLOW), 'Stop tracking anyway'));
    await waitFor(() => expect(isOff(button(form, strings['new.go']))).toBe(false), SLOW);
    gaveUp = true;
    await user.click(button(form, strings['new.go']));
    expect(await within(form).findByText(strings['name.yours'], undefined, SLOW)).toBeTruthy();
    expect(field().value).toBe(label);
    expect(within(form).getByText(strings['refusal.ADDRESS_NAME_TAKEN'])).toBeTruthy();
    await user.click(button(form, strings['new.go']));
    cleanup();
    await open('addressesLost');
    expect(await screen.findAllByText(`${label}.link.example`, undefined, SLOW)).toHaveLength(1);
  });
  it('a repeat refused for its name ends the first try: the form is back and takes another name', async () => {
    let tries = 0;
    await open('addressesNone', '/domains/addresses?new=1', [reply(routes.create, () => ((tries += 1) === 1 ? answers.pending5xx(502) : answers.refused(409, 'ADDRESS_NAME_TAKEN')), { when: () => tries < 2 })]);
    const user = userEvent.setup();
    const form = await drawer(strings['new.title']);
    await fill(user, form);
    await user.click(button(form, strings['new.go']));
    await user.click(await within(form).findByRole('button', { name: strings['new.again'] }, SLOW));
    expect(await within(form).findByText(strings['refusal.ADDRESS_NAME_TAKEN'], undefined, SLOW)).toBeTruthy();
    const name = await within(form).findByRole('textbox', { name: starts(strings['f.name']) }, SLOW);
    await user.clear(name);
    await user.type(name, 'corner-cafe');
    expect(await within(form).findByText(say('name.free', { host: 'corner-cafe.link.example' }), undefined, SLOW)).toBeTruthy();
    await user.click(button(form, strings['new.go']));
    expect(await drawer('corner-cafe.link.example')).toBeTruthy();
  });
});
