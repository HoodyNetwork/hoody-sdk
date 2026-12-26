// A mailbox being deleted is no inbox any more: the rail leaves it out, nothing new can be pointed at it, its own page
// says so with the last moment to restore it (and Restore beside the words), and its settings are off with that reason.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, WORLD_NOW } from '@core';
import pickers from '@kit/pickers/AccountModelSelect.strings.en.json';
import { MB_MAIN, MB_WORK, world } from './fixtures';
import page from './page';
import { when } from './parts/common';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const T = { timeout: 40_000 };
const DELETING = strings['box.deleting'];
/** The band of the mailbox's own page (each control that is off says the same words as its reason). */
const band = () => waitFor(() => {
  const b = screen.getAllByRole('alert').find((x) => (x.textContent ?? '').startsWith(DELETING));
  expect(b).toBeDefined();
  return b!;
}, WAIT);
/** Until when the fixture's work mailbox can be restored (six days), as the page writes it. */
const UNTIL = strings['box.restoreUntil'].replace('{{when}}', when((Math.floor(WORLD_NOW / 1000) + 6 * 86_400) * 1000));

afterEach(cleanup);

describe('a mailbox being deleted', () => {
  it('the rail leaves it out, and keeps it while its mail is open', T, async () => {
    await renderPage(page, { state: 'workDeleting', path: '/mail' });
    const rail = await screen.findByRole('group', { name: strings['rail.inboxes'] }, WAIT);
    expect(within(rail).getByRole('link', { name: /^ada@/ })).toBeInTheDocument();
    expect(within(rail).queryByRole('link', { name: /^work@/ })).toBeNull();
    cleanup();
    await renderPage(page, { state: 'workDeleting', path: `/mail?mb=${MB_WORK}` });
    expect(within(await screen.findByRole('group', { name: strings['rail.inboxes'] }, WAIT)).getByRole('link', { name: /^work@/ })).toHaveAttribute('aria-current', 'page');
  });

  it('its page says so and until when; the settings are off with that reason', T, async () => {
    await renderPage(page, { state: 'workDeleting', path: `/mail/addresses/${MB_WORK}` });
    const b = await band();
    expect(b).toHaveTextContent(`${DELETING} ${UNTIL}`.replace(/[\u00a0\u202f]/g, ' '));
    expect(await screen.findByRole('textbox', { name: strings['box.displayName'] }, WAIT)).toBeDisabled();
    const other = screen.getAllByRole('button').filter((x) => x.textContent === strings['pgp.add']);
    for (const x of other) expect(x).toHaveAccessibleDescription(DELETING);
    expect(other.length).toBeGreaterThan(0);
  });

  it('the AI filter and the auto-reply take no input either, once their settings and the models are read', T, async () => {
    await renderPage(page, { state: 'workDeleting', path: `/mail/addresses/${MB_WORK}` });
    await band();
    const model = await waitFor(() => {
      const found = screen.getAllByRole('button').find((x) => (x.textContent ?? '').includes(pickers['placeholder']));
      expect(found).toBeDefined();
      return found!;
    }, WAIT);
    expect(model).toBeDisabled();
    // An auto-reply that is off with nothing written is its switch alone.
    expect(await screen.findByRole('switch', { name: new RegExp(strings['ar.on']) }, WAIT)).toBeDisabled();
    expect(screen.queryByRole('textbox', { name: new RegExp(strings['ar.message']) })).toBeNull();
  });

  it('Restore on its page brings it back, and the settings with it', T, async () => {
    await renderPage(page, { state: 'workDeleting', path: `/mail/addresses/${MB_WORK}` });
    await userEvent.click(within(await band()).getByRole('button', { name: strings['addr.restore'] }));
    await waitFor(() => expect(document.body.textContent).not.toContain(DELETING), WAIT);
    await waitFor(() => expect(screen.getByRole('textbox', { name: strings['box.displayName'] })).toBeEnabled(), WAIT);
  });

  it('past its last moment: said so, and no Restore', T, async () => {
    const box = {
      id: MB_WORK, address: 'work@hoodymail.test', display_name: 'Ada at work', signature_text: null, state: 'deleting', restore_until: null, restorable: false, role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
      storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, retention_days: 'none', trash_days: 30, realm_ids: [], project_id: null, pgp_encrypt_fingerprint: null, revision: 1,
    };
    await renderPage(page, { rules: [reply(routes.mailbox, () => answers.ok(box)), ...world({ workDeleting: true })], path: `/mail/addresses/${MB_WORK}` });
    const b = await band();
    expect(b).toHaveTextContent(`${DELETING} ${strings['addr.restoreGone']}`);
    expect(within(b).queryByRole('button', { name: strings['addr.restore'] })).toBeNull();
  });

  it('a person it is only shared with: said so, with no Restore and no last moment (only the owner may restore)', T, async () => {
    const until = Math.floor(WORLD_NOW / 1000) + 6 * 86_400;
    const box = {
      id: MB_WORK, address: 'work@hoodymail.test', display_name: 'Ada at work', signature_text: null, state: 'deleting', restore_until: until, restorable: true, role: 'delete', unread: { inbox: 0, held: 0, spam: 0 },
      storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, retention_days: 'none', trash_days: 30, realm_ids: [], project_id: null, pgp_encrypt_fingerprint: null, revision: 1,
    };
    await renderPage(page, { rules: [reply(routes.mailbox, () => answers.ok(box)), ...world({ workDeleting: true })], path: `/mail/addresses/${MB_WORK}` });
    const b = await band();
    expect(b.textContent).toBe(DELETING);
    expect(within(b).queryByRole('button', { name: strings['addr.restore'] })).toBeNull();
  });

  it('a mailbox that is not being deleted says nothing of it', T, async () => {
    await renderPage(page, { state: 'workDeleting', path: `/mail/addresses/${MB_MAIN}` });
    expect(await screen.findByRole('textbox', { name: strings['box.displayName'] }, WAIT)).toBeEnabled();
    expect(document.body.textContent).not.toContain(DELETING);
  });

  it('is not offered to a new webhook, a new forwarding rule or a new sender rule', T, async () => {
    await renderPage(page, { state: 'workDeleting', path: '/mail/hooks?new=1' });
    expect(await screen.findByRole('checkbox', { name: /^ada@/ }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /^work@/ })).toBeNull();
    cleanup();
    await renderPage(page, { state: 'workDeleting', path: '/mail/forwarding?new=rule' });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    const pick = await waitFor(() => {
      const found = within(d).getAllByRole('button').find((x) => /^ada@|ada@/.test(x.textContent ?? ''));
      expect(found).toBeDefined();
      return found!;
    }, WAIT);
    await userEvent.click(pick);
    const names = (await screen.findAllByRole('option', undefined, WAIT)).map((o) => o.textContent ?? '');
    expect(names.some((n) => n.startsWith('ada@'))).toBe(true);
    expect(names.some((n) => n.startsWith('work@'))).toBe(false);
  });

  it('Senders does not open on it: an old link shows the rules of the whole account', T, async () => {
    const asked: string[] = [];
    const rules = reply(routes.senderRules, (r) => {
      asked.push(String(r.query.mailbox_id ?? ''));
      return answers.ok({ items: [], next_cursor: null });
    });
    await renderPage(page, { rules: [rules, ...world({ workDeleting: true })], path: `/mail/senders?mb=${MB_WORK}` });
    await screen.findByRole('heading', { name: strings['tab.senders'], level: 1 }, WAIT);
    await waitFor(() => expect(screen.getByRole('button', { name: strings['senders.addBlock'] })).toBeEnabled(), WAIT);
    expect(asked).not.toContain(MB_WORK);
  });
});
