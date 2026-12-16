// Compose: what a send answered and what the drawer shows before one.
//   - A send blocked because the outgoing AI filter allowance is used up says so in words (never the raw code).
//   - A send refused for today's limit turns Send off at once and says the limit in a band.
//   - A reply or forward opens clean (closing asks nothing) and shows the subject it will carry (Re:, Fwd:).
//   - The server's From changed while the reply was open: the From field says so, and Send waits for the fresh read.
//   - The server could not work out the reply's From: none is offered, the person picks one, and that one is sent.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { MB_MAIN, served, world } from './fixtures';
import { blockedKey } from './logic';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
/** compose.fromChanged, naming the address the reply was refused from. */
const changedFrom = new RegExp(`^${strings['compose.fromChangedFrom'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{\\{old\\}\\}', '.+')}$`);
afterEach(() => cleanup());

const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });

async function fillNew(user: ReturnType<typeof userEvent.setup>, d: HTMLElement): Promise<void> {
  await user.type(within(d).getByRole('textbox', { name: strings['compose.to'] }), 'bob@example.test{Enter}');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.subject'] }), 'Hi');
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Hello');
}

describe('the AI filter allowance', () => {
  it('the block reason maps to its sentence, with or without who blocked it', () => {
    expect(blockedKey('ai_filter:ai_filter_quota')).toBe('send.blocked.ai_filter_quota');
    expect(blockedKey('ai_filter_quota')).toBe('send.blocked.ai_filter_quota');
    expect(blockedKey('presend_hook:refused')).toBeNull();
    expect(blockedKey(null)).toBeNull();
  });
  it('a send blocked for it says so in Compose, never the bare state', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'sendAiQuota', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    await fillNew(user, d);
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    expect(await within(d).findByText(strings['send.blocked.ai_filter_quota'], undefined, WAIT)).toBeInTheDocument();
    // The way on is in the drawer itself (turn the outgoing filter off): nothing leaves the page and the draft.
    expect(within(d).getByRole('button', { name: strings['compose.filterOff'] })).toBeInTheDocument();
    expect(within(d).queryByRole('link', { name: strings['compose.filterSettings'] })).toBeNull();
    // And it says the draft can go again, with Send open for it.
    expect(within(d).getByText(strings['compose.blockedAgain'])).toBeInTheDocument();
    expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true');
  });
});

describe('a notice a press puts at the top', () => {
  it('brings a body scrolled down back to its top, so the band and its button are in sight', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'sendAiQuota', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    await fillNew(user, d);
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    const body = d.querySelector<HTMLElement>('[data-drawer-body]')!;
    Object.defineProperty(body, 'scrollTop', { value: 300, writable: true, configurable: true });
    await user.click(sendBtn(d));
    await within(d).findByRole('button', { name: strings['compose.filterOff'] }, WAIT);
    await waitFor(() => expect(body.scrollTop).toBe(0), WAIT);
  });
});

describe('the daily limit', () => {
  it('a send refused for today\'s limit turns Send off at once', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'sendFailed', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    await fillNew(user, d);
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    // Off for the limit itself once the refusal is in, while the count read still says one is left (99 of 100); not only
    // while the press is busy.
    await waitFor(() => expect(sendBtn(d)).toHaveAccessibleDescription(strings['compose.capFull']), WAIT);
    expect(sendBtn(d).getAttribute('aria-disabled')).toBe('true');
    // The band at the top says the limit and its reset: the footer's answer keeps to one line, not the refusal again.
    expect(within(d).queryByText(strings['refusal.MAIL_SEND_LIMIT_REACHED'])).toBeNull();
  });
  it('with today\'s sends all used, a band says it before anything is typed', async () => {
    await renderPage(page, { state: 'sendsCapped', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    // The band names the limit and when the count starts again (the footer alone says neither the time nor a next step).
    const band = await within(d).findByText((_, el) => el?.textContent?.startsWith(`${strings['compose.capFull']} ${strings['usage.resets'].split('{{')[0]}`) === true && el.children.length === 0, undefined, WAIT);
    expect(band).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: strings['compose.subject'] })).toBeInTheDocument();
  });
});

describe('a reply or forward opens clean', () => {
  it('the reply shows its Re: subject, and closing it asks nothing', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    const subject = await within(d).findByRole('textbox', { name: strings['compose.subject'] }, WAIT);
    await waitFor(() => expect((subject as HTMLInputElement).value).toMatch(/^Re: /), WAIT);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['compose.replyTitle'] })).toBeNull(), WAIT);
  });
  it('the forward shows its Fwd: subject', async () => {
    await renderPage(page, { path: `/mail?fwd=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.forwardTitle'] }, WAIT);
    const subject = await within(d).findByRole('textbox', { name: strings['compose.subject'] }, WAIT);
    await waitFor(() => expect((subject as HTMLInputElement).value).toMatch(/^Fwd: /), WAIT);
  });
});

describe('the reply\'s From', () => {
  it('changed while open: the From field says so; the reply then goes', async () => {
    const user = userEvent.setup();
    served.reply = null;
    await renderPage(page, { rules: world({ catchAllReply: true, catchAllOffAtSend: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    // Said on the From field itself (its description), not only in the footer.
    const note = await within(d).findByText(changedFrom, undefined, WAIT);
    const fromLabel = within(d).getAllByText(strings['compose.from'])[0]!;
    expect(fromLabel.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(d).getByRole('textbox', { name: strings['compose.body'] }).compareDocumentPosition(note) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect(served.reply).not.toBeNull(), WAIT);
  });
  it('unknown to the server: none is offered, Send waits for a pick, and the picked address is sent', async () => {
    const user = userEvent.setup();
    served.reply = null;
    await renderPage(page, { rules: world({ replyFromUnknown: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(within(d).getAllByText(strings['compose.fromWhy.unknown']).length).toBeGreaterThan(0), WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    expect(sendBtn(d).getAttribute('aria-disabled')).toBe('true');
    await user.click(within(d).getByRole('button', { name: new RegExp(strings['compose.from']) }));
    const opts = await screen.findAllByRole('option', undefined, WAIT);
    await user.click(opts[0]!);
    await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(sendBtn(d));
    await waitFor(() => expect((served.reply as { from_address_id?: string } | null)?.from_address_id).toBeTruthy(), WAIT);
    expect(served.reply).not.toHaveProperty('expect_from');
  });
});
