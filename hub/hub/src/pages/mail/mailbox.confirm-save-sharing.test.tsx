// Mailbox settings. Empty trash and Delete mailbox are plain danger confirms (no
// typing; typing is kept for a Bot, a computer or the account) and an emptied trash says so. Auto-reply off the plan
// has no Save waiting on words never asked for, and an undone edit is no edit. Sharing: Manage people and Stop
// sharing sit on the Project part, a project not read yet never makes "Stop sharing with ?", and "open it from All
// realms" comes with Show all realms. The AI filter's Test says why there is no email to test on (still reading,
// or the read failed) and names the email it tested. A member's Export says whose it is to export, and the realm
// boxes and the keep/Trash choices wait while a save runs.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_MAIN, MB_SHARED, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; tone?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; tone?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };
const NOW = Math.floor(Date.now() / 1000);
const never = () => new Promise<never>(() => undefined);
const section = async (title: string): Promise<HTMLElement> => (await screen.findByRole('heading', { name: title }, WAIT)).closest('section') as HTMLElement;
const usageOff = (...off: string[]) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600,
  items: usageItems().map((i) => (off.includes(String(i.key)) ? { ...i, allowed: false } : i)),
  sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
const filterWithModel = reply(routes.aiFilter, () => answers.ok({ mailbox_id: MB_MAIN, enabled_in: false, enabled_out: false, model: 'm-1', rules_in: '', rules_out: '', strict_mode: false, updated_at: null }));

async function menuItem(name: string): Promise<void> {
  for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
    await userEvent.click(m);
    const item = screen.queryByRole('menuitem', { name: new RegExp(name) });
    if (item) { item.focus(); await userEvent.keyboard('{Enter}'); return; }
    await userEvent.keyboard('{Escape}');
  }
  throw new Error(`no menu item ${name}`);
}
const dialog = () => screen.findByRole('alertdialog', undefined, WAIT);

beforeEach(() => { log.toasts.length = 0; });

describe('Empty trash and Delete mailbox', () => {
  it('Empty trash asks plainly (nothing to type) and says the trash was emptied', T, async () => {
    const emptied: string[] = [];
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=data`, rules: [reply(routes.trashEmpty, () => { emptied.push('x'); return answers.ok({ mailbox_id: MB_MAIN, emptied: true }); })] });
    await section(strings['box.data']);
    await menuItem(strings['trash.empty']);
    const d = await dialog();
    expect(within(d).queryByRole('textbox')).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: strings['trash.empty'] }));
    await waitFor(() => expect(emptied).toHaveLength(1), WAIT);
    await waitFor(() => expect(log.toasts.map((x) => x.title)).toContain(strings['trash.emptied']), WAIT);
    cleanup();
  });

  it('Delete mailbox asks plainly too', T, async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=data` });
    await section(strings['box.data']);
    await menuItem(strings['addr.delete']);
    const d = await dialog();
    expect(within(d).getByRole('button', { name: strings['addr.delete'] })).toBeInTheDocument();
    expect(within(d).queryByRole('textbox')).toBeNull();
    cleanup();
  });
});

describe('Auto-reply Save', () => {
  it('off and not on the plan: no Save at all', T, async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=autoreply`, rules: [usageOff('auto_reply_allowed')] });
    const s = await section(strings['ar.title']);
    await within(s).findByText(strings['ent.auto_reply_allowed.off'], undefined, WAIT);
    expect(within(s).queryByRole('button', { name: strings['box.save'] })).toBeNull();
    cleanup();
  });

  it('an edit taken back is no edit: Save says nothing changed', T, async () => {
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=autoreply`,
      rules: [reply(routes.autoReply, () => answers.ok({ mailbox_id: MB_MAIN, enabled: true, subject: 'Away', body_text: 'Back soon', starts_at: null, ends_at: null, once_per_sender_days: 7, updated_at: null }))],
    });
    const subject = await screen.findByRole('textbox', { name: new RegExp(strings['compose.subject']) }, WAIT);
    await waitFor(() => expect((subject as HTMLInputElement).value).toBe('Away'), WAIT);
    await user.type(subject, 'x');
    const s = await section(strings['ar.title']);
    const save = () => within(s).getByRole('button', { name: strings['box.save'] });
    await waitFor(() => expect(save().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.type(subject, '{Backspace}');
    await waitFor(() => expect(within(s).queryByRole('button', { name: strings['box.save'] })).toBeNull(), WAIT);
    cleanup();
  });
});

describe('Sharing', () => {
  const PATH = `/mail/addresses/${MB_SHARED}?section=sharing`;

  it('Manage people sits on the Project part, after the realm boxes', T, async () => {
    await renderPage(page, { state: 'shared', path: PATH });
    const people = await screen.findByRole('button', { name: strings['share.people'] }, WAIT);
    const realms = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
    expect(realms.compareDocumentPosition(people) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
  });

  it('a project not read yet: Stop sharing asks "Stop sharing this mailbox?", never "with ?"', T, async () => {
    await renderPage(page, { state: 'shared', path: PATH, rules: [reply(routes.projects, () => answers.refused(500, 'SERVER_ERROR'))] });
    await screen.findByRole('button', { name: strings['share.people'] }, WAIT);
    await menuItem(strings['share.stop']);
    const d = await dialog();
    expect(within(d).getByText(strings['share.stopTitleUnnamed'])).toBeInTheDocument();
    expect(d.textContent ?? '').not.toContain('with ?');
    cleanup();
  });

  it('a read without the project in a realm view: "open it from All realms" comes with Show all realms', T, async () => {
    const box = {
      id: MB_MAIN, address: 'ada@hoody.email', display_name: 'Ada', signature_text: null, state: 'active', role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
      storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, retention_days: 'none', trash_days: 30, realm_ids: [fixtureWorld.realms[0]!.id], pgp_encrypt_fingerprint: null, revision: 1,
    };
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=sharing`,
      shell: { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [], setRealm: () => undefined },
      rules: [reply(routes.mailbox, () => answers.ok(box))],
    });
    const s = await section(strings['share.title']);
    await within(s).findByText(strings['share.unknown'], undefined, WAIT);
    expect(within(s).getByRole('button', { name: strings['realm.showAll'] })).toBeInTheDocument();
    cleanup();
  });
});

describe('AI filter Test', () => {
  const PATH = `/mail/addresses/${MB_MAIN}?section=filter`;
  const test = () => screen.getByRole('button', { name: strings['aifilter.test'] });

  it('while the newest email is still being read, Test says so (never "no email yet")', T, async () => {
    await renderPage(page, { path: PATH, rules: [filterWithModel, reply(routes.messages, never)] });
    await screen.findByRole('button', { name: strings['aifilter.test'] }, WAIT);
    await waitFor(() => expect(test()).toHaveAccessibleDescription(strings['aifilter.testLoading']), WAIT);
    cleanup();
  });

  it('when the inbox could not be read, Test says so (never "no email yet")', T, async () => {
    await renderPage(page, { path: PATH, rules: [filterWithModel, reply(routes.messages, () => answers.refused(500, 'SERVER_ERROR'))] });
    await screen.findByRole('button', { name: strings['aifilter.test'] }, WAIT);
    await waitFor(() => expect(test()).toHaveAccessibleDescription(strings['aifilter.testReadFailed']), WAIT);
    cleanup();
  });

  it('the result names the email it was tested on', T, async () => {
    await renderPage(page, { path: PATH, rules: [filterWithModel] });
    await screen.findByRole('button', { name: strings['aifilter.test'] }, WAIT);
    await waitFor(() => expect(test().getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(test());
    const label = await screen.findByText(strings['aifilter.testedOn'], undefined, WAIT);
    const value = label.closest('dt')?.nextElementSibling ?? label.parentElement?.nextElementSibling;
    expect((value?.textContent ?? '').trim().length).toBeGreaterThan(0);
    // It comes before the verdict.
    const verdict = screen.getByText(strings['aifilter.testVerdict']);
    expect(label.compareDocumentPosition(verdict) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
  });
});

describe('Storage and data, realms', () => {
  it('a member\'s Export says whose it is to export, not "change"', T, async () => {
    await renderPage(page, { state: 'memberRead', path: `/mail/addresses/${MB_SHARED}?section=data` });
    const s = await section(strings['box.data']);
    const exp = await within(s).findByRole('button', { name: strings['export.start'] }, WAIT);
    await waitFor(() => expect(exp).toHaveAccessibleDescription(strings['export.ownerOnly']), WAIT);
    cleanup();
  });

  it('the Trash choice waits while its save runs', T, async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=data`, rules: [reply(routes.mailboxSet, never)] });
    const select = await screen.findByRole('button', { name: new RegExp(strings['box.trashDays']) }, WAIT);
    await user.click(select);
    // A shorter window asks first; its confirm saves.
    await user.click(await screen.findByRole('option', { name: strings['addr.days_other'].replace('{{count}}', '7') }, WAIT));
    await user.click(within(await dialog()).getByRole('button', { name: strings['box.trashLowerConfirm'] }));
    await waitFor(() => expect(screen.getByRole('button', { name: new RegExp(strings['box.retention']) })).toBeDisabled(), WAIT);
    expect(screen.getByRole('button', { name: new RegExp(strings['box.trashDays']) })).toBeDisabled();
    cleanup();
  });

  it('the realm boxes wait while a realm save runs', T, async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=sharing`, rules: [reply(routes.mailboxSet, never)] });
    const group = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
    const boxes = await within(group).findAllByRole('switch', undefined, WAIT);
    expect(boxes.length).toBeGreaterThan(1);
    const off = boxes.find((b) => !(b as HTMLInputElement).checked)!;
    await user.click(off);
    await waitFor(() => expect(within(group).getAllByRole('switch').every((b) => (b as HTMLInputElement).disabled)).toBe(true), WAIT);
    cleanup();
  });
});
