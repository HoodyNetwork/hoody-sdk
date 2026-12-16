// Compose: the mailbox a new email starts on, the draft while a send runs, refusals that leave the draft editable,
// shared mailboxes under their owner's plan and the forward's file names.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import { MB_MAIN, MB_SHARED, world } from './fixtures';
import { capStillHit, shownFileName, type DailyCapHit } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
const isOn = (b: HTMLElement) => b.getAttribute('aria-disabled') !== 'true';
const refused = (status: number, code: string, delayMs?: number, headers?: Record<string, string>) => ({ status, body: { statusCode: status, error: code, message: 'refused' }, ...(delayMs ? { delayMs } : {}), ...(headers ? { headers } : {}) });
const account = (dflt: string) => ({ status: 200, body: { statusCode: 200, message: 'OK', data: { state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: dflt, sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: 1_700_000_000 } } });

async function newEmail(rules: ReturnType<typeof world>): Promise<HTMLElement> {
  await renderPage(page, { rules, path: '/mail?new=1' });
  return screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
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
    const d = await newEmail([reply(routes.account, { ...account(MB_SHARED), delayMs: 1500 }), ...world()]);
    await waitFor(() => expect(within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!.textContent).toContain('orders@'), WAIT);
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
    const d = await screen.findByRole('dialog', { name: strings['compose.forwardTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
    await user.click(sendBtn(d));
    expect(await within(d).findByText(strings['compose.forwardTooLarge'], undefined, WAIT)).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: strings['compose.note'] })).not.toHaveAttribute('readonly');
  });
});

describe('a mailbox shared with this person', () => {
  it('is not held to this person\'s own plan: a reply can go with no sending in that plan', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ editor: true, notEntitled: true }), path: `/mail?reply=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('a mailbox shared with this person: size and daily count', () => {
  it('a forward is not held to this person\'s own size limit', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ editor: true, sharedMessage: true, bigOriginal: true }), path: `/mail?fwd=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.forwardTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'pat@example.test, ');
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
  it('a daily count refused on one mailbox does not stop another', async () => {
    const user = userEvent.setup();
    const d = await newEmail([reply(routes.send, refused(429, 'MAIL_SEND_LIMIT_REACHED')), ...world({ editor: true })]);
    const from = () => within(d).getAllByRole('button', { name: (n) => n.includes(strings['compose.from']) })[0]!;
    await waitFor(() => expect(from().textContent).toContain('@'), WAIT);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('orders@') }, WAIT));
    await fillNew(d);
    await user.click(sendBtn(d));
    await waitFor(() => expect(sendBtn(d)).toHaveAccessibleDescription(strings['compose.capFull']), WAIT);
    await user.click(from());
    await user.click(await screen.findByRole('option', { name: (n) => n.startsWith('ada@') }, WAIT));
    await waitFor(() => expect(isOn(sendBtn(d))).toBe(true), WAIT);
  });
});

describe('the reader of a mailbox shared with this person', () => {
  it('offers Reply even with no sending in this person\'s own plan', async () => {
    await renderPage(page, { rules: world({ editor: true, notEntitled: true, sharedMessage: true }), path: `/mail?group=0&sel=${MB_SHARED}/m0001` });
    const btn = await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    await waitFor(() => expect(isOn(btn)).toBe(true), WAIT);
  });
});

describe('the forwarded email\'s file names', () => {
  it('are shown without bidi controls', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ forwardFileName: 'report‮fdp.exe' }), path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.forwardTitle'] }, WAIT);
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
});
