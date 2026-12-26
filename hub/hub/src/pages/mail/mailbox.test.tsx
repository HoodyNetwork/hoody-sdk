// Mailbox settings: a shorter "Keep email for" asks first (older mail goes for good);
// the AI filter's Test runs the saved filter, so it waits for unsaved edits; the auto-reply's subject and message are
// marked required; a PGP key's Remove asks first, a published key says so at rest, and Add key says why it waits.
// An AI filter edit that was undone leaves nothing to save and Test runs again.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { retentionShortens } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const days = (n: number): string => strings[n === 1 ? 'addr.days_one' : 'addr.days_other'].replace('{{count}}', String(n));

describe('Keep email for: a shorter time asks first', () => {
  async function open() {
    const bodies: Record<string, unknown>[] = [];
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=data`,
      rules: [reply(routes.mailboxSet, (r) => { bodies.push((r.body ?? {}) as Record<string, unknown>); return answers.refused(500, 'SERVER_ERROR'); })],
    });
    const select = await screen.findByRole('button', { name: new RegExp(strings['box.retention']) }, { timeout: 10000 });
    return { bodies, user, select };
  }

  it('from No limit to 30 days: the danger confirm names the days and nothing is saved until Shorten', { timeout: 40_000 }, async () => {
    const { bodies, user, select } = await open();
    await user.click(select);
    await user.click(await screen.findByRole('option', { name: days(30) }));
    const dialog = await screen.findByRole('alertdialog', undefined, WAIT);
    expect(dialog).toHaveTextContent(strings['box.retentionLowerTitle'].replace('{{days}}', days(30)));
    expect(dialog).toHaveTextContent(strings['box.retentionLowerBody'].replace('{{days}}', days(30)));
    expect(bodies).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: strings['box.trashLowerConfirm'] }));
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0), WAIT);
    expect(bodies[0]).toMatchObject({ retention_days: 30 });
    cleanup();
  });

  it('cancelling saves nothing', { timeout: 40_000 }, async () => {
    const { bodies, user, select } = await open();
    await user.click(select);
    await user.click(await screen.findByRole('option', { name: days(90) }));
    const dialog = await screen.findByRole('alertdialog', undefined, WAIT);
    await user.click(within(dialog).getByRole('button', { name: /^Cancel$/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(bodies).toEqual([]);
    cleanup();
  });

  it('what counts as shorter: any number below what is kept now (No limit, the plan default, or a number)', () => {
    expect(retentionShortens('none', 365)).toBe(true);
    expect(retentionShortens(90, 30)).toBe(true);
    expect(retentionShortens(90, 90)).toBe(false);
    expect(retentionShortens(30, 90)).toBe(false);
    // On the plan's default, any number: the plan can keep email longer by now than the page has read.
    expect(retentionShortens(null, 30)).toBe(true);
    expect(retentionShortens(null, 365)).toBe(true);
  });
});

describe('AI filter Test runs the saved filter', () => {
  it('with unsaved edits, Test waits and says to save first', { timeout: 40_000 }, async () => {
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=filter`,
      rules: [reply(routes.aiFilter, () => answers.ok({ mailbox_id: MB_MAIN, enabled_in: false, enabled_out: false, model: 'm-1', rules_in: '', rules_out: '', strict_mode: false, updated_at: null }))],
    });
    const rulesBox = await screen.findByRole('textbox', { name: new RegExp(strings['aifilter.rulesIn']) }, WAIT);
    const test = screen.getByRole('button', { name: strings['aifilter.test'] });
    await waitFor(() => expect(test).not.toHaveAccessibleDescription(strings['aifilter.pickFirst']), WAIT);
    await user.type(rulesBox, 'Hold invoices');
    await waitFor(() => expect(screen.getByRole('button', { name: strings['aifilter.test'] })).toHaveAccessibleDescription(strings['aifilter.saveFirst']), WAIT);
    expect(screen.getByRole('button', { name: strings['aifilter.test'] }).getAttribute('aria-disabled')).toBe('true');
    cleanup();
  });
});

describe('AI filter: an edit that was undone is no edit', () => {
  it('typed and taken back: Test runs again and Save says nothing changed', { timeout: 40_000 }, async () => {
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=filter`,
      rules: [reply(routes.aiFilter, () => answers.ok({ mailbox_id: MB_MAIN, enabled_in: false, enabled_out: false, model: 'm-1', rules_in: '', rules_out: '', strict_mode: false, updated_at: null }))],
    });
    const rulesBox = await screen.findByRole('textbox', { name: new RegExp(strings['aifilter.rulesIn']) }, WAIT);
    const test = () => screen.getByRole('button', { name: strings['aifilter.test'] });
    await waitFor(() => expect(test()).not.toHaveAccessibleDescription(strings['aifilter.pickFirst']), WAIT);
    const section = (await screen.findByRole('heading', { name: strings['aifilter.title'] }, WAIT)).closest('section') as HTMLElement;
    await user.type(rulesBox, 'Hold');
    await waitFor(() => expect(test()).toHaveAccessibleDescription(strings['aifilter.saveFirst']), WAIT);
    expect(within(section).getByRole('button', { name: strings['box.save'] })).toBeInTheDocument();
    await user.clear(rulesBox);
    await waitFor(() => expect(test()).not.toHaveAccessibleDescription(strings['aifilter.saveFirst']), WAIT);
    await waitFor(() => expect(within(section).queryByRole('button', { name: strings['box.save'] })).toBeNull(), WAIT);
    cleanup();
  });
});

describe('Auto-reply: subject and message are required', () => {
  it('both fields are marked required', { timeout: 40_000 }, async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=autoreply` });
    // Off with nothing written, the form opens with the switch.
    await userEvent.click(await screen.findByRole('switch', { name: new RegExp(strings['ar.on']) }, WAIT));
    const subject = await screen.findByRole('textbox', { name: new RegExp(strings['compose.subject']) }, WAIT);
    expect(subject).toBeRequired();
    expect(screen.getByRole('textbox', { name: new RegExp(strings['ar.message']) })).toBeRequired();
    cleanup();
  });
});

describe('PGP keys', () => {
  it('a published key says so at rest; Remove asks first and removes only on the confirm', { timeout: 40_000 }, async () => {
    const removed: string[] = [];
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=pgp`,
      rules: [reply(routes.pgpRemove, (r) => { removed.push(r.path); return answers.refused(500, 'SERVER_ERROR'); })],
    });
    const list = await screen.findByRole('list', { name: strings['pgp.listLabel'] }, { timeout: 10000 });
    expect(within(list).getByText(strings['pgp.published'])).toBeInTheDocument();
    await user.click(within(list).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(strings['pgp.remove']) }, WAIT));
    const dialog = await screen.findByRole('alertdialog', undefined, WAIT);
    expect(dialog).toHaveTextContent(strings['pgp.removeTitle']);
    expect(removed).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: strings['pgp.remove'] }));
    await waitFor(() => expect(removed.length).toBe(1), WAIT);
    cleanup();
  });

  it('Add key says why it waits, in words on the drawer', { timeout: 40_000 }, async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=pgp` });
    await screen.findByRole('list', { name: strings['pgp.listLabel'] }, { timeout: 10000 });
    await user.click(await screen.findByRole('button', { name: strings['pgp.add'] }, { timeout: 10000 }));
    const d = await screen.findByRole('dialog', { name: strings['pgp.add'] }, WAIT);
    // The drawer's own reason line (shown at every width), not only the button's description.
    await waitFor(() => expect(document.querySelector('[data-drawer-reason]')?.textContent).toBe(strings['pgp.notKey']), WAIT);
    expect(d).toBeInTheDocument();
    cleanup();
  });
});
