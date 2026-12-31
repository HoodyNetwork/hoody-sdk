// An account that holds no server is on the receiving plan (the API's no-server plan: one mailbox, receive only; a free
// server's plan unlocks more mailboxes and sending, `unlocked_by: 'free'`). The Email page offers its first mailbox like
// any other plan's, says "receive only" with the way to the free server (Home's free-server panel) and, once the one
// mailbox is in use, says the count with the free server as the next step (never Get more, which leads to paid plans).
// Only a ceiling of zero says that a server is needed. A create the API refuses for the count reads the plan
// again, whatever the ceiling, and says the page's words (never the API's text). A key limited to one realm is told no
// plan, so it is never offered the free server.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import type * as Kit from '@kit';
import { MB_MAIN, tierItems, usageItems, world } from './fixtures';
import { freeServerMailboxes, freeServerSends, needsServer, parseUsage, receiveOnly } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[], errors: [] as { title: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return {
    ...m,
    showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; },
    showErrorToast: (title: string) => { log.errors.push({ title }); return 'toast-2'; },
  };
});
// Whether this load serves Home (the free-server panel's page): a test turns it off to see the words without a link.
const served = vi.hoisted(() => ({ home: true }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, usePageLink: (id: string) => (id === 'home' && !served.home ? null : kit.usePageLink(id)) };
});

const WAIT = { timeout: 8000 };
afterEach(() => {
  cleanup();
  log.toasts = [];
  log.errors = [];
  served.home = true;
});
const NOW = Math.floor(Date.now() / 1000);
const NEEDS = strings['limit.serverNeeded'];
const GET = strings['freeServer.get'];
const RECV = strings['freeServer.receiveOnly'];
const MORE = strings['freeServer.mailboxes'];
const UPGRADE = strings['usage.upgrade'];
const ZERO = strings['limit.zero'].replace('{{what}}', strings['limit.what.max_mailboxes']);
const FULL1 = strings['limit.full'].replace('{{used}}', '1').replace('{{max}}', '1').replace('{{what}}', strings['limit.what.max_mailboxes']);

type Item = Record<string, unknown>;
/** The usage answer of the no-server plan (tierItems): `used` own mailboxes, `zero` a ceiling set to 0, `hidden` a key
 *  limited to one realm (no tier, no counts, no unlock); `tier`/`items` replace the plan's for the other cases. */
const usageBody = (o: { used?: number; zero?: boolean; hidden?: boolean; tier?: string; items?: Item[]; mode?: string } = {}) => ({
  ...(o.hidden ? {} : { tier: o.tier ?? 'no_server' }), resets_at: NOW + 3600,
  items: o.items ?? tierItems('no_server', { mailboxesUsed: o.used ?? 0, zero: o.zero, noUsed: o.hidden }),
  sending: { mode: o.mode ?? 'none', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
});
const usageRule = (o: Parameters<typeof usageBody>[0] = {}) => reply(routes.usage, () => answers.ok(usageBody(o)));
/** The no-server plan's items with one item changed. */
const withItem = (key: string, patch: Item, o: { used?: number } = {}) => tierItems('no_server', { mailboxesUsed: o.used ?? 0 }).map((it) => (it.key === key ? { ...it, ...patch } : it));

const shown = (el: Element): boolean => {
  for (let p: Element | null = el; p; p = p.parentElement) if ((p as HTMLElement).hidden || p.getAttribute('aria-hidden') === 'true') return false;
  return true;
};
const off = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled');
const bandOf = (text: string, root: HTMLElement = document.body) =>
  [...within(root).queryAllByRole('alert'), ...within(root).queryAllByRole('status')].find((b) => (b.textContent ?? '').includes(text));
/** A Usage card by its title (the widget's section). */
const cardOf = async (id: 'addresses' | 'sending') => (await screen.findByRole('heading', { level: 2, name: strings[`usage.card.${id}`] }, WAIT)).closest('section') as HTMLElement;
const refusal = (data: Item) => ({ status: 409, body: { statusCode: 409, error: 'MAIL_LIMIT_REACHED', message: 'API text', data } });

describe('the no-server plan in the usage read (logic.ts)', () => {
  const parsed = (o: Parameters<typeof usageBody>[0] = {}) => parseUsage(usageBody(o));

  it('needsServer only for a ceiling set to zero that a free server unlocks: the receiving plan\'s one mailbox is not it', () => {
    expect(needsServer(parsed())).toBe(false);
    expect(needsServer(parsed({ used: 1 }))).toBe(false);
    expect(needsServer(parsed({ zero: true }))).toBe(true);
    expect(needsServer(parsed({ zero: true, tier: 'free' }))).toBe(false);
    expect(needsServer(parsed({ items: withItem('max_mailboxes', { max: 0, unlocked_by: 'paid' }) }))).toBe(false);
    expect(needsServer(parsed({ zero: true, hidden: true }))).toBe(false);
    expect(needsServer(undefined)).toBe(false);
  });

  it('receive only and the free server\'s sending: only where the API names the free server as what unlocks it', () => {
    const u = parsed();
    expect(receiveOnly(u)).toBe(true);
    expect(freeServerSends(u)).toBe(true);
    // A custom plan without sending (no unlock, or a paid one), another plan, a key told no plan, no read: no free server.
    expect(freeServerSends(parsed({ items: withItem('sending_mode', { unlocked_by: undefined }) }))).toBe(false);
    expect(freeServerSends(parsed({ items: withItem('sending_mode', { unlocked_by: 'paid' }) }))).toBe(false);
    expect(freeServerSends(parsed({ tier: 'paid', items: usageItems({ mode: 'none' }) }))).toBe(false);
    expect(freeServerSends(parsed({ hidden: true }))).toBe(false);
    expect(freeServerSends(undefined)).toBe(false);
    // Sending in the plan: not receive only.
    expect(receiveOnly(parsed({ tier: 'free', items: tierItems('free'), mode: 'full' }))).toBe(false);
  });

  it('the free server\'s mailboxes: the one mailbox in use (or a ceiling of zero), never while there is room or no plan is told', () => {
    expect(freeServerMailboxes(parsed({ used: 1 }))).toBe(true);
    expect(freeServerMailboxes(parsed({ zero: true }))).toBe(true);
    expect(freeServerMailboxes(parsed())).toBe(false);
    expect(freeServerMailboxes(parsed({ used: 1, items: withItem('max_mailboxes', { unlocked_by: 'paid' }, { used: 1 }) }))).toBe(false);
    expect(freeServerMailboxes(parsed({ used: 1, tier: 'free', items: tierItems('free', { mailboxesUsed: 2 }) }))).toBe(false);
    expect(freeServerMailboxes(parsed({ used: 1, hidden: true }))).toBe(false);
    expect(freeServerMailboxes(undefined)).toBe(false);
  });

  it('unlocked_by is read at the boundary: null is none, any other type is not a usage answer', () => {
    expect(parsed({ items: withItem('max_mailboxes', { unlocked_by: null }) })?.items.get('max_mailboxes')?.unlockedBy).toBeUndefined();
    expect(parsed({ items: withItem('max_mailboxes', { unlocked_by: 3 }) })).toBeNull();
    expect(parsed({ items: withItem('max_mailboxes', { unlocked_by: '' }) })).toBeNull();
  });
});

describe('Email on the receiving plan, no mailbox yet', () => {
  it('the noServer sample state: the first mailbox is offered, "receive only" with the free server, no word of a server needed', async () => {
    const r = await renderPage(page, { state: 'noServer', path: '/mail' });
    await waitFor(() => expect(bandOf(RECV)).toBeDefined(), WAIT);
    const create = screen.getAllByRole('button', { name: strings['empty.mail.action'] }).find(shown)!;
    expect(off(create)).toBe(false);
    expect(screen.queryByText(NEEDS)).toBeNull();
    expect(screen.queryByText(ZERO, { exact: false })).toBeNull();
    expect(screen.queryByRole('button', { name: UPGRADE })).toBeNull();
    await userEvent.click(within(bandOf(RECV)!).getByRole('button', { name: GET }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/overview'), WAIT);
    expect(r.router.state.location.search).toMatchObject({ setup: '1' });
  });

  it('the New mailbox drawer: Create is on once a name is typed, no free-server band', async () => {
    await renderPage(page, { rules: [usageRule(), ...world({ empty: true })], path: '/mail/addresses?new=mailbox' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'abcd');
    await waitFor(() => expect(off(within(d).getByRole('button', { name: strings['addr.create'] }))).toBe(false), WAIT);
    expect(bandOf(MORE, d)).toBeUndefined();
    expect(bandOf(NEEDS, d)).toBeUndefined();
  });
});

describe('Email on the receiving plan, its one mailbox in use', () => {
  const ONE = world({ solo: true, noServer: true });

  it('Addresses: New mailbox is off, the band says 1 of 1 with Get your free server for more, never Get more', async () => {
    const r = await renderPage(page, { rules: ONE, path: '/mail/addresses' });
    const nb = (await screen.findAllByRole('button', { name: strings['addr.newMailbox'] }, WAIT))[0]!;
    await waitFor(() => expect(off(nb)).toBe(true), WAIT);
    await waitFor(() => expect(bandOf(MORE)).toBeDefined(), WAIT);
    expect(bandOf(MORE)!.textContent).toContain(FULL1);    expect(screen.queryByRole('button', { name: UPGRADE })).toBeNull();
    expect(screen.queryByText(NEEDS)).toBeNull();
    await userEvent.click(within(bandOf(MORE)!).getByRole('button', { name: GET }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/overview'), WAIT);
  });

  it('the inbox says receive only with the free server', async () => {
    await renderPage(page, { rules: ONE, path: '/mail' });
    await waitFor(() => expect(bandOf(RECV)).toBeDefined(), WAIT);
    expect(within(bandOf(RECV)!).getByRole('button', { name: GET })).toBeTruthy();
  });

  it('Usage: the Addresses card leads to the free server, the Sending card says receive only with it; neither has Get more', async () => {
    await renderPage(page, { rules: ONE, path: '/mail/usage' });
    const addr = await cardOf('addresses');
    await waitFor(() => expect(within(addr).getByRole('link', { name: GET })).toBeTruthy(), WAIT);
    expect(within(addr).queryByRole('link', { name: UPGRADE })).toBeNull();
    const send = await cardOf('sending');
    expect(within(send).getByText(RECV)).toBeTruthy();
    expect(within(send).getByRole('link', { name: GET })).toBeTruthy();
    expect(within(send).queryByRole('link', { name: UPGRADE })).toBeNull();
    expect(screen.queryByText(strings['usage.needsServer'])).toBeNull();
  });

  it('with room on the receiving plan the Addresses card offers no free server (nothing to get more of yet)', async () => {
    await renderPage(page, { rules: [usageRule({ used: 0 }), ...ONE], path: '/mail/usage' });
    const addr = await cardOf('addresses');
    await waitFor(() => expect(within(addr).getByText(strings['usage.label.max_mailboxes'], { exact: false })).toBeTruthy(), WAIT);
    expect(within(addr).queryByRole('link', { name: GET })).toBeNull();
  });

  it('the free server\'s mailbox way wins on the card over a paid unlock beside it (names on Hoody domains full)', async () => {
    const items = withItem('max_base_addresses', { max: 1, used: 1, unlocked_by: 'paid' }, { used: 1 });
    await renderPage(page, { rules: [usageRule({ used: 1, items }), ...ONE], path: '/mail/usage' });
    const addr = await cardOf('addresses');
    await waitFor(() => expect(within(addr).getByRole('link', { name: GET })).toBeTruthy(), WAIT);
    expect(within(addr).queryByRole('link', { name: UPGRADE })).toBeNull();
  });

  it('a paid unlock of the mailbox count keeps Get more (no free server offered)', async () => {
    const items = withItem('max_mailboxes', { unlocked_by: 'paid' }, { used: 1 });
    await renderPage(page, { rules: [usageRule({ used: 1, items }), ...ONE], path: '/mail/addresses' });
    await waitFor(() => expect(screen.getAllByRole('button', { name: UPGRADE }).some(shown)).toBe(true), WAIT);
    expect(bandOf(MORE)).toBeUndefined();
  });

  it('a load that serves no Home says the free server in words, with no link or button', async () => {
    served.home = false;
    await renderPage(page, { rules: ONE, path: '/mail/addresses' });
    await waitFor(() => expect(bandOf(strings['freeServer.mailboxesNoHome'])).toBeDefined(), WAIT);
    expect(screen.queryByRole('button', { name: GET })).toBeNull();
    expect(screen.queryByRole('button', { name: UPGRADE })).toBeNull();
    cleanup();
    await renderPage(page, { rules: ONE, path: '/mail/usage' });
    const send = await cardOf('sending');
    await waitFor(() => expect(within(send).getByText(strings['freeServer.receiveOnlyNoHome'])).toBeTruthy(), WAIT);
    const addr = await cardOf('addresses');
    expect(within(addr).getByText(strings['freeServer.mailboxesNoHome'])).toBeTruthy();
    expect(screen.queryByRole('link', { name: GET })).toBeNull();
    for (const c of [send, addr]) expect(within(c).queryByRole('link', { name: UPGRADE })).toBeNull();
  });

  for (const home of [true, false]) {
    it(`a new email, a reply and a forward opened directly ${home ? 'with' : 'without'} Home: cannot be sent, the receive-only words, never Get more`, async () => {
      served.home = home;
      const words = home ? RECV : strings['freeServer.receiveOnlyNoHome'];
      for (const [path, title] of [['/mail?new=1', 'compose.title'], [`/mail?reply=${MB_MAIN}/m0001`, 'compose.replyTitle'], [`/mail?fwd=${MB_MAIN}/m0001`, 'compose.forwardTitle']] as const) {
        await renderPage(page, { rules: ONE, path });
        const d = await screen.findByRole('region', { name: strings[title] }, WAIT);
        await waitFor(() => expect(within(d).getAllByText(words).length).toBeGreaterThan(0), WAIT);
        expect(off(within(d).getByRole('button', { name: strings['compose.send'] }))).toBe(true);
        // A link: it opens beside the email that is being written.
        expect(within(d).queryAllByRole('link', { name: new RegExp(`^${GET}`) }).length).toBe(home ? 1 : 0);
        expect(within(d).queryByRole('button', { name: UPGRADE })).toBeNull();
        cleanup();
      }
    });
  }

  it('a key limited to one realm (no plan told): no free server, no receive-only band of the plan', async () => {
    await renderPage(page, { rules: [usageRule({ used: 1, hidden: true }), ...ONE], path: '/mail/addresses' });
    await screen.findAllByRole('button', { name: strings['addr.newMailbox'] }, WAIT);
    await waitFor(() => expect(screen.queryByRole('button', { name: GET })).toBeNull(), WAIT);
    expect(screen.queryByText(MORE, { exact: false })).toBeNull();
    expect(screen.queryByText(RECV)).toBeNull();
  });
});

describe('a no-server plan set to no mailbox (a ceiling of zero)', () => {
  const Z = world({ empty: true, noServer: 'zero' });

  it('the inbox\'s first step: a server is needed, with Get your free server, never Get more', async () => {
    await renderPage(page, { rules: Z, path: '/mail' });
    await waitFor(() => expect(screen.getAllByText(NEEDS).some(shown)).toBe(true), WAIT);
    expect(off(screen.getAllByRole('button', { name: strings['empty.mail.action'] })[0]!)).toBe(true);
    expect(within(bandOf(NEEDS)!).getByRole('button', { name: GET })).toBeTruthy();
    expect(screen.queryByRole('button', { name: UPGRADE })).toBeNull();
  });

  it('Usage: Mailboxes reads "Needs a server" and the Addresses card leads to the free server', async () => {
    await renderPage(page, { rules: Z, path: '/mail/usage' });
    await screen.findByText(strings['usage.needsServer'], undefined, WAIT);
    expect(screen.getAllByRole('link', { name: GET }).length).toBeGreaterThan(0);
  });

  it('another plan with no mailbox keeps its words and its Get more', async () => {
    await renderPage(page, { rules: [usageRule({ zero: true, tier: 'free' }), ...Z], path: '/mail' });
    await waitFor(() => expect(screen.getAllByText(ZERO, { exact: false }).some(shown)).toBe(true), WAIT);
    expect(screen.queryByText(NEEDS)).toBeNull();
  });
});

describe('a create refused for the mailbox count', () => {
  const press = async (rules: NonNullable<Parameters<typeof renderPage>[1]>['rules']) => {
    await renderPage(page, { rules, path: '/mail/addresses?new=mailbox' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    const create = () => within(d).getByRole('button', { name: strings['addr.create'] });
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'abcd');
    await waitFor(() => expect(off(create())).toBe(false), WAIT);
    await userEvent.click(create());
    return { d, create };
  };

  it('the receiving plan at its ceiling (a stale read said room): the free server\'s words, the plan read again, Create off', async () => {
    let refused = false;
    const usage = reply(routes.usage, () => answers.ok(usageBody({ used: refused ? 1 : 0 })));
    const add = reply(routes.mailboxAdd, () => { refused = true; return refusal({ limit: 'max_mailboxes', max: 1, used: 1, tier: 'no_server', unlocked_by: 'free' }); });
    const { d, create } = await press([usage, add, ...world({ empty: true })]);
    await waitFor(() => expect(log.toasts).toEqual([expect.objectContaining({ title: strings['addr.createFailed'], body: MORE })]), WAIT);
    expect(log.errors).toEqual([]);
    await waitFor(() => expect(bandOf(MORE, d)).toBeDefined(), WAIT);
    expect(off(create())).toBe(true);
  });

  it('any other plan\'s count refusal reads the plan again too, with the plan\'s general words', async () => {
    let refused = false;
    const usage = reply(routes.usage, () => answers.ok(usageBody({ tier: 'free', items: tierItems('free', { mailboxesUsed: refused ? 2 : 1 }), mode: 'full' })));
    const add = reply(routes.mailboxAdd, () => { refused = true; return refusal({ limit: 'max_mailboxes', max: 2, used: 2, tier: 'free', unlocked_by: 'paid' }); });
    const { create } = await press([usage, add, ...world({ empty: true })]);
    await waitFor(() => expect(log.toasts.map((x) => x.body)).toEqual([strings['refusal.MAIL_LIMIT_REACHED']]), WAIT);
    await waitFor(() => expect(off(create())).toBe(true), WAIT);
  });

  it('a ceiling of zero: a server is needed', async () => {
    const add = reply(routes.mailboxAdd, () => refusal({ limit: 'max_mailboxes', max: 0, used: 0, tier: 'no_server', unlocked_by: 'free' }));
    await press([add, ...world({ empty: true })]);
    await waitFor(() => expect(log.toasts.map((x) => x.body)).toEqual([NEEDS]), WAIT);
  });

  for (const [what, max] of [['absent', undefined], ['malformed', 'many'], ['negative', -1]] as const) {
    it(`a ${what} max keeps the plan's general words (never a server needed, never the free server)`, async () => {
      const add = reply(routes.mailboxAdd, () => refusal({ limit: 'max_mailboxes', ...(max === undefined ? {} : { max }), used: 1, tier: 'no_server', unlocked_by: 'free' }));
      await press([add, ...world({ empty: true })]);
      await waitFor(() => expect(log.toasts.map((x) => x.body)).toEqual([strings['refusal.MAIL_LIMIT_REACHED']]), WAIT);
    });
  }
});
