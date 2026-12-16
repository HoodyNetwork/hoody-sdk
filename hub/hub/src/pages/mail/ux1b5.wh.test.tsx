// What needs the key's rights or the summary's answer set by hand:
//   - the widget's read denied: a read that failed for a passing reason (the token refresh or the API unavailable, the
//     session signed out or changed under it, a timeout) says Couldn't load Email with Try again; only a 403 or a real
//     refusal of the key says the key can't read email;
//   - the stale read's compact line is its title alone;
//   - Jump to leaves out Write an email for a key that can't send, and New email address for a key
//     that can't manage;
//   - a verified domain with every record found, seen without Check now, says setup finishes at the
//     next check.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type HubError } from '@core';
import type * as Core from '@core';
import page from './page';
import { routes } from './routes';
import useMailSearchHide from './searchHide';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({
  send: true,
  manage: true,
  summary: null as null | { data: unknown; error: HubError | null; refetch: () => void },
}));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return {
    ...core,
    useCan: (name: string) => (name === 'mail.send' && !h.send) || (name === 'mail.manage' && !h.manage) ? false : core.useCan(name),
    useMailSummary: () => h.summary ?? core.useMailSummary(),
  };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const widget = { ...page, load: () => import('./widget') };
afterEach(() => {
  cleanup();
  h.send = true;
  h.manage = true;
  h.summary = null;
});

const DATA = {
  mailboxes: [{ id: '7b0000000000000000000001', address: 'ada@hoody.email', unread: { inbox: 3, held: 0, spam: 0 } }],
  unread_total: 3, sending_state: 'ok', forwarding_paused: false, domains_failing: 0, poll_seconds: 60, sends_today: 12, sends_max: 100,
};
/** The compact line's text before Try again: the span that starts with the title. */
const lineOf = (alert: HTMLElement, title: string) => [...alert.querySelectorAll('span')].find((el) => (el.textContent ?? '').startsWith(title))?.textContent;

describe('the widget: a read that failed for a passing reason is not a refused key', () => {
  it.each([
    ['the token refresh unavailable', { kind: 'not_sent', notSent: true, code: 'REFRESH_UNAVAILABLE', status: 503 }],
    ['maintenance met by the refresh', { kind: 'not_sent', notSent: true, code: 'API_MAINTENANCE', status: 503 }],
    ['the session signed out or changed', { kind: 'not_sent', notSent: true, status: 401, superseded: true, code: 'UNAUTHORIZED' }],
    ['a timeout', { kind: 'not_sent', notSent: true, code: 'TIMEOUT' }],
  ] as const)('%s: Couldn\'t load Email, with Try again', async (_what, error) => {
    const refetch = vi.fn();
    h.summary = { data: null, error: error as HubError, refetch };
    await renderPage(widget, {});
    const alert = await screen.findByRole('alert', undefined, WAIT);
    expect(alert).toHaveTextContent(strings['widget.error']);
    expect(alert).not.toHaveTextContent(strings['tok.read']);
    await userEvent.setup().click(within(alert).getByRole('button', { name: /try again/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it.each([
    ['a 403', { status: 403, code: 'INSUFFICIENT_PERMISSIONS' }],
    ['a refusal of the key before sending', { kind: 'not_sent', notSent: true, code: 'TOKEN_SESSION_REFUSED' }],
  ] as const)('%s: the key can\'t read email, no Try again', async (_what, error) => {
    h.summary = { data: null, error: error as HubError, refetch: vi.fn() };
    await renderPage(widget, {});
    const alert = await screen.findByRole('alert', undefined, WAIT);
    expect(alert).toHaveTextContent(strings['tok.read']);
    expect(within(alert).queryByRole('button', { name: /try again/i })).toBeNull();
  });
});

describe('the widget: an older answer with a failed read again', () => {
  it('the compact line is the title alone; Try again stays', async () => {
    h.summary = { data: DATA, error: { status: 500, code: 'INTERNAL_ERROR' } as HubError, refetch: vi.fn() };
    await renderPage(widget, {});
    const alert = await screen.findByRole('alert', undefined, WAIT);
    expect(lineOf(alert, strings['widget.stale'])).toBe(strings['widget.stale']);
    expect(within(alert).getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

describe('Jump to: what the key can\'t do is left out', () => {
  const Probe = () => <output>{JSON.stringify(useMailSearchHide()?.commands ?? null)}</output>;
  const probe = { ...page, load: async () => ({ default: Probe }) };
  const now = (): string[] => JSON.parse(document.querySelector('output')?.textContent ?? 'null') as string[] | null ?? [];
  const hidden = async (want: string) => {
    await renderPage(probe, {});
    await screen.findByText(/^\[/, undefined, WAIT);
    await waitFor(() => expect(now()).toContain(want), WAIT);
    return now();
  };

  it('a key that can\'t send: Write an email is left out, New email address stays', async () => {
    h.send = false;
    const ids = await hidden('compose');
    expect(ids).toContain('compose');
    expect(ids).not.toContain('newMailbox');
  });

  it('a key that can\'t manage: New email address is left out, Write an email stays', async () => {
    h.manage = false;
    const ids = await hidden('newMailbox');
    expect(ids).toContain('newMailbox');
    expect(ids).not.toContain('compose');
  });
});

describe('a verified domain with every record found, without Check now', () => {
  const ID = 'd00000000000000000000009';
  const n = 'new.example.test';
  const row = {
    id: ID, name: n, name_unicode: n, state: 'verified', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null,
    realm_ids: [], last_check_at: NOW - 600, next_check_at: NOW + 600, created_at: NOW - 86400, revision: 1,
    dns_records: [
      { record: 'proof', type: 'TXT', name: `_hoody.${n}`, value: 'hoody-verify=1', observed: ['hoody-verify=1'] },
      { record: 'mx', type: 'MX', name: n, value: 'mx1.hoody.email', priority: 10, observed: ['mx1.hoody.email'] },
      { record: 'dkim', type: 'CNAME', name: `hdy1._domainkey.${n}`, value: 'hdy1.dkim.hoody.email', observed: ['hdy1.dkim.hoody.email'] },
    ],
  };

  it('a key that can\'t manage: says setup finishes at the next check, never "Press Check now"', async () => {
    h.manage = false;
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.domain, () => answers.ok(row))] });
    expect(await screen.findByText(strings['domain.verifiedAllFoundWait'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['domain.verifiedAllFound'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['domain.check'] })).toBeNull();
  });

  it('with Check now: the Check now wording stays', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.domain, () => answers.ok(row))] });
    expect(await screen.findByText(strings['domain.verifiedAllFound'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['domain.check'] })).toBeInTheDocument();
  });
});
