// Two things in the mailbox settings that must not outlive the person's intent: (1) a pasted PGP draft (never kept after the drawer closes), (2) a shorter Trash window.
// Lowering how long Trash is kept cannot be undone: mail in Trash older than the new window is refused a restore at once and
// deleted at the next cleanup (store sweep). So a LOWER value asks first (ConfirmDialog naming the window) and saves only on
// the confirm; a longer value saves at once, with no dialog.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { TRASH_DAYS_DEFAULT, trashShortens } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const days = (n: number): string => strings[n === 1 ? 'addr.days_one' : 'addr.days_other'].replace('{{count}}', String(n));

async function open() {
  const bodies: Record<string, unknown>[] = [];
  const user = userEvent.setup();
  await renderPage(page, {
    path: `/mail/addresses/${MB_MAIN}?section=data`,
    rules: [reply(routes.mailboxSet, (r) => { bodies.push((r.body ?? {}) as Record<string, unknown>); return answers.refused(500, 'SERVER_ERROR'); })],
  });
  const select = await screen.findByRole('button', { name: new RegExp(strings['box.trashDays']) }, { timeout: 10000 });
  return { bodies, user, select };
}

describe('Trash days: a shorter window asks first', () => {
  it('a shorter value opens the confirm and saves nothing until it is confirmed', { timeout: 40_000 }, async () => {
    const { bodies, user, select } = await open();
    await user.click(select);
    await user.click(await screen.findByRole('option', { name: days(7) }));
    const dialog = await screen.findByRole('alertdialog', undefined, { timeout: 8000 });
    expect(dialog).toHaveTextContent(strings['box.trashLowerBody'].replace('{{days}}', days(7)));
    expect(bodies).toEqual([]);
    await user.click(screen.getByRole('button', { name: strings['box.trashLowerConfirm'] }));
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0), { timeout: 8000 });
    expect(bodies[0]).toMatchObject({ trash_days: 7 });
    cleanup();
  });

  it('cancelling saves nothing', { timeout: 40_000 }, async () => {
    const { bodies, user, select } = await open();
    await user.click(select);
    await user.click(await screen.findByRole('option', { name: days(14) }));
    await screen.findByRole('alertdialog', undefined, { timeout: 8000 });
    await user.click(screen.getByRole('button', { name: /^Cancel$/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(bodies).toEqual([]);
    cleanup();
  });

  it('a value that is not shorter saves at once: nothing in the fixture is longer than its cap, so the rule is checked directly', () => {
    expect(trashShortens(30, 14)).toBe(true);
    expect(trashShortens(30, 30)).toBe(false);
    expect(trashShortens(30, 60)).toBe(false);
    expect(trashShortens(7, 14)).toBe(false);
    expect(trashShortens(null, 14)).toBe(true);
    expect(trashShortens(null, TRASH_DAYS_DEFAULT)).toBe(false);
    expect(trashShortens(null, 90)).toBe(false);
  });

  it('the window in force is the mailbox\'s value, else the plan\'s, never above the plan\'s cap (the API pushes min(own ?? plan, plan))', () => {
    // On the plan's default (no value of its own) a choice below the plan's days is shorter: 90 in force, 60 asks, 90 does not.
    expect(trashShortens(null, 60, 90)).toBe(true);
    expect(trashShortens(null, 90, 90)).toBe(false);
    // A stored 90 under a plan lowered to 30 is 30 in force: 60 is not shorter, 14 is.
    expect(trashShortens(90, 60, 30)).toBe(false);
    expect(trashShortens(90, 14, 30)).toBe(true);
    // Under the cap the mailbox's own value rules.
    expect(trashShortens(14, 30, 90)).toBe(false);
    expect(trashShortens(30, 14, 90)).toBe(true);
  });
});

describe('PGP paste: the draft goes with the drawer', () => {
  it('closing the drawer clears what was pasted: reopening shows an empty field', { timeout: 60_000 }, async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=pgp` });
    await screen.findByRole('list', { name: strings['pgp.listLabel'] }, { timeout: 10000 });
    const openIt = async () => {
      await user.click(await screen.findByRole('button', { name: strings['pgp.add'] }, { timeout: 10000 }));
      const d = await screen.findByRole('dialog', { name: strings['pgp.add'] }, { timeout: 10000 });
      return { d, field: within(d).getByRole('textbox', { name: strings['pgp.paste'] }) as HTMLTextAreaElement };
    };
    const first = await openIt();
    await user.click(first.field);
    await user.paste('not a key, only a draft');
    await waitFor(() => expect(first.field).toHaveValue('not a key, only a draft'));
    await user.click(within(first.d).getAllByRole('button', { name: /^Cancel$/ })[0]!);
    const discard = await screen.findByRole('button', { name: /discard/i }, { timeout: 8000 });
    await user.click(discard);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['pgp.add'] })).toBeNull(), { timeout: 8000 });
    const second = await openIt();
    expect(second.field).toHaveValue('');
    cleanup();
  });
});
