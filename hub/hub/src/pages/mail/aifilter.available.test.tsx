// The AI filter where it can't run yet: it can't be turned on or tested, and says so; a filter already on stays editable
// and can be turned off; an answer without the field acts as before.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const MB = '7b0000000000000000000001';
const PATH = `/mail/addresses/${MB}?section=filter`;
const view = (o: Record<string, unknown> = {}) => ({ mailbox_id: MB, enabled_in: false, enabled_out: false, model: 'small-model', rules_in: '', rules_out: '', strict_mode: false, updated_at: null, ...o });
const NOT_HERE = "The AI filter isn't available here yet.";

afterEach(() => cleanup());

describe('the AI filter where it is not available', () => {
  it('cannot be switched on or tested, and says so', async () => {
    await renderPage(page, { path: PATH, rules: [reply(routes.aiFilter, () => answers.ok(view({ available: false })))] });
    const on = await screen.findByRole('switch', { name: new RegExp(strings['aifilter.in']) }, WAIT);
    await waitFor(() => expect(screen.getAllByText(NOT_HERE).length).toBeGreaterThan(0), WAIT);
    expect(isOff(on)).toBe(true);
    expect(isOff(screen.getByRole('button', { name: strings['aifilter.test'] }))).toBe(true);
  });

  it('a filter already on stays editable and can be turned off', async () => {
    const sent: unknown[] = [];
    await renderPage(page, { path: PATH, rules: [
      reply(routes.aiFilter, () => answers.ok(view({ enabled_in: true, available: false }))),
      reply(routes.aiFilterSet, (q) => { sent.push(q.body); return answers.ok(view({ ...(q.body as object), available: false })); }),
    ] });
    const on = await screen.findByRole('switch', { name: new RegExp(strings['aifilter.in']) }, WAIT);
    expect(isOff(on)).toBe(false);
    expect(isOff(screen.getByRole('textbox', { name: new RegExp(strings['aifilter.rulesIn']) }))).toBe(false);
    await userEvent.click(on);
    const save = screen.getAllByRole('button', { name: strings['box.save'] }).find((b) => !isOff(b));
    expect(save).toBeTruthy();
    await userEvent.click(save!);
    await waitFor(() => expect(sent).toHaveLength(1), WAIT);
    expect((sent[0] as { enabled_in: boolean }).enabled_in).toBe(false);
  });

  it('an answer without the field acts as available', async () => {
    await renderPage(page, { path: PATH, rules: [reply(routes.aiFilter, () => answers.ok(view()))] });
    const on = await screen.findByRole('switch', { name: new RegExp(strings['aifilter.in']) }, WAIT);
    expect(isOff(on)).toBe(false);
    expect(screen.queryByText(NOT_HERE)).toBeNull();
  });
});

describe('a refused switch-on', () => {
  it('has its own kind words', () => {
    expect((strings as Record<string, string>)['refusal.MAIL_FEATURE_UNAVAILABLE']).toBe("This isn't available here yet.");
  });
});
