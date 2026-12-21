// The Email page's edge states:
//   - Usage says "Not included" for a limit of 0 (never "no limit"), and on a plan without sending the
//     Sending card says sending isn't part of the plan instead of counts and a growing limit;
//   - an open email takes the rail's place only where the list and the reader then fit side by side;
//   - Email not offered yet: ?new=1 opens no Compose drawer;
//   - Forwarding's rules say when the forwarding addresses did not load, with Try again;
//   - on a phone, Forwarding, Webhooks and Senders keep their create in the header (no floating button);
//   - a frozen account's mail list offers no selecting (every bulk action would be off);
//   - Email not offered yet: no rail and no section strip with Mail alone;
//   - the receiving plan: its first mailbox is offered (New mailbox in Jump to) and Compose is left out, a mailbox
//     shared with the person included; a paid plan's editor keeps Compose.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { usageItems, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import useMailSearchHide from './searchHide';
import strings from './strings.en.json';
import { railGivesWay } from './view';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
afterEach(cleanup);

describe('Usage', () => {
  it('a limit of 0 reads "Not included", never "no limit"', async () => {
    const zero = reply(routes.usage, () => answers.ok({
      tier: 'paid', resets_at: NOW + 3600, items: usageItems({ zeroAliases: true }), sending: { mode: 'full', state: 'ok', external_available: true },
      forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
    }));
    await renderPage(page, { path: '/mail/usage', rules: [zero] });
    const label = await screen.findByText(strings['usage.label.max_aliases'], undefined, WAIT);
    const row = label.closest('div, li, tr')?.parentElement ?? label.parentElement!;
    expect(row.textContent ?? '').toContain(strings['usage.notIncluded']);
    expect(document.body.textContent ?? '').not.toMatch(/4, no limit/);
  });

  it('a plan without sending: the Sending card says so, with no counts and no growing limit', async () => {
    await renderPage(page, { state: 'notEntitled', path: '/mail/usage' });
    await screen.findAllByText(strings['usage.card.sending'], undefined, WAIT);
    await waitFor(() => expect(screen.getAllByText(strings['compose.offPlan']).length).toBeGreaterThan(0), WAIT);
    expect(screen.queryByText(strings['usage.label.sends_per_account_per_day'])).toBeNull();
    expect(screen.queryByText(strings['usage.ramp'].replace('{{max}}', '500'))).toBeNull();
  });
});

describe('the rail gives way to an open email only where both panes then fit', () => {
  it('page too narrow for both even without the rail: the rail stays', () => {
    expect(railGivesWay({ emailOpen: true, narrow: false, layoutW: 760, railW: 200 })).toBe(false);
  });
  it('without the rail both fit: the rail gives way', () => {
    expect(railGivesWay({ emailOpen: true, narrow: false, layoutW: 1000, railW: 200 })).toBe(true);
  });
  it('room for the rail and both panes, no email open, narrow or not measured: the rail stays', () => {
    expect(railGivesWay({ emailOpen: true, narrow: false, layoutW: 1300, railW: 200 })).toBe(false);
    expect(railGivesWay({ emailOpen: false, narrow: false, layoutW: 1000, railW: 200 })).toBe(false);
    expect(railGivesWay({ emailOpen: true, narrow: true, layoutW: 1000, railW: 200 })).toBe(false);
    expect(railGivesWay({ emailOpen: true, narrow: false, layoutW: undefined, railW: 200 })).toBe(false);
  });
});

describe('the receiving plan and shared mailboxes: Compose and New mailbox in Jump to', () => {
  const Probe = () => <output>{JSON.stringify(useMailSearchHide() ?? null)}</output>;
  const probe = { ...page, load: async () => ({ default: Probe }) };
  const now = (): { commands?: string[] } | null => JSON.parse(document.querySelector('output')?.textContent ?? 'null') as { commands?: string[] } | null;
  const settled = async () => waitFor(() => expect(now()?.commands).toBeDefined(), WAIT);

  it('the receiving plan, no mailbox yet: New mailbox is offered (its first one), Compose is not', async () => {
    await renderPage(probe, { state: 'noServer' });
    await settled();
    await waitFor(() => expect(now()?.commands).toContain('compose'), WAIT);
    expect(now()?.commands).not.toContain('newMailbox');
  });
  it('the receiving plan, its one mailbox in use: neither Compose nor New mailbox', async () => {
    await renderPage(probe, { rules: world({ solo: true, noServer: true }) });
    await settled();
    await waitFor(() => expect(now()?.commands).toEqual(expect.arrayContaining(['compose', 'newMailbox'])), WAIT);
  });
  it('receive only with a mailbox shared with the person: Compose is still left out (no shared-mailbox way round)', async () => {
    await renderPage(probe, { rules: world({ editor: true, noServer: true }) });
    await settled();
    await waitFor(() => expect(now()?.commands).toContain('compose'), WAIT);
  });
  it('receive only with only a shared mailbox (none of their own): Compose is left out', async () => {
    await renderPage(probe, { rules: world({ editor: true, sharedOnly: true, noServer: true }) });
    await settled();
    await waitFor(() => expect(now()?.commands).toContain('compose'), WAIT);
  });
  it('a paid plan\'s editor with only a shared mailbox (the summary lists none of their own) keeps Compose', async () => {
    await renderPage(probe, { rules: world({ editor: true, sharedOnly: true }) });
    await settled();
    await new Promise((r) => setTimeout(r, 500));
    expect(now()?.commands).not.toContain('compose');
  });
  it('a paid plan\'s editor keeps Compose', async () => {
    await renderPage(probe, { rules: world({ editor: true }) });
    await settled();
    await new Promise((r) => setTimeout(r, 300));
    expect(now()?.commands).not.toContain('compose');
  });
  it('the receiving plan, no mailbox yet: the page offers the first mailbox and says receive only', async () => {
    await renderPage(page, { state: 'noServer', path: '/mail' });
    await waitFor(() => expect(screen.getAllByText(strings['freeServer.receiveOnly']).length).toBeGreaterThan(0), WAIT);
    const create = screen.getAllByRole('button', { name: strings['empty.mail.action'] })[0]!;
    expect(create.getAttribute('aria-disabled')).not.toBe('true');
    expect(screen.queryByText(strings['limit.serverNeeded'])).toBeNull();
  });
});

describe('Email not offered yet', () => {
  it('?new=1 opens no Compose drawer', async () => {
    await renderPage(page, { state: 'notPilot', path: '/mail?new=1' });
    await screen.findAllByText(strings['notYet.title'], undefined, WAIT);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('no rail or strip with Mail alone', async () => {
    await renderPage(page, { state: 'notPilot', path: '/mail' });
    await screen.findAllByText(strings['notYet.title'], undefined, WAIT);
    expect(screen.queryByRole('link', { name: strings['tab.mail'] })).toBeNull();
    expect(screen.queryByRole('navigation', { name: strings.rail })).toBeNull();
  });
});

describe("Forwarding's rules when the forwarding addresses did not load", () => {
  it('a band says so, with Try again', async () => {
    const down = reply(routes.destinations, () => answers.refused(500, 'INTERNAL_ERROR'));
    await renderPage(page, { path: '/mail/forwarding', rules: [down] });
    expect(await screen.findByText(strings['fwd.destsFailed'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: strings['list.moreAgain'] }).length).toBeGreaterThan(0);
  });
});

describe('a phone keeps the create in the header', () => {
  class PhoneRO {
    constructor(private readonly cb: (e: Array<{ contentRect: { width: number } }>) => void) {}
    observe() {
      this.cb([{ contentRect: { width: 390 } }]);
    }
    unobserve() {}
    disconnect() {}
  }
  it.each([
    ['/mail/forwarding', 'fwd.newRule'],
    ['/mail/hooks', 'hook.add'],
    ['/mail/senders', 'senders.addBlock'],
  ] as const)('%s: no floating button', async (path, key) => {
    const real = globalThis.ResizeObserver;
    globalThis.ResizeObserver = PhoneRO as unknown as typeof ResizeObserver;
    try {
      await renderPage(page, { path });
      await waitFor(() => expect(screen.getAllByRole('button', { name: new RegExp(strings[key]) }).length).toBeGreaterThan(0), WAIT);
      expect(document.querySelector('[data-hub-fab]')).toBeNull();
    } finally {
      globalThis.ResizeObserver = real;
    }
  });
});

describe('a frozen account', () => {
  it('the mail list offers no selecting', async () => {
    await renderPage(page, { path: '/mail' });
    await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT);
    cleanup();
    await renderPage(page, { state: 'accountFrozen', path: '/mail' });
    await screen.findAllByText(/Your invoice for October/, undefined, WAIT);
    expect(screen.queryByRole('button', { name: tableStrings['select.start'] })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /select all rows/i })).toBeNull();
  });
});
