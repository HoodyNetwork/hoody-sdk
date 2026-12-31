// Webhooks on the web, a few of them: a list that cannot be read again says so and stays; a link that asks for a kind or for words
// gets the table, which answers it.
// drawn: whether a few webhooks stand as rows or as a table, and what a failed read leaves, shows only on the drawn page
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import lanes from './parts/Lanes.strings.en.json';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const hook = (n: number, host: string, kind: string) => ({
  id: `40000000000000000000000${n}`, kind, target_kind: 'external', url: `https://${host}/mail`, computer_id: null, port: null, path: null, mailbox_ids: [],
  timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'abcd', created_at: NOW - 86400,
});
const two = { items: [hook(1, 'one.example.test', 'incoming'), hook(2, 'two.example.test', 'incoming_strict')] };
const seen = () => document.body.textContent ?? '';
afterEach(() => cleanup());

describe('a few webhooks', () => {
  it('a list that cannot be read again says so, and the webhooks stay', async () => {
    let n = 0;
    await renderPage(page, { path: '/mail/hooks', rules: [reply(routes.hooks, () => (n++ ? answers.refused(500, 'SERVER_ERROR') : answers.ok(two)))] });
    await waitFor(() => expect(seen()).toContain('one.example.test'), WAIT);
    expect(screen.queryByText(lanes['hook.old'])).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['list.again'] }));
    expect(await screen.findByText(lanes['hook.old'], undefined, WAIT)).toBeInTheDocument();
    expect(seen()).toContain('two.example.test');
  });

  it.each([['kind=incoming_strict'], ['q=two.example']])('a link with %s shows what it asks for', async (ask) => {
    await renderPage(page, { path: `/mail/hooks?${ask}`, rules: [reply(routes.hooks, () => answers.ok(two))] });
    await waitFor(() => expect(seen()).toContain('two.example.test'), WAIT);
    expect(seen()).not.toContain('one.example.test');
  });
});
