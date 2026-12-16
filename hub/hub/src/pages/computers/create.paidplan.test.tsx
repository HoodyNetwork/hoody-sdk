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
import { links as billingLinks } from '../billing/links';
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
const plate = (d: HTMLElement) => within(d).getByRole('group', { name: strings['create.sum.label'] });
const go = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.go'] });
const off = (el: HTMLElement) => el.matches(':disabled, [aria-disabled="true"]');
/** The summary's sentence for a server (the server's place may follow its name). */
const onServer = (name: string) => new RegExp(`^${strings['create.sum.new'].replace('{{server}}.', `${name}[,.]`)}`);

async function open(state: string) {
  await renderPage(page, { path: '/computers?get=1', state });
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
}

/** The Where-it-runs server list options, by their text. */
function serverOptions(d: HTMLElement): string[] {
  const row = d.querySelector('[data-create-row="server"]') as HTMLElement | null;
  if (!row) return [];
  return within(row).queryAllByRole('radio').map((o) => o.textContent ?? '');
}

beforeEach(() => {
  sent.calls.length = 0;
});

describe('Get a computer: a paid plan is the only server', () => {
  it('offers the plan\'s server, picks it, names it in the summary, and Get computer sends it', async () => {
    const d = await open('paidOnly');
    await within(plate(d)).findByText(onServer(FRA7.name), {}, { timeout: T });
    expect(plate(d).querySelector('[data-verdict-mark]')).toBeNull();
    expect(d).not.toHaveTextContent(strings['create.noServers']);
    expect(off(go(d))).toBe(false);
    const rows = await serverOptions(d);
    expect(rows.filter((r) => r.includes(FRA7.name))).toHaveLength(1);
    await userEvent.click(go(d));
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1), { timeout: T });
    expect(sent.calls[0]!.body.server_id).toBe(FRA7.id);
  }, 60000);

  it('the server\'s own read failing still offers it (its room is unknown, never full)', async () => {
    const d = await open('paidOnlyOneDown');
    await within(plate(d)).findByText(onServer(FRA7.name), {}, { timeout: T });
    expect(off(go(d))).toBe(false);
    // A server is picked: its size is not "known once a server is picked", it could not be read.
    expect(plate(d)).toHaveTextContent(strings['create.sum.sizeUnread']);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.sizeUnknown']);
  }, 60000);

  it.each(['paidOnlyClosed', 'paidOnlyWiped'])('%s: no server is offered, and Get computer stays off', async (state) => {
    const d = await open(state);
    await within(plate(d)).findByText(strings['create.sum.noneServer'], {}, { timeout: T });
    expect(plate(d)).not.toHaveTextContent(FRA7.name);
    expect(off(go(d))).toBe(true);
  }, 60000);

  it.each([
    ['paidOnlySettingUp', 'create.sum.paidSettingUp', 'create.sum.fixPaidSoon'],
    // Just bought: the plan names no server yet. Still "being set up", never "You have no server yet".
    ['paidOnlyUnplaced', 'create.sum.paidSettingUp', 'create.sum.fixPaidSoon'],
    ['paidOnlyHeld', 'create.sum.paidHeld', 'create.sum.fixPaidBilling'],
    ['paidOnlyPastDue', 'create.sum.paidPastDue', 'create.sum.fixPaidPay'],
  ] as const)('%s: the paid server is not offered and the plate says why, never "no server" or "get a new server"', async (state, mark, fix) => {
    const d = await open(state);
    await within(plate(d)).findByText(strings[mark], {}, { timeout: T });
    expect(within(plate(d)).getByText(strings[fix])).toBeInTheDocument();
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.noneServer']);
    expect(d).not.toHaveTextContent(strings['create.noServers']);
    expect(within(d).getByText(strings['create.paidWait'])).toBeInTheDocument();
    // No way to a new server is offered in its place (the Server list holds none, so it does not open).
    expect(d).not.toHaveTextContent(strings['create.newServer']);
    expect(within(plate(d)).queryByText(strings['create.sum.fixRent'])).toBeNull();
    expect(off(go(d))).toBe(true);
  }, 60000);

  // A payment due is paid in Billing: the plate says so with a link there, never "Start it again" (the hold's words).
  it('a payment due: the plate links to Billing to pay it, and never says to start it again', async () => {
    const d = await open('paidOnlyPastDue');
    const pay = await within(plate(d)).findByRole('link', { name: strings['create.sum.fixPaidPay'] }, { timeout: T });
    expect(pay.getAttribute('href') ?? '').toContain(billingLinks.subscriptions);
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.fixPaidBilling']);
  }, 60000);

  describe('where the plate scrolls out of view (a phone)', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', vi.fn((q: string) => ({ matches: /width\s*<\s*600px/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false })));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('a payment due: the footer says why and links to Billing to pay it', async () => {
      const d = await open('paidOnlyPastDue');
      await within(plate(d)).findByText(strings['create.sum.paidPastDue'], {}, { timeout: T });
      const foot = go(d).closest('footer') ?? go(d).parentElement!.parentElement!;
      expect(foot).toHaveTextContent(`${strings['create.sum.notReady']} ${strings['create.sum.paidPastDue']} ${strings['create.sum.fixPaidPay']}`);
      const pay = within(foot as HTMLElement).getByRole('link', { name: strings['create.sum.fixPaidPay'] });
      expect(pay.getAttribute('href') ?? '').toContain(billingLinks.subscriptions);
    }, 60000);

    it('a server on hold: the footer says why and where it is started again', async () => {
      const d = await open('paidOnlyHeld');
      await within(plate(d)).findByText(strings['create.sum.paidHeld'], {}, { timeout: T });
      const foot = go(d).closest('footer') ?? go(d).parentElement!.parentElement!;
      expect(foot).toHaveTextContent(`${strings['create.sum.notReady']} ${strings['create.sum.paidHeld']} ${strings['create.sum.fixPaidBilling']}`);
    }, 60000);
  });

  it('a later subscriptions page failing: the servers could not be read, never "no server"', async () => {
    subsReads.fail = 99;
    const d = await open('paidOnlyLaterPageDown');
    await within(plate(d)).findByText(strings['create.sum.serversUnread'], {}, { timeout: T });
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.noneServer']);
    subsReads.fail = 0;
  }, 60000);

  it('the subscriptions read failing says the servers could not be read, never "no server"', async () => {
    const d = await open('paidOnlySubsDown');
    await within(plate(d)).findByText(strings['create.sum.serversUnread'], {}, { timeout: T });
    expect(plate(d)).not.toHaveTextContent(strings['create.sum.noneServer']);
    expect(off(go(d))).toBe(true);
  }, 60000);
});

describe('Get a computer: a free slice and a paid plan', () => {
  it('offers both, each once, and picks the paid server first', async () => {
    const d = await open('paidAndFree');
    await within(plate(d)).findByText(onServer(FRA7.name), {}, { timeout: T });
    const rows = await serverOptions(d);
    expect(rows.filter((r) => r.includes(FRA7.name))).toHaveLength(1);
    expect(rows.filter((r) => r.includes(FREE.name))).toHaveLength(1);
    expect(off(go(d))).toBe(false);
  }, 60000);

  it('the subscriptions read failing leaves the free slice working', async () => {
    const d = await open('paidAndFreeSubsDown');
    await within(plate(d)).findByText(onServer(FREE.name), {}, { timeout: T });
    expect(plate(d).querySelector('[data-verdict-mark]')).toBeNull();
    expect(off(go(d))).toBe(false);
    await userEvent.click(go(d));
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1), { timeout: T });
    expect(sent.calls[0]!.body.server_id).toBe(FREE.id);
  }, 60000);

  it('a paid server the servers list also holds is offered once', async () => {
    const d = await open('paidListedToo');
    await within(plate(d)).findByText(/A new computer on /, {}, { timeout: T });
    const rows = await serverOptions(d);
    expect(rows.filter((r) => r.includes(FRA7.name))).toHaveLength(1);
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
    await within(plate(d)).findByText(onServer(FRA7.name), {}, { timeout: T });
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
    await within(plate(d)).findByText(onServer('n12'), {}, { timeout: T });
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
    await vi.waitFor(async () => expect((await serverOptions(d)).some((r) => r.includes(FRA7.name))).toBe(true), { timeout: T });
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
    await within(plate(d)).findByText(/A new computer on |there is no project/, {}, { timeout: T });
    await userEvent.click(await within(d).findByRole('button', { name: new RegExp(`^(${strings['create.newProject']}|${strings['proj.new']})$`) }, { timeout: T }));
    await userEvent.type(within(d).getByRole('textbox', { name: strings['newp.name'] }), 'First');
    await userEvent.click(within(d).getByRole('button', { name: strings['newp.make'] }));
    await vi.waitFor(() => expect(projectSends.filter((x) => x.method === 'POST')).toHaveLength(1), { timeout: T });
    await within(plate(d)).findByText(onServer(FRA7.name), {}, { timeout: T });
    await vi.waitFor(() => expect(off(go(d))).toBe(false), { timeout: T });
  }, 60000);
});
