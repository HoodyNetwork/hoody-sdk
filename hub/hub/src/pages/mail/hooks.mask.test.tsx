// Webhook addresses: the query (where a token often rides) shows as dots in the list and on the webhook's page, and
// the whole address only after the person presses Show.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { maskUrlQuery } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = '400000000000000000000001';
const URL_T = 'https://hooks.example.test/mail?token=s3cr3tValue';
const row = { id: ID, kind: 'incoming', target_kind: 'external', url: URL_T, computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400 };
const LOGIN = { ...row, url: 'https://u:p4ssw0rd@hooks.example.test/x' };
const rules = [reply(routes.hooks, () => answers.ok({ items: [row] })), reply(routes.hook, () => answers.ok(row))];
const seen = () => document.body.textContent ?? '';

describe('webhook addresses with a query', () => {
  it('maskUrlQuery dots out the query and the fragment, and leaves an address without them as it is', () => {
    expect(maskUrlQuery(URL_T)).toBe('https://hooks.example.test/mail?•••');
    expect(maskUrlQuery('https://a.example/x#k=1')).toBe('https://a.example/x#•••');
    expect(maskUrlQuery('https://a.example/x')).toBe('https://a.example/x');
  });

  it('maskUrlQuery dots out a login written into the address, whatever follows it', () => {
    expect(maskUrlQuery('https://u:p@hooks.example.test/x')).toBe('https://•••@hooks.example.test/x');
    expect(maskUrlQuery('https://tok@hooks.example.test')).toBe('https://•••@hooks.example.test');
    expect(maskUrlQuery('https://u:p@hooks.example.test/x?k=1')).toBe('https://•••@hooks.example.test/x?•••');
    expect(maskUrlQuery('https://a:b@c:d@hooks.example.test:8443/x')).toBe('https://•••@hooks.example.test:8443/x');
    // An @ after the host (in the path, query or fragment) is no login.
    expect(maskUrlQuery('https://hooks.example.test/@me')).toBe('https://hooks.example.test/@me');
    expect(maskUrlQuery('https://hooks.example.test/x?to=a@b.example')).toBe('https://hooks.example.test/x?•••');
    // A backslash ends the host as a slash does for a web address, so what follows it is no login either.
    expect(maskUrlQuery('https://hooks.example.test\\@evil.example/x')).toBe('https://hooks.example.test\\@evil.example/x');
  });

  it('the list shows the address with its query dotted out', async () => {
    await renderPage(page, { path: '/mail/hooks', rules });
    await waitFor(() => expect(seen()).toContain('hooks.example.test/mail?•••'), WAIT);
    expect(seen()).not.toContain('s3cr3tValue');
    cleanup();
  });

  it("the webhook's page dots it out too, and Show reveals the whole address", async () => {
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules });
    const show = await screen.findByRole('button', { name: strings['hook.urlShow'] }, WAIT);
    expect(seen()).not.toContain('s3cr3tValue');
    await userEvent.click(show);
    await waitFor(() => expect(seen()).toContain('s3cr3tValue'), WAIT);
    expect(screen.getByRole('button', { name: strings['hook.urlHide'] })).toBeTruthy();
    cleanup();
  });

  it('a login in the address is dotted out in the list and on the webhook page until Show', async () => {
    const login = [reply(routes.hooks, () => answers.ok({ items: [LOGIN] })), reply(routes.hook, () => answers.ok(LOGIN))];
    await renderPage(page, { path: '/mail/hooks', rules: login });
    await waitFor(() => expect(seen()).toContain('•••@hooks.example.test/x'), WAIT);
    expect(seen()).not.toContain('p4ssw0rd');
    cleanup();
    await renderPage(page, { path: `/mail/hooks/${ID}`, rules: login });
    const show = await screen.findByRole('button', { name: strings['hook.urlShow'] }, WAIT);
    expect(seen()).not.toContain('p4ssw0rd');
    await userEvent.click(show);
    await waitFor(() => expect(seen()).toContain('p4ssw0rd'), WAIT);
    cleanup();
  });
});
