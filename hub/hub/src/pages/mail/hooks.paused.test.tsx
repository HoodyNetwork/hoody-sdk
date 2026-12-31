// Webhooks and the AI filter paused by Hoody (403 MAIL_HOOKS_SUSPENDED): a test of either says that they are paused, never
// that the person has no permission (the kit's words for a 403 whose code the route does not name).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, errorInfo, reply } from '@core';
import { errorSentence } from '@kit';
import kitStates from '@kit/states/strings.en.json';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

// Both ways a refusal is told: the page's own sentence, and the kit's words for the error.
const log = vi.hoisted(() => ({ said: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  showToast: (c: { body?: string }) => { log.said.push(c.body ?? ''); return 'toast-1'; },
  showErrorToast: (_title: string, error: unknown) => { log.said.push(errorSentence(errorInfo(error))); return 'toast-2'; },
}));

const WAIT = { timeout: 8000 };
const T = { timeout: 40_000 };
const HOOK = '400000000000000000000009';
const MB = '7b0000000000000000000001';
const PAUSED = strings['refusal.MAIL_HOOKS_SUSPENDED'];
const hook = { id: HOOK, kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: 1_790_000_000, updated_at: 1_790_000_000 };
const refused = () => answers.refused(403, 'MAIL_HOOKS_SUSPENDED');

afterEach(() => {
  cleanup();
  log.said = [];
});

/** Presses the test button once it is on (read again each time: the section may draw it anew) and reads the answer. */
async function pressed(name: string): Promise<void> {
  await screen.findByRole('button', { name }, WAIT);
  await waitFor(() => expect(isOff(screen.getByRole('button', { name }))).toBe(false), WAIT);
  await userEvent.click(screen.getByRole('button', { name }));
  await waitFor(() => expect(log.said.length).toBeGreaterThan(0), WAIT);
  expect(log.said).toEqual([PAUSED]);
  expect(`${log.said.join(' ')} ${document.body.textContent ?? ''}`).not.toContain(kitStates['err.forbidden']);
}

describe('webhooks and the AI filter are paused', () => {
  it('a refused webhook test says so, not that a permission is missing', T, async () => {
    await renderPage(page, { path: `/mail/hooks/${HOOK}`, rules: [
      reply(routes.hooks, () => answers.ok({ items: [hook] })),
      reply(routes.hook, () => answers.ok(hook)),
      reply(routes.hookTest, refused),
    ] });
    await pressed(strings['hook.sendTest']);
  });

  it('a refused AI filter test says the same', T, async () => {
    await renderPage(page, { path: `/mail/addresses/${MB}?section=filter`, rules: [
      reply(routes.aiFilter, () => answers.ok({ mailbox_id: MB, enabled_in: false, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: '', rules_out: '', strict_mode: false, updated_at: null })),
      reply(routes.aiFilterTest, refused),
    ] });
    await pressed(strings['aifilter.test']);
  });

  it.each(['hookTest', 'aiFilterTest'] as const)('%s names the code, so the error\'s details keep it', (k) => {
    expect((routes[k] as { codes?: readonly string[] }).codes).toContain('MAIL_HOOKS_SUSPENDED');
  });
});
