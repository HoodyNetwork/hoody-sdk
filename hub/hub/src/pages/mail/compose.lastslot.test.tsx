// Compose: recipients, the AI filter band, the original email, blocked and paused sends, a changed reply From.
//   - the fields' shared room counts chips only, so a typed address that fills the last slot never
//     flips the room (no render loop) and Enter commits it.
//   - Turn off outgoing filter is off with the reason on a key without mail.manage; a change of
//     From mailbox drops the old send's block band; a refused turn-off names its own error.
//   - a forward's note says the original is attached; Reply and Forward fold the original
//     email under the box (sender, date, files, text); a forward says whether its files go and shows the signature read-only.
//   (The alias pick in the other Compose tests sends and checks the route's mailbox and the alias id.)
//   - a send blocked for another reason says who stopped it in words (never the API's code).
//   - the paused-sending band says what happens next and carries Contact support.
//   - the changed reply From names the old address, and the footer does not say it again.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import type * as Core from '@core';
import { MB_MAIN, usageItems, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ manage: true, errors: [] as unknown[] }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (name: string) => (name === 'mail.manage' && !h.manage ? false : core.useCan(name)) };
});
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showErrorToast: (_title: string, error: unknown) => { h.errors.push(error); return 'toast-e'; } };
});

const WAIT = { timeout: 8000 };
beforeEach(() => { h.manage = true; h.errors.length = 0; });
afterEach(() => cleanup());

const NOW = Math.floor(Date.now() / 1000);
const footReason = (d: HTMLElement): string | null => d.querySelector('[data-drawer-reason]')?.textContent ?? null;
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true' && !b.hasAttribute('disabled');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** compose.fromChanged with any old address. */
const changedFrom = new RegExp(`^${esc(strings['compose.fromChangedFrom']).replace(esc('{{old}}'), '(.+)')}$`);

async function openNew(state?: string, rules?: readonly FixtureRule[]): Promise<HTMLElement> {
  await renderPage(page, { path: '/mail?new=1', ...(state ? { state } : {}), ...(rules ? { rules } : {}) });
  return screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
}
async function pickFrom(user: ReturnType<typeof userEvent.setup>, d: HTMLElement, name: RegExp): Promise<void> {
  await user.click(await within(d).findByRole('button', { name: new RegExp(strings['compose.from']) }, WAIT));
  await user.click(await screen.findByRole('option', { name }, WAIT));
}
async function fillNew(user: ReturnType<typeof userEvent.setup>, d: HTMLElement): Promise<void> {
  await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hello');
}
/** A usage answer whose recipients_per_message is `max`. */
const rcptUsage = (max: number) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600,
  items: usageItems().map((i) => (i.key === 'recipients_per_message' ? { ...i, max } : i)),
  sending: { mode: 'full', state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
/** A new email answered blocked, whose read gives `reason`. */
const blockedRules = (reason: string): FixtureRule[] => {
  const id = '5e00000000000000000000b1';
  return [
    reply(routes.send, () => answers.ok({ send_id: id, state: 'blocked', unconfirmed: false, recipients: [] }, 202)),
    reply(routes.sendOne, () => answers.ok({ id, mailbox_id: MB_MAIN, kind: 'compose', state: 'blocked', block_reason: reason, recipient_count: 1, size_bytes: 100, created_at: NOW, updated_at: NOW, recipients: [] })),
  ];
};

describe('a typed address that fills the last slot', () => {
  it('on a 5-recipient plan, 4 chips and a typed 5th: no render loop, and Enter commits all five', async () => {
    const user = userEvent.setup();
    const loud = vi.spyOn(console, 'error');
    const d = await openNew(undefined, [rcptUsage(5)]);
    const box = within(d).getByRole('textbox', { name: strings['compose.to'] });
    await user.type(box, 'a1@example.test{Enter}a2@example.test{Enter}a3@example.test{Enter}a4@example.test{Enter}');
    await user.type(box, 'a5@example.test');
    // The typed 5th counts at once and stays counted (a flip of the room would drop it again).
    await waitFor(() => expect(within(d).getByText('5 of 5')).toBeInTheDocument(), WAIT);
    await new Promise((r) => setTimeout(r, 300));
    expect(within(d).getByText('5 of 5')).toBeInTheDocument();
    await user.type(box, '{Enter}');
    const chips = within(within(d).getByRole('list', { name: strings['compose.to'] })).getAllByRole('listitem');
    expect(chips.map((c) => c.textContent)).toEqual(['a1@example.test', 'a2@example.test', 'a3@example.test', 'a4@example.test', 'a5@example.test'].map((a) => expect.stringContaining(a)));
    expect(loud.mock.calls.some((c) => String(c[0]).includes('Maximum update depth'))).toBe(false);
    loud.mockRestore();
  });
});

describe('Turn off outgoing filter', () => {
  it('on a key without mail.manage: shown off, with the reason', async () => {
    h.manage = false;
    const user = userEvent.setup();
    const d = await openNew('sendAiQuota');
    await fillNew(user, d);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    const off = await within(d).findByRole('button', { name: strings['compose.filterOff'] }, WAIT);
    expect(isOn(off)).toBe(false);
    expect(off).toHaveAccessibleDescription(strings['tok.manage']);
  });

  it('a change of From mailbox drops the old send\'s block band', async () => {
    const user = userEvent.setup();
    const d = await openNew('sendAiQuota');
    await fillNew(user, d);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await within(d).findByText(strings['send.blocked.ai_filter_quota'], undefined, WAIT);
    await pickFrom(user, d, /^work@/);
    await waitFor(() => expect(within(d).queryByText(strings['send.blocked.ai_filter_quota'])).toBeNull(), WAIT);
    expect(within(d).queryByText(strings['compose.blockedAgain'])).toBeNull();
  });

  it('a refused turn-off: the toast carries that answer\'s own error, and the band stays', async () => {
    const user = userEvent.setup();
    const refused = reply(routes.aiFilterSet, () => answers.refused(400, 'TURN_OFF_REFUSED'));
    const d = await openNew('sendAiQuota', [refused]);
    await fillNew(user, d);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    const off = await within(d).findByRole('button', { name: strings['compose.filterOff'] }, WAIT);
    await waitFor(() => expect(isOn(off)).toBe(true), WAIT);
    await user.click(off);
    await waitFor(() => expect(h.errors.length).toBe(1), WAIT);
    expect(JSON.stringify(h.errors[0])).toContain('TURN_OFF_REFUSED');
    expect(within(d).getByText(strings['send.blocked.ai_filter_quota'])).toBeInTheDocument();
  });
});

describe('the original email', () => {
  it('a forward: the note says the original is attached, the original is folded below, its files are said, the signature is read-only', async () => {
    const user = userEvent.setup();
    expect(strings['compose.note']).toBe('Add a note (optional)');
    expect(strings['compose.noteHelp']).toBe('The original email is attached.');
    await renderPage(page, { path: `/mail?fwd=${MB_MAIN}/m0002` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    const note = await within(d).findByRole('textbox', { name: strings['compose.note'] }, WAIT);
    expect(note).toHaveAccessibleDescription(strings['compose.noteHelp']);
    // m0002 has one file: the fold says it goes with it.
    const fold = await within(d).findByRole('button', { name: new RegExp(strings['compose.original']) }, WAIT);
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    expect(within(d).getByText(strings['compose.originalFiles_one'])).toBeInTheDocument();
    await user.click(fold);
    expect(await within(d).findByText('invoice-october.pdf', undefined, WAIT)).toBeInTheDocument();
    expect((within(d).getByRole('textbox', { name: strings['compose.originalText'] }) as HTMLTextAreaElement).value).toMatch(/Here is the update you asked for/);
    // The signature is shown as it goes, read-only: no switch that looks broken.
    expect(within(d).queryByRole('switch', { name: strings['compose.signatureForward'] })).toBeNull();
    expect(within(d).getByRole('textbox', { name: strings['compose.signatureForward'] })).toHaveAttribute('readonly');
  });

  it('a forward of an email without files says so', async () => {
    await renderPage(page, { path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    expect(await within(d).findByText(strings['compose.originalNoFiles'], undefined, WAIT)).toBeInTheDocument();
  });

  it.each([
    ['a PDF marked inline is a file that goes along', 'plan.pdf', 'application/pdf', 'compose.originalFiles_one'],
    ['a picture of the text is not', 'logo.png', 'image/png', 'compose.originalNoFiles'],
  ] as const)('%s', async (_what, filename, type, line) => {
    const attachments = [{ attachment_id: 'a1', filename, content_type: type, size: 84_211, risk: 'none', inline: true }];
    await renderPage(page, { path: `/mail?fwd=${MB_MAIN}/m0001`, rules: world({ firstDetail: { attachments } }) });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    expect(await within(d).findByText(strings[line], undefined, WAIT)).toBeInTheDocument();
  });

  it('a reply folds the original under its box too (no files line: a reply never carries them)', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.replyTitle'] }, WAIT);
    const fold = await within(d).findByRole('button', { name: new RegExp(strings['compose.original']) }, WAIT);
    expect(within(d).queryByText(strings['compose.originalNoFiles'])).toBeNull();
    await user.click(fold);
    expect((await within(d).findByRole('textbox', { name: strings['compose.originalText'] }, WAIT) as HTMLTextAreaElement).value).toMatch(/Your code is 482913/);
  });
});

describe('a send blocked for another reason', () => {
  it.each([
    ['presend_hook:refused_by_rule', 'compose.blocked.presend_hook', false],
    ['ai_filter:looks_like_spam', 'compose.blocked.ai_filter', false],
    ['policy:', 'compose.blocked.policy', true],
    ['mystery', 'compose.blocked.other', true],
  ] as const)('%s: a band says who stopped it in words; the footer points to it', async (reason, key, support) => {
    const user = userEvent.setup();
    const d = await openNew(undefined, blockedRules(reason));
    await fillNew(user, d);
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    expect(await within(d).findByText(strings[key], undefined, WAIT)).toBeInTheDocument();
    expect(within(d).getByText(strings['compose.blockedAgain'])).toBeInTheDocument();
    expect(d.textContent ?? '').not.toContain(reason.split(':')[1] || reason);
    expect(within(d).queryAllByRole('link', { name: strings['sus.ask'] }).length > 0).toBe(support);
  });

  it('the footer no longer invites Send again before the cause is fixed', () => {
    expect(strings['compose.blockedAgain']).toBe("This email was blocked and didn't go out. Your draft is still here: fix what is said above, then send.");
  });
});

describe('paused sending in Compose', () => {
  it('the band says what happens next and carries Contact support', async () => {
    const d = await openNew('suspended');
    const band = await within(d).findByText(`${strings['sus.auto_bounce']} ${strings['sus.next']}`, undefined, WAIT);
    expect(band).toBeInTheDocument();
    expect(within(d).getByRole('link', { name: strings['sus.ask'] })).toBeInTheDocument();
  });
});

describe('a reply From that changed', () => {
  it('the band names the old address, and the footer keeps to one line', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'replyFromChanged', path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.replyTitle'] }, WAIT);
    await user.type(await within(d).findByRole('textbox', { name: strings['compose.body'] }, WAIT), 'Thanks');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    const band = await within(d).findByText(changedFrom, undefined, WAIT);
    expect(band.textContent).toMatch(/^The reply address changed from signups-x@/);
    // Said once: the footer's outcome has no sentence of its own beside it.
    expect(within(d).queryByText(strings['refusal.MAIL_REPLY_FROM_CHANGED'])).toBeNull();
    expect(footReason(d)).toBeNull();
  });
});
