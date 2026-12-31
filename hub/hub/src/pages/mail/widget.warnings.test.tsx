// Email outside the mail page: the Home widget, the left-menu count's words, Jump to's commands.
//   - the widget warns about the first account problem (sending paused, a failing domain, forwarding paused, today's
//     sending limit used up) with a row that leads to its fix, and leaves out "sent today" on a plan without sending;
//   - its first action writes an email (View all already opens the inbox), off while sending is paused; no info tone;
//   - a failed read says "Couldn't load Email" with Try again; a key that can't read email says so, with no Try again;
//   - Email not offered yet: one short sentence that fits the compact line;
//   - outside All realms the unread count says it is this realm's;
//   - the nav count's name and tip carry the page name and the number;
//   - Jump to: Compose finds Write an email, a new address and the addresses and settings have commands, throwaway
//     is found by "email", Open inbox; Write an email is left out with no mailbox or in reply-only mode, and New email
//     address once every mailbox slot is used.
// The widget leaves Write an email out on reply-only and no-sending plans, and its compact error is the title
//   alone; Jump to leaves Write an email out with no mailbox the person may edit.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { makeT } from '@kit';
import { mailSummaryRoute } from './data';
import { usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import useMailSearchHide from './searchHide';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const widget = { ...page, load: () => import('./widget') };
const NOW = Math.floor(Date.now() / 1000);
const summary = (o: Record<string, unknown> = {}) =>
  reply(mailSummaryRoute, () => answers.ok({ data: {
    mailboxes: [{ id: '7b0000000000000000000001', address: 'ada@hoody.email', unread: { inbox: 3, held: 0, spam: 0 } }],
    unread_total: 3, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60, sends_today: 12, sends_max: 100, ...o,
  } }));
const usageRule = (mode: string) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({ mode }), sending: { mode, state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));

async function warnRow(state: string | undefined, rules: ReturnType<typeof summary>[] = []) {
  await renderPage(widget, { ...(state ? { state } : {}), rules });
  const list = await screen.findByRole('list', { name: strings['widget.title'] }, WAIT);
  return within(list).getByRole('link');
}

describe('the widget warns about the first account problem, with the way to its fix', () => {
  it.each([
    ['suspended', 'widget.sendPaused', '/mail'],
    ['domainFailing', 'widget.domainFailing', '/mail/domains'],
    ['fwdPaused', 'widget.fwdPaused', '/mail/forwarding'],
  ] as const)('state %s: %s, to %s', async (state, key, to) => {
    const link = await warnRow(state);
    expect(link).toHaveTextContent(strings[key]);
    // The Hub's links are hash routes (#/mail...).
    expect((link.getAttribute('href') ?? '').replace(/^#/, '').split('?')[0]).toBe(to);
    cleanup();
  });

  it("today's sending limit used up: says so and leads to Usage", async () => {
    const link = await warnRow(undefined, [summary({ sends_today: 100, sends_max: 100 })]);
    expect(link).toHaveTextContent(strings['widget.capFull']);
    expect(link.getAttribute('href') ?? '').toContain('/mail/usage');
    cleanup();
  });

  it('nothing wrong: no warning row', async () => {
    // (The default world holds one email in Held, which is a row of its own now: a summary with nothing held.)
    await renderPage(widget, { rules: [summary()] });
    await screen.findByText('3', undefined, WAIT);
    expect(screen.queryByRole('list', { name: strings['widget.title'] })).toBeNull();
    cleanup();
  });

  it('a plan without sending (sends_max 0) shows no "sent today"', async () => {
    await renderPage(widget, { rules: [summary({ sends_today: 0, sends_max: 0 })] });
    await screen.findByText('3', undefined, WAIT);
    expect(screen.queryByText(strings['widget.sends'])).toBeNull();
    cleanup();
  });
});

describe('the first action writes an email', () => {
  it('Write an email opens Compose; no second Open inbox beside View all', async () => {
    await renderPage(widget, {});
    const write = await screen.findByRole('link', { name: strings['widget.compose'] }, WAIT);
    expect(write.getAttribute('href') ?? '').toContain('/mail?new=1');
    expect(screen.queryByRole('link', { name: /^Open inbox$/ })).toBeNull();
    cleanup();
  });

  // where Compose could not send a new email, the widget leaves Write an email out (as Jump to does).
  it.each(['reply_only', 'none'] as const)('sending mode %s: no Write an email; New throwaway address stays', async (mode) => {
    await renderPage(widget, { rules: [usageRule(mode)] });
    await screen.findByRole('link', { name: strings['widget.throwaway'] }, WAIT);
    await waitFor(() => expect(screen.queryByRole('link', { name: strings['widget.compose'] })).toBeNull(), WAIT);
    cleanup();
  });

  it('sending paused: no Write an email', async () => {
    await renderPage(widget, { state: 'suspended' });
    await screen.findByText(strings['widget.sendPaused'], undefined, WAIT);
    expect(screen.queryByRole('link', { name: strings['widget.compose'] })).toBeNull();
    cleanup();
  });
});

describe('a failed read', () => {
  it('says Couldn\'t load Email, with Try again', async () => {
    await renderPage(widget, { state: 'error' });
    const alert = await screen.findByRole('alert', undefined, WAIT);
    expect(alert).toHaveTextContent(strings['widget.error']);
    expect(within(alert).getByRole('button', { name: /try again/i })).toBeInTheDocument();
    // one line in a small card: the title alone, the rejection's sentence only in Details.
    const line = [...alert.querySelectorAll('span')].find((el) => (el.textContent ?? '').startsWith(strings['widget.error']));
    expect(line?.textContent).toBe(strings['widget.error']);
    cleanup();
  });

  it('a key that can\'t read email: says so, and offers no Try again', async () => {
    await renderPage(widget, { rules: [reply(mailSummaryRoute, () => answers.refused(403, 'INSUFFICIENT_PERMISSIONS'))] });
    const alert = await screen.findByRole('alert', undefined, WAIT);
    expect(alert).toHaveTextContent(strings['tok.read']);
    expect(within(alert).queryByRole('button', { name: /try again/i })).toBeNull();
    cleanup();
  });
});

describe('Email not offered yet', () => {
  it('one short sentence that fits the compact line', async () => {
    await renderPage(widget, { state: 'notPilot' });
    expect(await screen.findByText(strings['widget.notYet'], undefined, WAIT)).toBeInTheDocument();
    expect(strings['widget.notYet'].length).toBeLessThanOrEqual(45);
    cleanup();
  });
});

describe('the unread count names its realm', () => {
  it('one realm shown: "unread in this realm"', async () => {
    await renderPage(widget, { realm: fixtureWorld.realms[0]!.id });
    expect(await screen.findByText(strings['widget.unreadRealm'], undefined, WAIT)).toBeInTheDocument();
    cleanup();
  });

  it('All realms: "unread"', async () => {
    await renderPage(widget, { realm: 'all' });
    expect(await screen.findByText(strings['widget.unread'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['widget.unreadRealm'])).toBeNull();
    cleanup();
  });
});

describe('the left-menu count names Email and the number', () => {
  const t = makeT(strings);
  it('name and tip, plural by count', () => {
    expect(page.navCount).toMatchObject({ label: 'navCount.label', tip: 'navCount.tip' });
    expect(t('navCount.label', { name: 'Email', count: 1 })).toBe('Email, 1 unread email');
    expect(t('navCount.label', { name: 'Email', count: 3 })).toBe('Email, 3 unread emails');
    expect(t('navCount.tip', { count: 3 })).toBe('3 unread emails');
  });
});

describe('Jump to', () => {
  const cmd = (id: string) => page.commands!.find((c) => c.id === id);
  it('compose finds Write an email; email finds New throwaway address; Open inbox', () => {
    expect(cmd('compose')?.keywords).toContain('compose');
    expect(cmd('throwaway')?.keywords).toContain('email');
    expect(strings['cmd.open']).toBe('Open inbox');
  });

  it('a new address and the addresses and settings have their own commands', () => {
    expect(cmd('newMailbox')).toMatchObject({ label: 'cmd.newMailbox', to: '/mail/addresses?new=mailbox' });
    expect(cmd('newMailbox')?.keywords).toEqual(expect.arrayContaining(['new address', 'create mailbox']));
    expect(cmd('addresses')).toMatchObject({ label: 'cmd.addresses', to: '/mail/addresses' });
    expect(cmd('addresses')?.keywords).toEqual(expect.arrayContaining(['settings', 'signature', 'auto-reply']));
  });
});

describe('Write an email is left out where Compose could not send', () => {
  const Probe = () => <output>{JSON.stringify(useMailSearchHide()?.commands ?? null)}</output>;
  const probe = { ...page, load: async () => ({ default: Probe }) };
  const now = (): string[] => {
    const v = JSON.parse(document.querySelector('output')?.textContent ?? 'null') as string[] | null;
    return v ?? [];
  };
  /** The ids left out once `want` is (the usage and summary reads answer in either order). */
  const hidden = async (opts: Parameters<typeof renderPage>[1], want?: string) => {
    await renderPage(probe, opts);
    await screen.findByText(/^\[/, undefined, WAIT);
    if (want) await waitFor(() => expect(now()).toContain(want), WAIT);
    return now();
  };

  it('no mailbox yet: hidden', async () => {
    const ids = await hidden({ state: 'empty' }, 'compose');
    expect(ids).toContain('compose');
    cleanup();
  });

  it('reply-only mode: hidden', async () => {
    const ids = await hidden({ rules: [usageRule('reply_only')] }, 'compose');
    expect(ids).toContain('compose');
    cleanup();
  });

  it('mailboxes, full sending and room for a mailbox: both shown', async () => {
    const ids = await hidden({});
    expect(ids).not.toContain('compose');
    expect(ids).not.toContain('newMailbox');
    cleanup();
  });

  // Compose offers only mailboxes the person may edit; with none of those there is nothing to send from.
  it('only a mailbox shared to read: Write an email is left out', async () => {
    const readOnly = reply(routes.mailboxes, () => answers.ok({
      items: [{
        id: '7b0000000000000000000003', address: 'orders@hoody.email', display_name: 'Orders', signature_text: '', state: 'active', role: 'read', unread: { inbox: 0, held: 0, spam: 0 },
        storage: { used_bytes: 1, max_bytes: 2048 * 1024 * 1024, as_of: NOW - 300 }, plus_addressing: true, created_at: NOW - 86400, retention_days: 'none', trash_days: 30,
        realm_ids: [fixtureWorld.realms[0]!.id], project_id: null, pgp_encrypt_fingerprint: null, revision: 1,
      }],
      next_cursor: null,
    }));
    const ids = await hidden({ rules: [readOnly] }, 'compose');
    expect(ids).toContain('compose');
    cleanup();
  });

  it('every mailbox slot used: New email address is left out (Addresses keeps New mailbox off)', async () => {
    const ids = await hidden({ state: 'limitMailboxes' }, 'newMailbox');
    expect(ids).toContain('newMailbox');
    expect(ids).not.toContain('addresses');
    cleanup();
  });
});

describe('Compose opened with no mailbox says what to do', () => {
  it('Send is off with "Create a mailbox first.", not "Pick a mailbox to send from."', async () => {
    await renderPage(page, { state: 'empty', path: '/mail?new=1' });
    const dialog = await screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
    await waitFor(() => expect(dialog).toHaveTextContent(strings['compose.noBoxYet']), WAIT);
    expect(dialog).not.toHaveTextContent(strings['compose.noMailbox']);
    cleanup();
  });
});
