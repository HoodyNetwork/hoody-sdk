// Compose: the mailbox a new email starts on, the draft while a send runs, refusals that leave the draft editable,
// shared mailboxes under their owner's plan and the forward's file names.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import { MB_MAIN, MB_SHARED, tierItems, world } from './fixtures';
import { actorLimitsApply, capAfterRead, capStillHit, heldEverywhere, heldFor, parseUsage, shownFileName, type DailyCapHit } from './logic';
import { noPane, phone, replyButton } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => { cleanup(); noPane(); });
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true';
const refused = (status: number, code: string, delayMs?: number, headers?: Record<string, string>) => ({ status, body: { statusCode: status, error: code, message: 'refused' }, ...(delayMs ? { delayMs } : {}), ...(headers ? { headers } : {}) });
const account = (dflt: string) => ({ status: 200, body: { statusCode: 200, message: 'OK', data: { state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: dflt, sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: 1_700_000_000 } } });

async function newEmail(rules: ReturnType<typeof world>): Promise<HTMLElement> {
  await renderPage(page, { rules, path: '/mail?new=1' });
  return screen.findByRole('region', { name: strings['compose.title'] }, WAIT);
}
async function fillNew(d: HTMLElement): Promise<void> {
  const user = userEvent.setup();
  await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi Pat');
  await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
}

describe('the mailbox a new email starts on', () => {
  it('with no account read and several mailboxes, From is left for the person to pick', async () => {
    const d = await newEmail([reply(routes.account, refused(404, 'NOT_FOUND')), ...world()]);
    // Everything else is filled in: Send stays off until a mailbox is picked.
    const user = userEvent.setup();
    await waitFor(() => expect(within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) }).length).toBeGreaterThan(0), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hello');
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hi Pat');
    await new Promise((r) => setTimeout(r, 500));
    expect(isOn(sendBtn(d))).toBe(false);
  });
  it('an account default that arrives late is the one used', async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    const d = await newEmail([reply(routes.account, async () => { await gate; return account(MB_SHARED); }), ...world()]);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!.textContent;
    // Before the account names it, another mailbox stands there.
    await waitFor(() => expect(from()).toContain('@'), WAIT);
    expect(from()).not.toContain('alerts@');
    await act(async () => { open(); await gate; });
    await waitFor(() => expect(from()).toContain('alerts@'), WAIT);
  });
});

describe('a send under way', () => {
  it('keeps the draft as pressed: the fields are off until the answer', async () => {
    const d = await newEmail([reply(routes.send, refused(422, 'MAIL_INTERNAL_ONLY', 2500)), ...world()]);
    await fillNew(d);
    await userEvent.setup().click(sendBtn(d));
    await waitFor(() => expect(within(d).getByRole('textbox', { name: strings['compose.body'] })).toHaveAttribute('readonly'), WAIT);
    await waitFor(() => expect(within(d).getByRole('textbox', { name: strings['compose.body'] })).not.toHaveAttribute('readonly'), WAIT);
  });
});

describe('refusals that leave the draft editable', () => {
  it('settings still syncing: said kindly, the draft stays, Send comes back after the wait', async () => {
    const d = await newEmail([reply(routes.send, refused(503, 'MAIL_SETTINGS_SYNCING', undefined, { 'retry-after': '1' })), ...world()]);
    await fillNew(d);
    await userEvent.setup().click(sendBtn(d));
    expect(await within(d).findByText(strings['refusal.MAIL_SETTINGS_SYNCING'], undefined, WAIT)).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: strings['compose.body'] })).not.toHaveAttribute('readonly');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
  it('a forward over the size limit: said kindly, the note stays editable', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: [reply(routes.forward, refused(413, 'MAIL_MESSAGE_TOO_LARGE')), ...world()], path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    expect(await within(d).findByText(strings['compose.forwardTooLarge'], undefined, WAIT)).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: strings['compose.note'] })).not.toHaveAttribute('readonly');
  });
});

describe('a mailbox shared with this person', () => {
  it('is held to this person\'s own plan too: with no sending in it, a reply from the shared mailbox cannot be sent', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ editor: true, notEntitled: true }), path: `/mail?reply=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.replyTitle'] }, WAIT);
    const body = within(d).getByRole('textbox', { name: strings['compose.body'] });
    if (!body.hasAttribute('readonly')) await user.type(body, 'Thanks');
    await new Promise((r) => setTimeout(r, 300));
    expect(isOn(sendBtn(d))).toBe(false);
  });
  it('a paid plan\'s editor replies from the shared mailbox as before', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ editor: true }), path: `/mail?reply=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.replyTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
  it('a free server\'s plan editor whose own count a send from the shared mailbox found used up: no other mailbox evades it', async () => {
    const user = userEvent.setup();
    let used = 4;
    const sent = reply(routes.send, () => { used = 5; return { status: 429, body: { statusCode: 429, error: 'MAIL_SEND_LIMIT_REACHED', message: 'refused', data: { limit: 'sends_per_account_per_day' } } }; });
    // The usage read follows the count: the refusal's read again shows the person's own five used.
    const usage = reply(routes.usage, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: {
      tier: 'free', resets_at: Math.floor(Date.now() / 1000) + 3600, items: tierItems('free', { mailboxesUsed: 2, sendsUsed: used }),
      sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true },
      mailboxes: [{ id: MB_MAIN, address: 'ada@example.test', storage_used_bytes: 0, storage_max_bytes: 1 << 30, sends_today: 0, sends_max: 5 }],
    } } }));
    const d = await newEmail([sent, usage, ...world({ editor: true, freeTier: true, sendsUsed: 4 })]);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('@'), WAIT);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('alerts@') }, WAIT));
    await fillNew(d);
    await user.click(sendBtn(d));
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(false), WAIT);
    expect(used).toBe(5);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('ada@') }, WAIT));
    await new Promise((r) => setTimeout(r, 500));
    expect(isOn(sendBtn(d))).toBe(false);
  });
  it('the same, then a later read shows room on the person\'s own count (4 of 5): Send comes back in the open drawer', { timeout: 40_000 }, async () => {
    const user = userEvent.setup();
    let used = 4;
    // One day throughout (a new day would lift the refusal by itself).
    const day = Math.floor(Date.now() / 1000) + 3600;
    const sent = reply(routes.send, () => { used = 5; return { status: 429, body: { statusCode: 429, error: 'MAIL_SEND_LIMIT_REACHED', message: 'refused', data: { limit: 'sends_per_account_per_day' } } }; });
    const usage = reply(routes.usage, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: {
      tier: 'free', resets_at: day, items: tierItems('free', { mailboxesUsed: 2, sendsUsed: used }),
      sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true },
      mailboxes: [{ id: MB_MAIN, address: 'ada@example.test', storage_used_bytes: 0, storage_max_bytes: 1 << 30, sends_today: 0, sends_max: 5 }],
    } } }));
    // A later read of the plan, in the open drawer: an attachment refusal reads it again (any fresh read would do).
    const up = reply(routes.upload, () => ({ status: 403, body: { statusCode: 403, error: 'MAIL_FEATURE_NOT_INCLUDED', message: 'no', data: { feature: 'sending_mode' } } }));
    const d = await newEmail([sent, usage, up, ...world({ editor: true, freeTier: true, sendsUsed: 4 })]);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('@'), WAIT);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('alerts@') }, WAIT));
    await fillNew(d);
    await user.click(sendBtn(d));
    // Refused, then the read shows 5 of 5: the person's own count, Send stays off.
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(false), WAIT);
    await new Promise((r) => setTimeout(r, 500));
    expect(isOn(sendBtn(d))).toBe(false);
    used = 4;
    const input = d.querySelector<HTMLInputElement>('input[type="file"]')!;
    await user.upload(input, new File(['x'], 'x.txt', { type: 'text/plain' }));
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('a mailbox shared with this person: size and daily count', () => {
  it('a forward is not held to this person\'s own size limit', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ editor: true, sharedMessage: true, bigOriginal: true }), path: `/mail?fwd=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
  it('a daily count refused on one mailbox does not stop another', async () => {
    const user = userEvent.setup();
    const d = await newEmail([reply(routes.send, refused(429, 'MAIL_SEND_LIMIT_REACHED')), ...world({ editor: true })]);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('@'), WAIT);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('alerts@') }, WAIT));
    await fillNew(d);
    await user.click(sendBtn(d));
    await waitFor(() => expect(sendBtn(d)).toHaveAccessibleDescription(strings['compose.capFull']), WAIT);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('ada@') }, WAIT));
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('the reader of a mailbox shared with this person', () => {
  it('turns Reply off with no sending in this person\'s own plan', async () => {
    await renderPage(page, { rules: world({ editor: true, notEntitled: true, sharedMessage: true }), path: `/mail?group=0&sel=${MB_SHARED}/m0001` });
    const btn = await replyButton();
    await waitFor(() => expect(isOn(btn)).toBe(false), WAIT);
  });
  it('a receiving person who may only read the shared mailbox is told the role, not to get a free server', async () => {
    // member: Read only on alerts@ (it wins over editor; editor only lets the fixture find the mail there).
    await renderPage(page, { rules: world({ member: true, editor: true, noServer: true, sharedMessage: true }), path: `/mail?group=0&sel=${MB_SHARED}/m0001` });
    // Forward says the same reason as Reply (noSend), and its name is the plain word.
    const btn = await screen.findByRole('button', { name: strings['reader.forward'] }, WAIT);
    const why = () => (btn.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
    await waitFor(() => expect(why()).toContain(strings['role.needEdit']), WAIT);
    expect(isOn(btn)).toBe(false);
    expect(why()).not.toContain(strings['freeServer.receiveOnly']);
  });
  it('offers Reply to a paid plan\'s editor', async () => {
    await renderPage(page, { rules: world({ editor: true, sharedMessage: true }), path: `/mail?group=0&sel=${MB_SHARED}/m0001` });
    const btn = await replyButton();
    await waitFor(() => expect(isOn(btn)).toBe(true), WAIT);
  });
});

describe('the person\'s own sending hold on a mailbox shared with them', () => {
  const fromBtn = (d: HTMLElement) => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
  const fromOn = (d: HTMLElement) => isOn(fromBtn(d)) && !fromBtn(d).hasAttribute('disabled');
  it('the low-pool pause stops their own mailbox but not a shared one: From can pick the shared one and Send goes on', async () => {
    const user = userEvent.setup();
    const d = await newEmail(world({ editor: true, suspended: true, holdReason: 'pool_low' }));
    await waitFor(() => expect(fromBtn(d).textContent).toContain('ada@'), WAIT);
    expect(isOn(sendBtn(d))).toBe(false);
    await waitFor(() => expect(fromOn(d)).toBe(true), WAIT);
    await user.click(fromBtn(d));
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('alerts@') }, WAIT));
    await fillNew(d);
  });
  it('any other hold stops the shared mailbox too: From is locked', async () => {
    const d = await newEmail(world({ editor: true, suspended: true }));
    // Nothing is written yet and nothing can be sent: From is a switched-off field like the others, no list to open.
    const from = () => within(d).getByRole<HTMLInputElement>('textbox', { name: strings['compose.from'] });
    await waitFor(() => expect(from().disabled).toBe(true), WAIT);
    expect(from().value).toContain('@');
    expect(isOn(sendBtn(d))).toBe(false);
  });
  it('a phone\'s Compose stays on under the low-pool pause with a shared mailbox, and is off without one', async () => {
    phone();
    await renderPage(page, { rules: world({ editor: true, suspended: true, holdReason: 'pool_low' }), path: '/mail' });
    const on = await screen.findByRole('button', { name: strings['compose'] }, WAIT);
    await waitFor(() => expect(isOn(on)).toBe(true), WAIT);
    cleanup();
    await renderPage(page, { rules: world({ suspended: true, holdReason: 'pool_low' }), path: '/mail' });
    const off = await screen.findByRole('button', { name: strings['compose'] }, WAIT);
    await waitFor(() => expect(isOn(off)).toBe(false), WAIT);
  });
  it('the reader: Reply on a shared email under the low-pool pause, off on the person\'s own', async () => {
    await renderPage(page, { rules: world({ editor: true, suspended: true, holdReason: 'pool_low', sharedMessage: true }), path: `/mail?group=0&sel=${MB_SHARED}/m0001` });
    const shared = await replyButton();
    await waitFor(() => expect(isOn(shared)).toBe(true), WAIT);
    cleanup();
    await renderPage(page, { rules: world({ editor: true, suspended: true, holdReason: 'pool_low' }), path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    const own = await replyButton();
    await waitFor(() => expect(isOn(own)).toBe(false), WAIT);
  });
  it('heldFor / heldEverywhere: only the low-pool pause leaves a shared mailbox free', () => {
    const u = (reason: string | undefined) => parseUsage({ tier: 'paid', resets_at: 1, items: tierItems('free'), sending: { mode: 'full', state: reason ? 'held' : 'ok', ...(reason ? { reason_code: reason } : {}), external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [] });
    expect(heldFor(u('pool_low'), 'owner')).toBe(true);
    expect(heldFor(u('pool_low'), undefined)).toBe(true);
    expect(heldFor(u('pool_low'), 'edit')).toBe(false);
    for (const r of ['auto_bounce', 'admin', 'kill_switch']) expect(heldFor(u(r), 'edit')).toBe(true);
    expect(heldFor(u(undefined), 'owner')).toBe(false);
    expect(heldEverywhere(u('pool_low'), true)).toBe(false);
    expect(heldEverywhere(u('pool_low'), false)).toBe(true);
    expect(heldEverywhere(u('kill_switch'), true)).toBe(true);
  });
});

describe('an attachment refused because sending is not in the plan', () => {
  it('reads the plan again, as a refused Send does', async () => {
    const user = userEvent.setup();
    let reads = 0;
    const usage = reply(routes.usage, () => { reads++; return { status: 200, body: { statusCode: 200, message: 'OK', data: {
      tier: 'paid', resets_at: Math.floor(Date.now() / 1000) + 3600, items: tierItems('free'), sending: { mode: 'full', state: 'ok', external_available: true },
      forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, ai_filter: { available: true }, mailboxes: [],
    } } }; });
    const up = reply(routes.upload, () => ({ status: 403, body: { statusCode: 403, error: 'MAIL_FEATURE_NOT_INCLUDED', message: 'no', data: { feature: 'sending_mode' } } }));
    const d = await newEmail([usage, up, ...world()]);
    const input = await waitFor(() => { const el = d.querySelector<HTMLInputElement>('input[type="file"]'); expect(el).not.toBeNull(); expect(el!.disabled).toBe(false); return el!; }, WAIT);
    await waitFor(() => expect(reads).toBeGreaterThan(0), WAIT);
    const before = reads;
    await user.upload(input, new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    await waitFor(() => expect(reads).toBeGreaterThan(before), WAIT);
  });
});

describe('the forwarded email\'s file names', () => {
  it('are shown without bidi controls', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ forwardFileName: 'report‮fdp.exe' }), path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('region', { name: strings['compose.forwardTitle'] }, WAIT);
    await user.click(await within(d).findByRole('button', { name: (n) => n.includes(strings['compose.original']) }, WAIT));
    expect(await within(d).findByText('reportfdp.exe', undefined, WAIT)).toBeInTheDocument();
    expect(d.textContent).not.toContain('‮');
  });
});

describe('the rules under these screens', () => {
  it('a file name is shown without bidi controls', () => {
    expect(shownFileName('report\u202Efdp.exe\u2066')).toBe('reportfdp.exe');
  });
  it('a refused daily count stops the same mailbox, day and as many recipients or more', () => {
    const hit: DailyCapHit = { scope: 'account', mb: 'a', n: 3, day: 100 };
    expect(capStillHit(hit, { mb: 'a', n: 3, day: 100 })).toBe(true);
    expect(capStillHit(hit, { mb: 'a', n: 2, day: 100 })).toBe(false);
    expect(capStillHit(hit, { mb: 'b', n: 3, day: 100 })).toBe(false);
    expect(capStillHit(hit, { mb: 'a', n: 3, day: 200 })).toBe(false);
  });
  it('the person\'s own account count used up follows them to any mailbox their counts apply to, never to one they do not', () => {
    const hit: DailyCapHit = { scope: 'account', mb: 'a', n: 3, day: 100, caller: true };
    expect(capStillHit(hit, { mb: 'b', n: 3, day: 100, actorLimits: true })).toBe(true);
    expect(capStillHit(hit, { mb: 'b', n: 3, day: 100, actorLimits: false })).toBe(false);
    expect(capStillHit(hit, { mb: 'b', n: 3, day: 200, actorLimits: true })).toBe(false);
  });
});

describe('whose limits apply (logic.ts)', () => {
  const u = (tier: string | undefined) => parseUsage({ ...(tier ? { tier } : {}), resets_at: 1, items: tierItems('free'), sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [] });
  it('the person\'s own counts apply on their own mailbox always; on a shared one only on a free or no-server plan', () => {
    for (const tier of ['free', 'no_server', 'paid', 'bare_metal', undefined]) expect(actorLimitsApply(u(tier), 'owner')).toBe(true);
    expect(actorLimitsApply(u('free'), 'edit')).toBe(true);
    expect(actorLimitsApply(u('no_server'), 'edit')).toBe(true);
    expect(actorLimitsApply(u('paid'), 'edit')).toBe(false);
    expect(actorLimitsApply(u('bare_metal'), 'edit')).toBe(false);
    // A plan not told (a key limited to one realm, or no read): the API decides; no count of the person's is shown.
    expect(actorLimitsApply(u(undefined), 'edit')).toBe(false);
    expect(actorLimitsApply(undefined, 'edit')).toBe(false);
  });
  it('after a refused daily count the fresh read says whose count it was', () => {
    const item = (used: number, max = 5) => ({ key: 'sends_per_account_per_day', kind: 'daily', used, max }) as never;
    const shared = { scope: 'account' as const, n: 1, owned: false, actorLimits: true };
    expect(capAfterRead(shared, { sends: item(5), mbUse: undefined })).toBe('caller');
    // Room on the person's own count: the owner's count was refused; it stays on that mailbox.
    expect(capAfterRead(shared, { sends: item(2), mbUse: undefined })).toBe('keep');
    // Once read as the person's own count used up (caller), room later clears it, as on their own mailbox.
    expect(capAfterRead({ ...shared, caller: true }, { sends: item(2), mbUse: undefined })).toBe('clear');
    expect(capAfterRead({ ...shared, caller: true }, { sends: item(5), mbUse: undefined })).toBe('caller');
    expect(capAfterRead({ ...shared, actorLimits: false }, { sends: item(5), mbUse: undefined })).toBe('keep');
    expect(capAfterRead(shared, { sends: undefined, mbUse: undefined })).toBe('keep');
    const own = { ...shared, owned: true };
    expect(capAfterRead(own, { sends: item(5), mbUse: undefined })).toBe('caller');
    expect(capAfterRead(own, { sends: item(2), mbUse: undefined })).toBe('clear');
    expect(capAfterRead(own, { sends: undefined, mbUse: undefined })).toBe('caller');
    // A mailbox's own count: told only for the person's own mailbox.
    expect(capAfterRead({ ...shared, scope: 'mailbox' }, { sends: item(2), mbUse: { sendsToday: 0, sendsMax: 5 } })).toBe('keep');
    expect(capAfterRead({ ...own, scope: 'mailbox' }, { sends: item(2), mbUse: { sendsToday: 0, sendsMax: 5 } })).toBe('clear');
    expect(capAfterRead({ ...own, scope: 'mailbox' }, { sends: item(2), mbUse: { sendsToday: 5, sendsMax: 5 } })).toBe('keep');
  });
});
