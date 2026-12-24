// First use, failed reads and the first mailbox:
//   - the offered domains' read is part of the page's loading: a slow read never flashes "Get your first address" and
//     Create mailbox at an account Email is not offered to yet;
//   - a failed read of the offered domains says so with Try again, on the Mail screen and in the New mailbox drawer,
//     instead of a Create mailbox that leads to a drawer with nothing to pick and nothing to press;
//   - the account's first mailbox ends on its new address (to copy) and a way to the Inbox, not on a closed drawer;
//   - Forwarding's rule cards say where the mail goes ("To"), as Addresses' "Delivers to" does.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

describe('the offered domains are part of the first read', () => {
  it('not offered yet, the domains still reading: no first-use step and no Create mailbox meanwhile', async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    let asked = 0;
    const domains = reply(routes.platformDomains, async () => { asked++; await gate; return answers.ok({ items: [] }); });
    const r = await renderPage(page, { state: 'notPilot', rules: [domains] });
    // The other reads have answered; the page is drawn and waits for the domains before it says anything.
    await waitFor(() => expect(asked).toBeGreaterThan(0), WAIT);
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(1), WAIT);
    expect(await screen.findByRole('button', { name: strings['compose'] }, WAIT)).toHaveAccessibleDescription(strings['mailboxes.reading']);
    expect(screen.queryByText(strings['empty.mail.title'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
    await act(async () => { open(); await gate; });
    expect(await screen.findByText(strings['notYet.title'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
  });

  it('a failed domains read on first use: the Mail screen says so with Try again, and no Create mailbox', async () => {
    await renderPage(page, { state: 'firstUse', rules: [reply(routes.platformDomains, () => answers.refused(500, 'SERVER_ERROR'))] });
    expect(await screen.findByText(strings['domains.failed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
  });

  it('a failed domains read in the New mailbox drawer: the drawer says so with Try again', async () => {
    await renderPage(page, { state: 'firstUse', path: '/mail/addresses?new=mailbox', rules: [reply(routes.platformDomains, () => answers.refused(500, 'SERVER_ERROR'))] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await waitFor(() => expect(within(d).getByText(strings['domains.failed'])).toBeInTheDocument(), WAIT);
    expect(within(d).getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(within(d).queryByText(strings['pdomain.none'])).toBeNull();
  });
});

describe('the first mailbox', () => {
  it('Create ends on the new address to copy and Open Inbox, which goes to the Inbox', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { state: 'empty', path: '/mail/addresses?new=mailbox' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'hello');
    const create = within(d).getByRole('button', { name: strings['addr.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(create);
    // The drawer stays open on its new address.
    await waitFor(() => expect(within(d).getByText(strings['addr.made'])).toBeInTheDocument(), WAIT);
    expect(within(d).getByText(/^hello@/)).toBeInTheDocument();
    const open = within(d).getByRole('button', { name: strings['addr.openInbox'] });
    await user.click(open);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) })).toBeNull(), WAIT);
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/mail'), WAIT);
  });

  it('a later mailbox closes the drawer as before (the person already has an Inbox)', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/addresses?new=mailbox' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'later');
    const create = within(d).getByRole('button', { name: strings['addr.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(create);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) })).toBeNull(), WAIT);
  });

  it('the not-offered state says one thing in its title and the next in its body', () => {
    expect(strings['notYet.body']).not.toMatch(/isn't offered|isn't available/);
  });
});

describe('Forwarding rule cards', () => {
  // A phone: every measured box is 360 px wide, so the rules table is drawn as list items.
  const Real = globalThis.ResizeObserver;
  beforeEach(() => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      constructor(private cb: (e: { contentRect: { width: number; height: number } }[]) => void) {}
      observe() { queueMicrotask(() => this.cb([{ contentRect: { width: 360, height: 640 } }])); }
      unobserve() {}
      disconnect() {}
    };
  });
  afterEach(() => { globalThis.ResizeObserver = Real; });

  it('a rule as a list item labels where it forwards to', async () => {
    await renderPage(page, { path: '/mail/forwarding' });
    await waitFor(() => expect(screen.getAllByText('ada@example.com').length).toBeGreaterThan(0), WAIT);
    await waitFor(() => expect(Array.from(document.querySelectorAll('[class*="listLabel"]')).map((n) => n.textContent ?? '')).toContain(strings['fwd.to']), WAIT);
  });
});
