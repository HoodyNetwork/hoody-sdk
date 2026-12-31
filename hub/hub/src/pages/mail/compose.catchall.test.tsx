// Mail that came to a catch-all name on the person's own domain: the API names that name (`delivered_to`) and a Reply all
// never goes back to it, as to any of the mailbox's own addresses (a +tag form or another case of it included). The
// composer shows and names (expect_to / expect_cc) the same audience, so the API never refuses the first Send as a
// changed audience. The reader offers no Reply all when that name is the only other address. An older API without
// `delivered_to` works as before.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import { MB_MAIN, PD_MAIN, served, world } from './fixtures';
import { parseMessageDetail } from './logic';
import { replyButton } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const CATCH = `signups-x@${fixtureWorld.account.username}.${PD_MAIN.name}`;
afterEach(() => cleanup());

// The reply's audience is one chip per address (a list under the field's name).
const chips = (d: HTMLElement, name: string): string[] => {
  const list = within(d).queryByRole('list', { name });
  return list ? within(list).getAllByRole('listitem').map((li) => li.querySelector('[data-literal]')?.textContent ?? '') : [];
};
type ReplyBody = { expect_to?: string[]; expect_cc?: string[] } | null;

async function sendReplyAll(state: Parameters<typeof world>[0]): Promise<HTMLElement> {
  const user = userEvent.setup();
  served.reply = null;
  await renderPage(page, { rules: world(state), path: `/mail?reply=${MB_MAIN}/m0001/all` });
  const d = await screen.findByRole('region', { name: strings['compose.replyAllTitle'] }, WAIT);
  await waitFor(() => expect(chips(d, strings['compose.to']).length).toBeGreaterThan(0), WAIT);
  await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
  const send = within(d).getByRole('button', { name: strings['compose.send'] });
  await waitFor(() => expect(send.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
  await user.click(send);
  await waitFor(() => expect(served.reply).not.toBeNull(), WAIT);
  return d;
}

describe('the address the mail arrived at', () => {
  it('is read from delivered_to when it is an address, and left out otherwise (an older API has none)', () => {
    const base = { mailbox_id: MB_MAIN, message_id: 'm1', thread_id: 't1', folder: 'inbox', from: 's@example.test', subject: 's', snippet: '', received_at: 1, size: 1, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false, to: [], cc: [], text: '', has_html: false, remote_resources: 0, encrypted: false, attachments: [], verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' } };
    expect(parseMessageDetail({ ...base, delivered_to: CATCH })?.deliveredTo).toBe(CATCH);
    expect(parseMessageDetail(base)?.deliveredTo).toBeUndefined();
    expect(parseMessageDetail({ ...base, delivered_to: null })?.deliveredTo).toBeUndefined();
    expect(parseMessageDetail({ ...base, delivered_to: 'ab' })?.deliveredTo).toBeUndefined();
    expect(parseMessageDetail({ ...base, delivered_to: 7 })?.deliveredTo).toBeUndefined();
  });
});

describe('Reply all to mail that came to a catch-all name', () => {
  it('never shows or names that name, in any case or with a +tag; everyone else stays', async () => {
    const d = await sendReplyAll({ catchAllReply: true, catchAllToAll: true });
    const shown = [...chips(d, strings['compose.to']), ...chips(d, strings['compose.cc'])].map((a) => a.toLowerCase());
    expect(shown.some((a) => a.startsWith('signups-x'))).toBe(false);
    expect(shown).toEqual(expect.arrayContaining(['bob@example.test', 'carol@example.test']));
    const body = served.reply as ReplyBody;
    expect([...(body?.expect_to ?? []), ...(body?.expect_cc ?? [])].some((a) => a.toLowerCase().startsWith('signups-x'))).toBe(false);
    expect(body?.expect_to).toEqual(expect.arrayContaining(['bob@example.test']));
    expect(body?.expect_cc).toEqual(['carol@example.test']);
  });

  it('without delivered_to (an older API) the audience is as before', async () => {
    await sendReplyAll({ catchAllReply: true, catchAllToAll: true, oldApi: true });
    const body = served.reply as ReplyBody;
    expect(body?.expect_to?.map((a) => a.toLowerCase())).toContain(CATCH);
    expect(body?.expect_cc).toEqual([`signups-x+news@${fixtureWorld.account.username}.${PD_MAIN.name}`, 'carol@example.test']);
  });

  it('the reader offers no Reply all when the catch-all name is the only other address', async () => {
    await renderPage(page, { rules: world({ catchAllReply: true, catchAllToAll: 'alone' }), path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
    await replyButton();
    expect(screen.queryByRole('button', { name: strings['reader.replyAll'] })).toBeNull();
  });
});
