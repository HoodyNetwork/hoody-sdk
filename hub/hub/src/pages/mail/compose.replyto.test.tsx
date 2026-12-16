// A reply that goes to the email's Reply-To, not to its sender, says why under its To: "Why this address?", whose tip is
// one fixed sentence (the address itself is in the To right above it), and its drawer's subtitle says where it goes. No
// line when the reply goes to the sender: no Reply-To (or one of only spaces), a Reply-To that is the sender's own
// address (or a +tag form of it), reply-only sending, or an audience the API named that does not start with it.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN, usageItems, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
afterEach(() => cleanup());

const SENDER = 'billing@acme.example.test';
const HELPDESK = 'help@acme.example.test';
// The words, written out: a page without them must fail here by their absence, not match any button by an empty name.
const LINE = 'Why this address?';
const TIP = 'The sender asked for replies to go to this address, so your reply goes there.';
const SUB_REPLY_TO = 'Goes to the address the sender chose for replies.';
const SUB_REPLY = 'Goes back to the sender.';
const SUB_REPLY_ALL = 'Goes to all on the email.';
const line = (d: HTMLElement) => within(d).queryByRole('button', { name: LINE });
// The reply's audience is one chip per address (a list under the field's name).
const chips = (d: HTMLElement, name: string): string[] => {
  const list = within(d).queryByRole('list', { name });
  return list ? within(list).getAllByRole('listitem').map((li) => li.querySelector('[data-literal]')?.textContent ?? '') : [];
};
// The reply has loaded: its To holds exactly these addresses (an "absent" check before this proves nothing).
const toIs = async (d: HTMLElement, to: string[]) => waitFor(() => expect(chips(d, strings['compose.to'])).toEqual(to), WAIT);
const sendBtn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['compose.send'] });
// The whole usage answer (a part missing makes the page read no usage at all, so reply-only would never be on).
const replyOnly = reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({ mode: 'reply_only' }), sending: { mode: 'reply_only', state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));
// The API refuses the reply's audience once and names its own (MAIL_REPLY_RECIPIENTS_CHANGED with the real To and Cc).
const audienceIs = (to: string[]) => reply(routes.reply, () => ({ status: 409, body: { statusCode: 409, error: 'MAIL_REPLY_RECIPIENTS_CHANGED', message: 'changed', data: { to, cc: [] } } }));

// `to`: the address the reply's To shows (waited for); by default the Reply-To, or the sender without one or on Reply all.
async function openReply(replyTo: string | null, o: { all?: boolean; rules?: unknown[]; to?: string } = {}): Promise<HTMLElement> {
  await renderPage(page, {
    path: `/mail?reply=${MB_MAIN}/m0001${o.all ? '/all' : ''}`,
    rules: [...((o.rules ?? []) as never[]), ...world({ firstDetail: { reply_to: replyTo } })],
  });
  const d = await screen.findByRole('dialog', { name: strings[o.all ? 'compose.replyAllTitle' : 'compose.replyTitle'] }, WAIT);
  await within(d).findByText(o.to ?? (o.all || replyTo === null ? SENDER : replyTo), undefined, WAIT).catch(() => undefined);
  await pause(300);
  return d;
}
// Sends once: the API answers with its own audience, which the reply then shows.
async function sendAndRefuse(d: HTMLElement): Promise<void> {
  const user = userEvent.setup();
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
  await waitFor(() => expect(sendBtn(d).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
  await user.click(sendBtn(d));
  await within(d).findByText(strings['compose.rcptChanged'], undefined, WAIT);
}

describe('Why this address? under a reply To', () => {
  it('shows when the reply goes to a Reply-To other than the sender; its tip is the fixed sentence', async () => {
    const user = userEvent.setup();
    const d = await openReply(HELPDESK);
    await toIs(d, [HELPDESK]);
    const trigger = line(d);
    expect(trigger).not.toBeNull();
    await user.click(trigger!);
    const tip = await screen.findByText(TIP, undefined, WAIT);
    expect(tip.textContent).not.toContain(HELPDESK);
  });

  it('the strings carry the line, its fixed tip with no address in it, and the subtitle', () => {
    const s = strings as Record<string, string | undefined>;
    expect(s['compose.replyToWhyLine']).toBe(LINE);
    expect(s['compose.replyToWhy']).toBe(TIP);
    expect(s['compose.sub.replyTo']).toBe(SUB_REPLY_TO);
    expect(s['compose.sub.reply']).toBe(SUB_REPLY);
  });

  it('shows on a Reply all too (its To starts with the Reply-To)', async () => {
    const d = await openReply(HELPDESK, { all: true });
    await toIs(d, [HELPDESK]);
    expect(line(d)).not.toBeNull();
  });

  it('is not there without a Reply-To', async () => {
    const d = await openReply(null);
    await toIs(d, [SENDER]);
    expect(line(d)).toBeNull();
  });

  it('is not there for a Reply-To of only spaces', async () => {
    const r = await renderPage(page, { path: `/mail?reply=${MB_MAIN}/m0001`, rules: world({ firstDetail: { reply_to: '   ' } }) });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    // Loaded: the email was read (no read left on its way) and the reply's fixed To is drawn.
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
    expect(within(d).getByText(strings['compose.replyFixed'])).toBeInTheDocument();
    // The reply goes to the sender (a Reply-To of only spaces is none), never to an empty To.
    await toIs(d, [SENDER]);
    expect(line(d)).toBeNull();
    expect(within(d).getByText(SUB_REPLY)).toBeInTheDocument();
  });

  it('is not there when the Reply-To is the sender, or a +tag form of the sender', async () => {
    let d = await openReply('BILLING@acme.example.test');
    await toIs(d, ['BILLING@acme.example.test']);
    expect(line(d)).toBeNull();
    cleanup();
    d = await openReply('billing+orders@acme.example.test');
    await toIs(d, ['billing+orders@acme.example.test']);
    expect(line(d)).toBeNull();
  });

  it('is not there under reply-only sending (the reply goes to the sender)', async () => {
    const d = await openReply(HELPDESK, { rules: [replyOnly], to: SENDER });
    // Reply-only is on: the reply's To is the sender alone, never the Reply-To, which only reply-only does (a plain reply
    // goes to the Reply-To). Without this, the line's absence proves nothing.
    await toIs(d, [SENDER]);
    expect(line(d)).toBeNull();
  });

  it('goes when the API names an audience that does not start with the Reply-To', async () => {
    const d = await openReply(HELPDESK, { rules: [audienceIs([SENDER])] });
    await toIs(d, [HELPDESK]);
    expect(line(d)).not.toBeNull();
    await sendAndRefuse(d);
    await toIs(d, [SENDER]);
    expect(line(d)).toBeNull();
  });

  it('is not there under reply-only sending even when the API names the Reply-To first', async () => {
    const d = await openReply(HELPDESK, { rules: [replyOnly, audienceIs([HELPDESK])], to: SENDER });
    await toIs(d, [SENDER]);
    await sendAndRefuse(d);
    // The To shown now starts with the Reply-To: only reply-only keeps the line away.
    await toIs(d, [HELPDESK]);
    expect(line(d)).toBeNull();
  });
});

describe('the reply drawer\'s subtitle', () => {
  it('says the reply goes to the address the sender chose, when it does', async () => {
    const d = await openReply(HELPDESK);
    await toIs(d, [HELPDESK]);
    expect(within(d).getByText(SUB_REPLY_TO)).toBeInTheDocument();
    expect(within(d).queryByText(SUB_REPLY)).toBeNull();
  });

  it('says it goes back to the sender, without a Reply-To', async () => {
    const d = await openReply(null);
    await toIs(d, [SENDER]);
    expect(within(d).getByText(SUB_REPLY)).toBeInTheDocument();
    expect(within(d).queryByText(SUB_REPLY_TO)).toBeNull();
  });

  it('a Reply all keeps its own subtitle, also when its To starts with the Reply-To', async () => {
    const d = await openReply(HELPDESK, { all: true });
    await toIs(d, [HELPDESK]);
    expect(line(d)).not.toBeNull();
    expect(within(d).getByText(SUB_REPLY_ALL)).toBeInTheDocument();
    expect(within(d).queryByText(SUB_REPLY_TO)).toBeNull();
  });

  it('under reply-only sending a reply keeps "Goes back to the sender." (it goes there)', async () => {
    const d = await openReply(HELPDESK, { rules: [replyOnly], to: SENDER });
    await toIs(d, [SENDER]);
    expect(within(d).getByText(SUB_REPLY)).toBeInTheDocument();
    expect(within(d).queryByText(SUB_REPLY_TO)).toBeNull();
  });
});

describe('Why this address? by keyboard', () => {
  it('Enter on the line opens its tip', async () => {
    const user = userEvent.setup();
    const d = await openReply(HELPDESK);
    await toIs(d, [HELPDESK]);
    const trigger = line(d);
    expect(trigger).not.toBeNull();
    trigger!.focus();
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText(TIP, undefined, WAIT)).toBeInTheDocument();
  });
});
