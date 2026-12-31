// Compose: files dropped by a change of mailbox are named; the AI filter allowance is fixed in the
// drawer, never by leaving it; a typed address counts and goes; a forward's box says the original
// is attached and shows the signature; an empty reply never goes and its fixed audience is read-only, with
// no remove marks; From lists every mailbox's aliases; a paused account says so; and the small cues
//: a changed reply From is a notice, a file problem sits beside Attach files, the outside-Hoody mark says
// why, and the unsubscribe switch says what it is for.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import formsStrings from '@kit/forms/forms.strings.en.json';
import { MB_MAIN, usageItems } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; body?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; body?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };
beforeEach(() => { log.toasts.length = 0; });
afterEach(() => cleanup());

const footReason = (d: HTMLElement): string | null => d.querySelector('[data-drawer-reason]')?.textContent ?? null;
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true' && !b.hasAttribute('disabled');
const NOW = Math.floor(Date.now() / 1000);
/** The usage answer with one sending mode (the fixture's own items). */
const usageRule = (mode: string) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({ mode }), sending: { mode, state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
async function openNew(state?: string, rules?: readonly FixtureRule[]): Promise<HTMLElement> {
  await renderPage(page, { path: '/mail?new=1', ...(state ? { state } : {}), ...(rules ? { rules } : {}) });
  return screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
}
async function fileInput(d: HTMLElement): Promise<HTMLInputElement> {
  return waitFor(() => {
    const el = d.querySelector<HTMLInputElement>('input[type="file"]');
    expect(el).not.toBeNull();
    expect(el!.disabled).toBe(false);
    return el!;
  }, WAIT);
}
async function pickFrom(user: ReturnType<typeof userEvent.setup>, d: HTMLElement, name: RegExp): Promise<void> {
  await user.click(await within(d).findByRole('button', { name: new RegExp(strings['compose.from']) }, WAIT));
  await user.click(await screen.findByRole('option', { name }, WAIT));
}

describe('files and another sending mailbox', () => {
  it('names the files a change of mailbox removed and asks to attach them again', async () => {
    const user = userEvent.setup();
    const d = await openNew();
    await user.upload(await fileInput(d), new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    await within(d).findByText('notes.txt', undefined, WAIT);
    await pickFrom(user, d, /^work@/);
    const said = strings['compose.uploadsMoved_one'].replace('{{names}}', 'notes.txt');
    expect(await within(d).findByText(said, undefined, WAIT)).toBeInTheDocument();
    expect(said).toMatch(/Attach it again\.$/);
  });
});

describe('the AI filter allowance', () => {
  it('the owner turns the outgoing filter off in the drawer; nothing leaves the page', async () => {
    const user = userEvent.setup();
    const d = await openNew('sendAiQuota');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    expect(await within(d).findByText(strings['send.blocked.ai_filter_quota'], undefined, WAIT)).toBeInTheDocument();
    expect(strings['send.blocked.ai_filter_quota']).not.toMatch(/raise/);
    expect(within(d).queryByRole('link', { name: strings['compose.filterSettings'] })).toBeNull();
    await user.click(within(d).getByRole('button', { name: strings['compose.filterOff'] }));
    await waitFor(() => expect(log.toasts.map((x) => x.title)).toContain(strings['compose.filterOffDone']), WAIT);
    await waitFor(() => expect(within(d).queryByText(strings['send.blocked.ai_filter_quota'])).toBeNull(), WAIT);
  });
});

describe('a typed address counts', () => {
  it('an address typed without Enter is a recipient: the footer never asks for one, and the first press sends to it', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const send = reply(routes.send, (r) => { sent.push(r.body); return answers.ok({ send_id: '5e00000000000000000000ff', state: 'queued', unconfirmed: false, recipients: [] }); });
    const d = await openNew(undefined, [send]);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    expect(footReason(d)).not.toBe(strings['compose.noRecipients']);
    await user.click(sendBtn(d));
    await waitFor(() => expect(sent.length).toBe(1), WAIT);
    expect((sent[0] as { to?: unknown }).to).toEqual(['bob@example.test']);
  });
});

describe('forward', () => {
  it("the box is a note that says the original is attached, and the signature is shown as always added", async () => {
    await renderPage(page, { path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    // The relay attaches the original (forwarded.eml) under the note: the box never says it sits below.
    const note = await within(d).findByRole('textbox', { name: strings['compose.note'] }, WAIT);
    expect(strings['compose.note']).toBe('Add a note (optional)');
    expect(note).toHaveAccessibleDescription('The original email is attached.');
    // A read-only preview of the signature as it goes, never a disabled switch.
    const sig = await within(d).findByRole('textbox', { name: strings['compose.signatureForward'] }, WAIT);
    expect(sig).toHaveAttribute('readonly');
  });
});

describe('reply', () => {
  it('an empty reply does not go; the audience is read-only, with no remove marks', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.replyTitle'] }, WAIT);
    // Read-only: the To list has no box to type into and no remove marks.
    expect(await within(d).findByRole('group', { name: strings['compose.to'] }, WAIT)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: /^Remove / })).toBeNull();
    await waitFor(() => expect(footReason(d)).toBe(strings['compose.writeFirst']), WAIT);
    expect(isOn(sendBtn(d))).toBe(false);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('From lists every mailbox\'s aliases', () => {
  it("another mailbox's alias is offered; picking it moves the draft there, and it goes from there by its id", async () => {
    const user = userEvent.setup();
    const sent: { path: string; body: unknown }[] = [];
    const send = reply(routes.send, (r) => { sent.push({ path: r.path, body: r.body }); return answers.ok({ send_id: '5e00000000000000000000fe', state: 'queued', unconfirmed: false, recipients: [] }, 202); });
    const d = await openNew(undefined, [send]);
    // Away from the main mailbox first: its alias signups@ must still be offered.
    await pickFrom(user, d, /^work@/);
    await pickFrom(user, d, /^signups@/);
    await waitFor(() => expect(within(d).getByRole('button', { name: new RegExp(strings['compose.from']) }).textContent ?? '').toMatch(/signups@/), WAIT);
    // The label alone could show while the draft stays on work@: the send says where it really goes from.
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(sent.length).toBe(1), WAIT);
    expect(sent[0]!.path).toContain(`/mailboxes/${MB_MAIN}/`);
    expect((sent[0]!.body as { from_address_id?: string }).from_address_id).toBe('ad0000000000000000000002');
  });
});

describe('a paused account', () => {
  it('Send says the account is paused, not that the key cannot send', async () => {
    const d = await openNew('accountFrozen');
    // The paused band at the top says it with the way to support, so the footer does not repeat it; Send
    // is off, and nothing says the key cannot send.
    expect(await within(d).findByText(strings['account.stopped.frozen'], undefined, WAIT)).toBeInTheDocument();
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(false), WAIT);
    expect(footReason(d)).not.toBe(strings['tok.send']);
  });
});

describe('the small cues', () => {
  it('a reply From that changed is a notice, not an error on the good address', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'replyFromChanged', path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.replyTitle'] }, WAIT);
    await user.type(await within(d).findByRole('textbox', { name: strings['compose.body'] }, WAIT), 'Thanks');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    await within(d).findByText(/^The reply address changed from signups-x@/, undefined, WAIT);
    expect(d.querySelector('[data-invalid]')).toBeNull();
  });

  it('a file that cannot be attached is said beside Attach files, never as the send failing', async () => {
    const user = userEvent.setup();
    const d = await openNew();
    await user.upload(await fileInput(d), new File([], 'empty.txt', { type: 'text/plain' }));
    expect(await within(d).findByText(strings['compose.emptyFile'].replace('{{name}}', 'empty.txt'), undefined, WAIT)).toBeInTheDocument();
    expect(within(d).queryByText(formsStrings['outcome.failedShort'])).toBeNull();
  });

  it('under Hoody-only sending, an outside address says why it is marked', async () => {
    const user = userEvent.setup();
    const d = await openNew(undefined, [usageRule('internal_only')]);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
    expect(await within(d).findByText(strings['compose.outsideMark'], undefined, WAIT)).toBeInTheDocument();
  });

  it('the unsubscribe switch says what it is for', async () => {
    const d = await openNew();
    expect(await within(d).findByRole('switch', { name: strings['compose.unsub'] }, WAIT)).toHaveAccessibleDescription(strings['compose.unsubHelp']);
  });
});
