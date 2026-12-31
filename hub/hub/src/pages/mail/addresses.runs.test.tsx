// A new address name with two dots, hyphens or underscores in a row: the name field says so and the page asks the API
// nothing about it (the API refuses such a new name). A name the page lets through but the API's rule for new names
// refuses ends in the whole name rule (never a bare "couldn't"), the form is freed and the name stays in the field.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import { world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[], errors: [] as { title: string; status: unknown; outcome: unknown }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return {
    ...m,
    showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; },
    showErrorToast: (title: string, e: { status?: unknown; outcome?: unknown } | null) => { log.errors.push({ title, status: e?.status, outcome: e?.outcome }); return 'toast-2'; },
  };
});

const WAIT = { timeout: 8000 };
afterEach(() => {
  cleanup();
  log.toasts = [];
  log.errors = [];
});
const S = strings as Record<string, string | undefined>;
const RUNS = S['addr.problem.runs'] ?? '(no string addr.problem.runs)';

async function newAlias(rules: ReturnType<typeof reply>[]) {
  await renderPage(page, { rules: [...rules, ...world()], path: '/mail/addresses?new=alias' });
  const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
  const name = within(d).getByRole('textbox', { name: strings['addr.local'] });
  const create = () => within(d).getByRole('button', { name: strings['addr.createAlias'] });
  return { d, name, create };
}

describe('a new address name with signs in a row', () => {
  it('a name with two signs in a row says so and asks the API nothing', async () => {
    const asked: string[] = [];
    const check = reply(routes.addressCheck, (r) => {
      asked.push(String(r.query.local_part ?? ''));
      return { status: 200, body: { statusCode: 200, message: 'OK', data: { available: true } } };
    });
    const { name, create } = await newAlias([check]);
    await userEvent.type(name, 'ab--cd');
    await waitFor(() => expect(name).toHaveAccessibleDescription(expect.stringContaining(RUNS)), WAIT);
    expect(create()).toBeDisabled();
    // Past the field's pause (400 ms): still no check for that name.
    await new Promise((r) => setTimeout(r, 900));
    expect(asked).not.toContain('ab--cd');
    // One sign between letters is a name again: it is checked.
    await userEvent.clear(name);
    await userEvent.type(name, 'ab-cd');
    await waitFor(() => expect(asked).toContain('ab-cd'), WAIT);
    expect(name).not.toHaveAccessibleDescription(expect.stringContaining(RUNS));
  });

  it('a name the Hub lets through but the API refuses says the whole name rule and frees the form', async () => {
    // The API's rule for new names refuses a name the page's own check took (the two rules differ): the page can't
    // tell which part failed, so it says the whole rule, on a new alias and on a new mailbox alike.
    const refused = { status: 400, body: { statusCode: 400, error: 'MAIL_INVALID', message: 'no', data: { field: 'local_part' } } };
    for (const [kind, route, title] of [['alias', routes.addressAdd, strings['addr.newAlias']], ['mailbox', routes.mailboxAdd, strings['addr.newMailbox']]] as const) {
      await renderPage(page, { rules: [reply(route, () => refused), ...world()], path: `/mail/addresses?new=${kind}` });
      const d = await screen.findByRole('dialog', { name: new RegExp(title) }, WAIT);
      const name = within(d).getByRole('textbox', { name: strings['addr.local'] });
      const create = () => within(d).getByRole('button', { name: strings[kind === 'alias' ? 'addr.createAlias' : 'addr.create'] });
      await userEvent.type(name, 'abcd');
      await waitFor(() => expect(create().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
      await userEvent.click(create());
      await waitFor(() => expect(log.toasts.length + log.errors.length).toBe(1), WAIT);
      expect(log.toasts, kind).toEqual([expect.objectContaining({ title: strings['addr.createFailed'], body: S['addr.problem.rule'] ?? '(no string addr.problem.rule)' })]);
      // The form is free again, still open, with the name as it was typed.
      await waitFor(() => expect(create().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
      expect(name).toHaveValue('abcd');
      expect(screen.getByRole('dialog', { name: new RegExp(title) })).toBe(d);
      cleanup();
      log.toasts = [];
      log.errors = [];
    }
  });

  it('a refusal the page has its own words for still says them', async () => {
    const add = reply(routes.addressAdd, () => ({ status: 409, body: { statusCode: 409, error: 'MAIL_ADDRESS_UNAVAILABLE', message: 'no', data: {} } }));
    const { d, name, create } = await newAlias([add]);
    await userEvent.type(name, 'abcd');
    await waitFor(() => expect(create().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(create());
    await waitFor(() => expect(log.toasts.map((x) => x.body ?? '')).toEqual([strings['refusal.MAIL_ADDRESS_UNAVAILABLE']]), WAIT);
    expect(log.errors).toEqual([]);
    await waitFor(() => expect(create().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    expect(name).toHaveValue('abcd');
    expect(screen.getByRole('dialog', { name: new RegExp(strings['addr.newAlias']) })).toBe(d);
  });
});
