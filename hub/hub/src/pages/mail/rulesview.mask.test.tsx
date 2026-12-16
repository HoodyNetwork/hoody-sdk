// A mailbox's rules view lists its webhooks: a web address's query shows as dots there too (a token can ride in it).
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const row = { id: '400000000000000000000009', kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/in?token=s3cr3tValue', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400 };

describe('mail rules view', () => {
  it("shows a webhook's address with its query dotted out", async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=rules`, rules: [reply(routes.hooks, () => answers.ok({ items: [row] }))] });
    await screen.findByText((_, el) => (el?.textContent ?? '').includes('hooks.example.test/in?•••') && el!.children.length === 0, undefined, WAIT);
    expect(document.body.textContent ?? '').not.toContain('s3cr3tValue');
    expect(screen.getAllByText(strings['tab.hooks']).length).toBeGreaterThan(0);
    cleanup();
  });
});
