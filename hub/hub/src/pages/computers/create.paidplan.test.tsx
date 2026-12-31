// Get a computer on a paid plan's server. The servers list (GET /servers) holds rentals and the free slice, never a paid
// plan's server (it has no rental): the drawer also offers the server of each live paid subscription, read by its id for
// its size and room. A plan that is being set up, on hold, owing a payment, closed or deleted offers nothing, as a
// rental that is not active. A server in both lists is offered once. A failed subscriptions read leaves the servers list
// working alone, and never says "no server" when it cannot know.
// With no computer yet, a paid plan or a live rental is never told a free-server reason: a live one offers Get a
// computer, a plan being set up says so (and moves on by itself once it is ready), and paid reads that fail are unknown.
import { fixtureWorld, paidSetupPoll } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import type * as Data from './data';
import { planBought, projectSends, subsReads } from './fixtures';
import linkStrings from '../../kit/controls/Link.strings.en.json';
import serverWords from '@kit/states/strings.en.json';
import { links as billingLinks } from '../billing/links';
import { findPicker, optionsOf } from './create.testkit';
import page from './page';
import strings from './strings.en.json';

const sent = vi.hoisted(() => ({ calls: [] as { project: string; body: Record<string, unknown> }[] }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const m = {
    mutateAsync: (v: { project: string; body: Record<string, unknown> }) => {
      sent.calls.push(v);
      return Promise.resolve({ outcome: 'done' as const });
    },
  };
  return { ...real, useCreate: () => m };
});

const T = 20000;
const W = fixtureWorld;
const FRA7 = W.servers.find((x) => x.name === 'fra-7')!;
const FREE = W.servers.find((x) => x.free)!;
const serverRow = (d: HTMLElement) => d.querySelector('[data-create-row="server"]') as HTMLElement;
const go = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.go'] });
const off = (el: HTMLElement) => el.matches(':disabled, [aria-disabled="true"]');
const selected = async (d: HTMLElement, name: string) => {
  const field = await findPicker(serverRow(d), strings['field.server']);
  await vi.waitFor(() => expect(field).toHaveTextContent(name), { timeout: T });
};
/** The review's one line: the server's city and the project close the form once everything is chosen. */
const reviewed = (d: HTMLElement) => within(d).findByText(new RegExp(` · ${strings['create.imageFixed']} · `), {}, { timeout: T });
/** A link that opens beside the window says so after its words. */
const beside = (words: string) => `${words} ${linkStrings['ext.newTab']}`;

async function open(state: string) {
  await renderPage(page, { path: '/computers?get=1', state });
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
}

/** The Where-it-runs server list options, by their text. */
const serverOptions = (d: HTMLElement) => optionsOf(d, strings['field.server']);

beforeEach(() => {
  sent.calls.length = 0;
});

describe('Get a computer: a paid plan is the only server', () => {
  it('offers the plan\'s server, picks it, shows a review, and Get computer sends it', async () => {
    const d = await open('paidOnly');
    await selected(d, FRA7.display_name);
    await reviewed(d);
    expect(d).not.toHaveTextContent(strings['create.noServers']);
    expect(off(go(d))).toBe(false);
    const rows = await serverOptions(d);
    expect(rows.filter((r) => r.includes(FRA7.display_name))).toHaveLength(1);
    await userEvent.click(go(d));
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1), { timeout: T });
    expect(sent.calls[0]!.body.server_id).toBe(FRA7.id);
  }, 60000);

  it('the server\'s own read failing still offers it (its room is unknown, never full)', async () => {
    const d = await open('paidOnlyOneDown');
    await selected(d, FRA7.display_name);
    expect(off(go(d))).toBe(false);
    // The subscription still carries the plan limits when the live capacity read fails.
    expect(serverRow(d)).toHaveTextContent(/vCPU/);
    expect(serverRow(d)).not.toHaveTextContent(strings['srv.capFull']);
  }, 60000);

  it.each(['paidOnlyClosed', 'paidOnlyWiped'])('%s: the plan\'s server is not offered; the free one, which nobody has claimed, is, in the place of the form', async (state) => {
    const d = await open(state);
    expect(await within(d).findByRole('link', { name: serverWords['availability.claim'] }, { timeout: T })).toBeInTheDocument();
    expect(d).not.toHaveTextContent(FRA7.display_name);
    expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
  }, 60000);

  it.each([
    ['paidOnlySettingUp', 'create.paidSettingUp', 'create.paidCheckLater'],
    // Just bought: the plan names no server yet. Still "being set up", never "You have no server yet".
    ['paidOnlyUnplaced', 'create.paidSettingUp', 'create.paidCheckLater'],
    ['createPaidBusy', 'create.paidBusy', 'create.paidCheckLater'],
    ['createPaidStuck', 'create.paidStuck', 'create.sum.fixPaidStuck'],
    ['createPaidEnded', 'create.paidEnded', 'create.sum.fixPaidEnded'],
    ['paidOnlyHeld', 'create.paidHeld', 'create.sum.fixPaidBilling'],
    ['paidOnlyPastDue', 'create.paidPastDue', 'create.sum.fixPaidPay'],
  ] as const)('%s: the paid server is not offered and the Server row says why, never "no server" or "get a new server"', async (state, mark, fix) => {
    const d = await open(state);
    await vi.waitFor(() => expect(serverRow(d)).toHaveTextContent(strings[mark]), { timeout: T });
    expect(serverRow(d)).toHaveTextContent(strings[fix]);
    expect(within(d).queryByText(new RegExp(` · ${strings['create.imageFixed']} · `))).toBeNull();
    expect(d).not.toHaveTextContent(strings['create.noServers']);
    // No way to a new server is offered in its place (the Server list holds none, so it does not open).
    expect(d).not.toHaveTextContent(strings['create.newServer']);
    expect(off(go(d))).toBe(true);
  }, 60000);

  // A payment due is paid in Billing: the Server row says so with a link there, never "Start it again" (the hold's words).
  it('a payment due: the Server row links to Billing to pay it, and never says to start it again', async () => {
    const d = await open('paidOnlyPastDue');
    const pay = await within(serverRow(d)).findByRole('link', { name: beside(strings['create.sum.fixPaidPay']) }, { timeout: T });
    expect(pay.getAttribute('href') ?? '').toContain(billingLinks.subscriptions);
    expect(serverRow(d)).not.toHaveTextContent(strings['create.sum.fixPaidBilling']);
  }, 60000);

  describe('where the Server row scrolls out of view (a phone)', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: /width\s*<\s*600px/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false })));
    });
    afterEach(() => vi.unstubAllGlobals());

    it.each([
      ['paidOnlyPastDue', 'create.sum.shortPastDue', 'create.sum.fixPaidPay'],
      ['paidOnlyHeld', 'create.sum.shortHeld', 'create.sum.fixPaidBilling'],
    ] as const)('%s jumps from the footer to the Billing link', async (state, short, step) => {
      const d = await open(state);
      const link = await within(serverRow(d)).findByRole('link', { name: beside(strings[step]) }, { timeout: T });
      expect(go(d)).toHaveAccessibleDescription(strings[short]);
      await userEvent.click(within(d).getByRole('button', { name: strings[short] }));
      expect(link).toHaveFocus();
    }, 60000);
  });

  it('a later subscriptions page failing: the servers could not be read, never "no server"', async () => {
    subsReads.fail = 99;
    const d = await open('paidOnlyLaterPageDown');
    await within(serverRow(d)).findByText(strings['create.serversFail'], {}, { timeout: T });
    expect(serverRow(d)).not.toHaveTextContent(strings['create.noServers']);
    subsReads.fail = 0;
  }, 60000);

  it('the subscriptions read failing says the servers could not be read, never "no server"', async () => {
    const d = await open('paidOnlySubsDown');
    await within(serverRow(d)).findByText(strings['create.serversFail'], {}, { timeout: T });
    expect(serverRow(d)).not.toHaveTextContent(strings['create.noServers']);
    expect(off(go(d))).toBe(true);
  }, 60000);
});

describe('Get a computer: a free slice and a paid plan', () => {
  it('offers both, each once, and picks the paid server first', async () => {
    const d = await open('paidAndFree');
    await selected(d, FRA7.display_name);
    const rows = await serverOptions(d);
    expect(rows.filter((r) => r.includes(FRA7.display_name))).toHaveLength(1);
    expect(rows.filter((r) => r.includes(FREE.display_name))).toHaveLength(1);
    expect(off(go(d))).toBe(false);
  }, 60000);

  it('the subscriptions read failing leaves the free slice working', async () => {
    const d = await open('paidAndFreeSubsDown');
    await selected(d, FREE.display_name);
    await reviewed(d);
    expect(off(go(d))).toBe(false);
    await userEvent.click(go(d));
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1), { timeout: T });
    expect(sent.calls[0]!.body.server_id).toBe(FREE.id);
  }, 60000);

  it('a paid server the servers list also holds is offered once', async () => {
    const d = await open('paidListedToo');
    await reviewed(d);
    const rows = await serverOptions(d);
    expect(rows.filter((r) => r.includes(FRA7.display_name))).toHaveLength(1);
  }, 60000);
});

describe('Computers with no computer yet: a live paid plan', () => {
  it('on the free-server list too: the zero state offers Get a computer, never the list as the reason', async () => {
    await renderPage(page, { path: '/computers', state: 'paidOnlyWaiting' });
    // The zero state first: while the list loads the page header carries a button with the same words.
    await screen.findByText(strings['zero.empty.title'], undefined, { timeout: T });
    const get = screen.getByRole('button', { name: strings['zero.empty.create'] });
    expect(screen.queryByText(strings['zero.waiting.title'])).toBeNull();
    await userEvent.click(get);
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    await selected(d, FRA7.display_name);
  }, 60000);

});

/** Every free-server reason's title: none may show while the account has a paid plan or a live rental. */
const FREE_TITLES = Object.entries(strings).filter(([k]) => /^zero\.(waiting|checkWaiting|checkRequired|checkAhead|checkPhone|checkPassed|checkReview|checkRefused|capacity|invite|mailbox|review|reviewDenied|held|heldClaim|emailChange)\.title$/.test(k)).map(([, v]) => v);
function noFreeReason() {
  for (const title of FREE_TITLES) expect(screen.queryByText(title)).toBeNull();
}

describe('Computers with no computer yet: a plan being set up', () => {
  it.each(['paidOnlyWaitingSettingUp', 'paidOnlyCheckSettingUp', 'paidOnlySettingUp', 'paidOnlyUnplaced'])('%s: says the server is being set up, never a free-server reason, and offers nothing to press', async (state) => {
    await renderPage(page, { path: '/computers', state });
    await screen.findByText(strings['zero.paidSetup.title'], {}, { timeout: T });
    expect(screen.getByText(strings['zero.paidSetup.body'])).toBeInTheDocument();
    expect(screen.getByText(strings['zero.paidSetup.hint'])).toBeInTheDocument();
    noFreeReason();
    // No create offer in the zero state while the server takes no computer (the drawer would only say why).
    expect(screen.queryByRole('button', { name: strings['zero.empty.create'] })).toBeNull();
  }, 60000);
});

describe('Computers with no computer yet: a plan whose set-up finishes while the page is open', () => {
  const was = paidSetupPoll.ms;
  afterEach(() => { paidSetupPoll.ms = was; planBought.on = false; });
  it('moves on to Get a computer by itself (the setup state is read again), never through the free-server list', async () => {
    paidSetupPoll.ms = 300;
    planBought.on = false;
    await renderPage(page, { path: '/computers', state: 'paidReadyLater' });
    await screen.findByText(strings['zero.paidSetup.title'], {}, { timeout: T });
    planBought.on = true;
    await screen.findByText(strings['zero.empty.title'], {}, { timeout: T });
    noFreeReason();
    expect(screen.queryByText(strings['zero.paidSetup.title'])).toBeNull();
    expect(screen.getByRole('button', { name: strings['zero.empty.create'] })).toBeInTheDocument();
  }, 60000);
});

describe('Computers with no computer yet: a live rental', () => {
  it('on the free-server check\'s list too: the zero state offers Get a computer, and the drawer offers the rented server', async () => {
    await renderPage(page, { path: '/computers', state: 'rentalOnlyWaiting' });
    await screen.findByText(strings['zero.empty.title'], undefined, { timeout: T });
    noFreeReason();
    await userEvent.click(screen.getByRole('button', { name: strings['zero.empty.create'] }));
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    await selected(d, 'Swift Otter');
  }, 60000);
});

describe('Computers with no computer yet: the paid reads fail', () => {
  it('on the free-server list: unknown with Check again, never the list (the account may be paying)', async () => {
    await renderPage(page, { path: '/computers', state: 'paidUnreadWaiting' });
    await screen.findByText(strings['zero.unknown.title'], {}, { timeout: T });
    noFreeReason();
  }, 60000);
});

describe('Get a computer: a plan bought while the page is open', () => {
  it('opening the drawer reads the servers again and offers the new plan\'s server', async () => {
    planBought.on = false;
    await renderPage(page, { path: '/computers', state: 'paidBoughtLater' });
    const open1 = (await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: T }))[0] as HTMLElement;
    planBought.on = true;
    await userEvent.click(open1);
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    await vi.waitFor(async () => expect((await serverOptions(d)).some((r) => r.includes(FRA7.display_name))).toBe(true), { timeout: T });
    planBought.on = false;
  }, 60000);
});


describe('Get a computer: a paid plan and no project yet', () => {
  it('New project in the drawer, then Create arms on the paid server (no dead end)', async () => {
    projectSends.length = 0;
    await renderPage(page, { path: '/computers', state: 'paidOnlyNoProject' });
    await screen.findByText(strings['zero.empty.title'], undefined, { timeout: T });
    await userEvent.click(screen.getByRole('button', { name: strings['zero.empty.create'] }));
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    await within(d).findByText(strings['create.emptyRealm'], {}, { timeout: T });
    await userEvent.click(await within(d).findByRole('button', { name: new RegExp(`^(${strings['create.newProject']}|${strings['proj.new']})$`) }, { timeout: T }));
    await userEvent.type(within(d).getByRole('textbox', { name: strings['newp.name'] }), 'First');
    await userEvent.click(within(d).getByRole('button', { name: strings['newp.make'] }));
    await vi.waitFor(() => expect(projectSends.filter((x) => x.method === 'POST')).toHaveLength(1), { timeout: T });
    await selected(d, FRA7.display_name);
    await vi.waitFor(() => expect(off(go(d))).toBe(false), { timeout: T });
  }, 60000);
});
