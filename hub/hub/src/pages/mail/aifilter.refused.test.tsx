// The AI filter refused because it can't run here yet (409 MAIL_FEATURE_UNAVAILABLE): the save and the test both say
// so in the page's kind words, never the generic refusal.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };
const T = { timeout: 40_000 };
const MB = '7b0000000000000000000001';
const PATH = `/mail/addresses/${MB}?section=filter`;
const KIND = strings['refusal.MAIL_FEATURE_UNAVAILABLE'];
const view = (o: Record<string, unknown> = {}) => ({ mailbox_id: MB, enabled_in: false, enabled_out: false, model: 'hoody-ai/hoody-free', rules_in: '', rules_out: '', strict_mode: false, updated_at: null, ...o });
const said = () => log.toasts.map((x) => `${x.title ?? ''} ${x.body ?? ''}`).join('\n');

afterEach(() => {
  cleanup();
  log.toasts = [];
});

describe('the AI filter refused as not available here', () => {
  it('a refused save says so in the kind words', T, async () => {
    await renderPage(page, { path: PATH, rules: [
      reply(routes.aiFilter, () => answers.ok(view())),
      reply(routes.aiFilterSet, () => answers.refused(409, 'MAIL_FEATURE_UNAVAILABLE')),
    ] });
    const on = await screen.findByRole('switch', { name: new RegExp(strings['aifilter.in']) }, WAIT);
    await waitFor(() => expect(isOff(on)).toBe(false), WAIT);
    await userEvent.click(on);
    const save = screen.getAllByRole('button', { name: strings['box.save'] }).find((b) => !isOff(b));
    expect(save).toBeTruthy();
    await userEvent.click(save!);
    await waitFor(() => expect(said()).toContain(KIND), WAIT);
  });

  it('a refused test says so in the kind words', T, async () => {
    await renderPage(page, { path: PATH, rules: [
      reply(routes.aiFilter, () => answers.ok(view())),
      reply(routes.aiFilterTest, () => answers.refused(409, 'MAIL_FEATURE_UNAVAILABLE')),
    ] });
    // Read the button again each time: the section draws it anew once the newest email is read.
    const test = () => screen.getByRole('button', { name: strings['aifilter.test'] });
    await screen.findByRole('button', { name: strings['aifilter.test'] }, WAIT);
    await waitFor(() => expect(isOff(test())).toBe(false), WAIT);
    await userEvent.click(test());
    await waitFor(() => expect(said()).toContain(KIND), WAIT);
  });
});
