// The Sent list's To column: the API's `recipients` (typed in logic.ts until the SDK carries it) shows the
// first address with "+N" for the rest of the total, "Bcc:" before a Bcc-only email's address, and nothing when it is not
// known. A conversation's email this mailbox sent says who it went to in "In this conversation".
// Fixture (fixtures.ts SENT_RECIPIENTS): m0012 one recipient, m0023 three of five, m0034 Bcc only, m0045 null.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { MB_MAIN } from './fixtures';
import { parseMessage, parseRecipients, recipientParts } from './logic';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

const rowWith = (text: string) => screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes(text));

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
  /** The columns belong to Table view; a list row says who in its second line (ux1core.narrow.test.tsx). */
  const tableView = async () => userEvent.click(await screen.findByRole('switch', { name: strings['list.table'] }, WAIT));

  it('its first column is To, with the first recipient, +N, Bcc: and an empty cell when not known', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    await tableView();
    expect(await screen.findByRole('columnheader', { name: new RegExp(`^${strings['col.to']}`) }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: new RegExp(`^${strings['col.from']}`) })).toBeNull();
    await waitFor(() => expect(rowWith('billing@acme.example.test')).toBeDefined(), WAIT);
    // One recipient: the address alone.
    expect(rowWith('billing@acme.example.test')?.textContent).not.toMatch(/\+\d/);
    // Three of five shown by the API: the first, then +4.
    expect(rowWith('team@acme.example.test')?.textContent).toContain(strings['list.others'].replace('{{others}}', '4'));
    expect(rowWith('ops@acme.example.test')).toBeUndefined();
    // Bcc only: labelled.
    expect(rowWith(strings['list.bccFirst'].replace('{{first}}', 'board@lab.example.test'))).toBeDefined();
    // Not known (null): the row shows, its To cell empty (no address anywhere in it).
    const unknown = rowWith('Sign-in code');
    expect(unknown).toBeDefined();
    expect(unknown?.textContent).not.toContain('@');
  });

  it('single emails have no Emails column, and the count says emails', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    await waitFor(() => expect(rowWith('billing@acme.example.test')).toBeDefined(), WAIT);
    expect(screen.queryByRole('columnheader', { name: new RegExp(`^${strings['col.count']}`) })).toBeNull();
    expect(await screen.findByText(new RegExp(`^${strings['col.countCell_other'].replace('{{count}}', '\\d+')}$`), undefined, WAIT)).toBeInTheDocument();
    cleanup();
    // Conversations keep their count column in table view and say conversations.
    await renderPage(page, { path: '/mail' });
    await userEvent.click(await screen.findByRole('switch', { name: strings['list.table'] }, WAIT));
    expect(await screen.findByRole('columnheader', { name: new RegExp(`^${strings['col.count']}`) }, WAIT)).toBeInTheDocument();
    expect(await screen.findByText(new RegExp(`^${strings['count_other'].replace('{{count}}', '\\d+')}$`), undefined, WAIT)).toBeInTheDocument();
  });

  it('a table row\'s To cell is the bare address under its header (no "To" in the cell)', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    await userEvent.click(await screen.findByRole('switch', { name: strings['list.table'] }, WAIT));
    await waitFor(() => expect(rowWith('billing@acme.example.test')).toBeDefined(), WAIT);
    expect(rowWith('billing@acme.example.test')?.textContent).not.toContain(strings['reader.sentTo'].replace('{{who}}', 'billing@acme.example.test'));
  });

  it('the Inbox still shows who mail is from', async () => {
    await renderPage(page, { path: '/mail?group=0' });
    await tableView();
    const from = await screen.findByRole('columnheader', { name: new RegExp(`^${strings['col.from']}`) }, WAIT);
    // The Inbox's To (which own address it reached) comes once the addresses are read, and stands after From.
    const to = await screen.findByRole('columnheader', { name: new RegExp(`^${strings['col.to']}$`) }, WAIT);
    expect(from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('In this conversation', () => {
  it('an email this mailbox sent says who it went to', async () => {
    // t0006: m0011 (received, newest: open) and m0012 (sent to billing@acme.example.test).
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0006` });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    // A sent email in a conversation reads "me to …", never as a sender of its own.
    const who = strings['reader.meTo'].replace('{{who}}', 'billing@acme.example.test');
    const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    expect(await within(list).findByText(who, undefined, WAIT)).toBeInTheDocument();
  });
});
