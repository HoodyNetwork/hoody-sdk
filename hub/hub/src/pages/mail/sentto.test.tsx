// The Sent list's lines: the API's `recipients` (typed in logic.ts until the SDK carries it) shows "To" and the first
// address with "+N" for the rest of the total, "Bcc:" before a Bcc-only email's address, and says so when it is not
// known. A conversation's email this mailbox sent says who it went to in "In this conversation".
// Fixture (fixtures.ts SENT_RECIPIENTS): m0012 one recipient, m0023 three of five, m0034 Bcc only, m0045 null.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { MB_MAIN } from './fixtures';
import { WAIT, lines, listed, replyButton } from './list.testkit';
import { parseMessage, parseRecipients, recipientParts } from './logic';
import page from './page';
import strings from './strings.en.json';

afterEach(() => cleanup());

const rowWith = (text: string) => lines().find((r) => (r.textContent ?? '').includes(text));

describe('recipients, read from the API', () => {
  it('reads the three keys; missing, null or unreadable is "not known", never an unreadable row', () => {
    expect(parseRecipients({ addresses: ['a@x.test', 'b@x.test'], total: 4, bcc_only: false })).toEqual({ addresses: ['a@x.test', 'b@x.test'], total: 4, bccOnly: false });
    expect(parseRecipients({ addresses: ['a@x.test'], total: 1, bcc_only: true })?.bccOnly).toBe(true);
    expect(parseRecipients(null)).toBeNull();
    expect(parseRecipients(undefined)).toBeNull();
    expect(parseRecipients({ addresses: 'a@x.test' })).toBeNull();
    expect(parseRecipients({ addresses: [], total: 3 })).toBeNull();
    // A total below the addresses shown is read as the addresses themselves.
    expect(parseRecipients({ addresses: ['a@x.test', 'b@x.test'], total: 1 })?.total).toBe(2);
    const base = { mailbox_id: MB_MAIN, message_id: 'm1', thread_id: 't1', folder: 'sent', from: 'ada@hoody.email', subject: 's', snippet: '', received_at: 1_700_000_000, size: 1, unread: false, flagged: false, has_attachments: false, verified_hoody_sender: false };
    expect(parseMessage({ ...base, recipients: 42 })?.recipients).toBeNull();
    expect(parseMessage(base)?.recipients).toBeNull();
  });

  it('the first address, how many more in all, and whether it went to Bcc only', () => {
    expect(recipientParts({ recipients: { addresses: ['a@x.test', 'b@x.test', 'c@x.test'], total: 5, bccOnly: false } })).toEqual({ first: 'a@x.test', others: 4, bcc: false });
    expect(recipientParts({ recipients: { addresses: ['a@x.test'], total: 1, bccOnly: true } })).toEqual({ first: 'a@x.test', others: 0, bcc: true });
    expect(recipientParts({ recipients: null })).toBeNull();
    expect(recipientParts({})).toBeNull();
  });
});

describe('the Sent list', () => {
  it('each line starts with "To" and the first recipient, +N, Bcc: and says so when it is not known', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    const to = (who: string) => strings['reader.sentTo'].replace('{{who}}', who);
    await waitFor(() => expect(rowWith(to('billing@acme.example.test'))).toBeDefined(), WAIT);
    // One recipient: the address alone.
    expect(rowWith('billing@acme.example.test')?.textContent).not.toMatch(/\+\d/);
    // Three of five shown by the API: the first, then +4.
    expect(rowWith(to('team@acme.example.test'))?.textContent).toContain(strings['list.others'].replace('{{others}}', '4'));
    expect(rowWith('ops@acme.example.test')).toBeUndefined();
    // Bcc only: labelled.
    // "Bcc: board@…" alone: "To Bcc: …" named two kinds of recipient at once.
    const bcc = strings['list.bccFirst'].replace('{{first}}', 'board@lab.example.test');
    expect(rowWith(bcc)).toBeDefined();
    expect(rowWith(to(bcc))).toBeUndefined();
    // Not known (null): the line says that, with no address in who or what. (Its mark for Ada's own mailbox names that one's.)
    const unknown = rowWith(strings['list.toUnknown']);
    expect(unknown).toBeDefined();
    const [who, what] = unknown!.querySelector('[data-email]')!.children;
    expect(who?.textContent).toBe(strings['list.toUnknown']);
    expect(what?.textContent).not.toContain('@');
  });

  it('single emails carry no count of a conversation; the Inbox\'s conversations do', async () => {
    const count = new RegExp(strings['reader.count_other'].replace('{{count}}', '\\d+'));
    await renderPage(page, { path: '/mail?box=sent' });
    await waitFor(() => expect(rowWith('billing@acme.example.test')).toBeDefined(), WAIT);
    expect(lines().some((l) => count.test(l.textContent ?? ''))).toBe(false);
    cleanup();
    await renderPage(page, { path: '/mail' });
    await waitFor(() => expect(lines().some((l) => count.test(l.textContent ?? ''))).toBe(true), WAIT);
  });

  it('the Inbox says who mail is from, never "To"', async () => {
    await renderPage(page, { path: '/mail?group=0' });
    await listed(4);
    for (const l of lines()) expect(l.querySelector('[data-email] bdi')!.textContent).not.toMatch(/^To /);
  });
});

describe('In this conversation', () => {
  it('an email this mailbox sent says who it went to', async () => {
    // t0006: m0011 (received, newest: open) and m0012 (sent to billing@acme.example.test).
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0006` });
    await replyButton();
    // A sent email in a conversation reads "me to …", never as a sender of its own.
    const who = strings['reader.meTo'].replace('{{who}}', 'billing@acme.example.test');
    const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    expect(await within(list).findByText(who, undefined, WAIT)).toBeInTheDocument();
  });
});
