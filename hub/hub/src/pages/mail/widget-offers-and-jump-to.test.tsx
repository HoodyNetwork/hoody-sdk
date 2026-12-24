// Email outside the mail page: the Home widget and Jump to.
//   - the widget offers Write an email only where it can be sent (not with today's limit used up, not to a key
//     that can't send), and New throwaway address and Create mailbox only to a key that may make changes;
//   - a framed Hub shows one line and a way to the Hub's own tab, never the counts;
//   - email held for the person to look at is the last warning row, leading to the Held folder;
//   - Jump to leaves out every Email command for a key that can't read email, all but
//     Open inbox while Email isn't offered yet, New throwaway address with no mailbox or no right to make changes, and
//     Forwarding and Email webhooks on a key pinned to one realm; Senders and Webhooks have commands of their own.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type * as Core from '@core';
import { mailSummaryRoute } from './data';
import page from './page';
import useMailSearchHide, { ALL_COMMANDS } from './searchHide';
import strings from './strings.en.json';

const m = vi.hoisted(() => ({ deny: new Set<string>(), framed: false, pinned: null as string | null }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return {
    ...core,
    useCan: (cap: string) => (m.deny.has(cap) ? false : core.useCan(cap)),
    isFramed: () => m.framed,
    useRealms: () => (m.pinned === null ? core.useRealms() : { selected: m.pinned, pinned: m.pinned, rows: null }),
  };
});
const reset = () => {
  m.deny = new Set();
  m.framed = false;
  m.pinned = null;
  cleanup();
};

const WAIT = { timeout: 8000 };
const widget = { ...page, load: () => import('./widget') };
const summary = (o: Record<string, unknown> = {}, held = 0) =>
  reply(mailSummaryRoute, () => answers.ok({ data: {
    mailboxes: [{ id: '7b0000000000000000000001', address: 'ada@hoody.email', unread: { inbox: 3, held, spam: 0 } }],
    unread_total: 3, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60, sends_today: 12, sends_max: 100, ...o,
  } }));

describe('the widget offers only what can be used', () => {
  it("today's sending limit used up: no Write an email (New throwaway address stays)", async () => {
    await renderPage(widget, { rules: [summary({ sends_today: 100, sends_max: 100 })] });
    await screen.findByRole('link', { name: strings['widget.throwaway'] }, WAIT);
    expect(screen.queryByRole('link', { name: strings['widget.compose'] })).toBeNull();
    reset();
  });

  it("a key that can't send: no Write an email", async () => {
    m.deny = new Set(['mail.send']);
    await renderPage(widget, { rules: [summary()] });
    await screen.findByRole('link', { name: strings['widget.throwaway'] }, WAIT);
    expect(screen.queryByRole('link', { name: strings['widget.compose'] })).toBeNull();
    reset();
  });

  it("a key that can't make changes: no New throwaway address, and no Create mailbox on the first use", async () => {
    m.deny = new Set(['mail.manage']);
    await renderPage(widget, { rules: [summary()] });
    await screen.findByRole('link', { name: strings['widget.compose'] }, WAIT);
    expect(screen.queryByRole('link', { name: strings['widget.throwaway'] })).toBeNull();
    reset();
    m.deny = new Set(['mail.manage']);
    await renderPage(widget, { state: 'empty' });
    await screen.findByText(strings['widget.empty'], undefined, WAIT);
    expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
    reset();
  });
});

describe('a framed Hub', () => {
  it('shows one line and a way to the Hub tab, never the counts', async () => {
    m.framed = true;
    await renderPage(widget, { rules: [summary()] });
    expect(await screen.findByText(strings['widget.framed'], undefined, WAIT)).toBeInTheDocument();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    screen.getByRole('button', { name: strings['widget.framedOpen'] }).click();
    expect(open).toHaveBeenCalledWith(window.location.href, '_blank', 'noopener,noreferrer');
    open.mockRestore();
    expect(screen.queryByText(strings['widget.unread'])).toBeNull();
    expect(screen.queryByRole('link', { name: strings['widget.compose'] })).toBeNull();
    reset();
  });
});

describe('email held for the person to look at', () => {
  it('is the last warning row, with its count, leading to the Held folder', async () => {
    await renderPage(widget, { rules: [summary({}, 2)] });
    const list = await screen.findByRole('list', { name: strings['widget.title'] }, WAIT);
    const link = within(list).getByRole('link');
    expect(link).toHaveTextContent(strings['widget.heldMail_other'].replace('{{count}}', '2'));
    expect((link.getAttribute('href') ?? '').replace(/^#/, '')).toBe('/mail?box=held');
    reset();
  });

  it('any other problem comes first', async () => {
    await renderPage(widget, { rules: [summary({ forwarding_paused: true }, 2)] });
    const list = await screen.findByRole('list', { name: strings['widget.title'] }, WAIT);
    expect(within(list).getByRole('link')).toHaveTextContent(strings['widget.fwdPaused']);
    reset();
  });
});

describe('Jump to: what the Email page leaves out', () => {
  const Probe = () => <output>{JSON.stringify(useMailSearchHide()?.commands ?? null)}</output>;
  const probe = { ...page, load: async () => ({ default: Probe }) };
  const now = (): string[] => (JSON.parse(document.querySelector('output')?.textContent ?? 'null') as string[] | null) ?? [];
  const hidden = async (opts: Parameters<typeof renderPage>[1], want: string) => {
    await renderPage(probe, opts);
    await screen.findByText(/^\[/, undefined, WAIT);
    await waitFor(() => expect(now()).toContain(want), WAIT);
    return now();
  };

  it('the list of commands is the manifest\'s, and Senders and Webhooks have their own', () => {
    expect([...ALL_COMMANDS].sort()).toEqual((page.commands ?? []).map((c) => c.id).sort());
    expect(page.commands!.find((c) => c.id === 'senders')).toMatchObject({ label: 'cmd.senders', to: '/mail/senders' });
    expect(page.commands!.find((c) => c.id === 'hooks')).toMatchObject({ label: 'cmd.hooks', to: '/mail/hooks' });
  });

  it("a key that can't read email: every command", async () => {
    m.deny = new Set(['mail.read']);
    const ids = await hidden({}, 'open');
    expect([...ids].sort()).toEqual([...ALL_COMMANDS].sort());
    reset();
  });

  it('Email not offered yet: every command but Open inbox', async () => {
    const ids = await hidden({ state: 'notPilot' }, 'throwaway');
    expect([...ids].sort()).toEqual(ALL_COMMANDS.filter((id) => id !== 'open').sort());
    reset();
  });

  it('no mailbox yet: New throwaway address is left out', async () => {
    const ids = await hidden({ state: 'empty' }, 'throwaway');
    expect(ids).toContain('throwaway');
    reset();
  });

  it("a key that can't make changes: New throwaway address is left out", async () => {
    m.deny = new Set(['mail.manage']);
    const ids = await hidden({}, 'throwaway');
    expect(ids).toContain('newMailbox');
    reset();
  });

  it('a key pinned to one realm: Forwarding and Email webhooks are left out', async () => {
    m.pinned = fixtureWorld.realms[0]!.id;
    const ids = await hidden({ state: 'realmKeyAnswers' }, 'hooks');
    expect(ids).toContain('forwarding');
    expect(ids).not.toContain('senders');
    reset();
  });
});
