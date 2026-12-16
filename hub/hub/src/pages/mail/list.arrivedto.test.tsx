// The wide mail list's To column: where each received email reached the person, said only when it tells something:
// an alias of the mailbox, or a made-up name on a catch-all domain with the Catch-all tag after it. The mailbox's main
// address (also when a list address comes before it) leaves the cell blank.
// Fixture world({ arrivals: true }) (fixtures.ts ARRIVALS): m0002 the alias shop@, m0003 a catch-all name on the
// subdomain, m0004 one on ada.example.test, m0006 a list address first and the main address second.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const rowWith = (text: string) => screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes(text));

// Every read done (the list, the mailboxes, the addresses and the domains), so a blank cell is the answer, not a read
// still on its way.
async function openInbox(rules: ReturnType<typeof world>) {
  const r = await renderPage(page, { rules, path: '/mail?group=0' });
  await screen.findAllByRole('row', undefined, WAIT);
  // The Hub lists mail as two-line rows by default; the To column belongs to Table view (the list's own switch).
  await userEvent.setup().click(await screen.findByRole('switch', { name: strings['list.table'] }, WAIT));
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
}

describe('the Inbox table\'s To column', () => {
  it('an alias, and catch-all names with the Catch-all tag', async () => {
    await openInbox(world({ arrivals: true }));
    expect(screen.getByRole('columnheader', { name: new RegExp(`^${strings['col.to']}`) })).toBeInTheDocument();
    await waitFor(() => expect(rowWith('hello-desk@ada.hoody.email')).toBeDefined(), WAIT);
    expect(rowWith('hello-desk@ada.hoody.email')?.textContent).toContain('Catch-all');
    expect(rowWith('orders@ada.example.test')?.textContent).toContain('Catch-all');
    expect(rowWith('shop@ada.hoody.email')?.textContent).not.toContain('Catch-all');
    // A +tag form of a catch-all name: the plain name in To with its tag; the +tag stays in the Tag column.
    expect(rowWith('notes@ada.hoody.email')?.textContent).toContain('Catch-all');
    expect(rowWith('notes@ada.hoody.email')?.textContent).toContain('+github');
  });

  it('the main address leaves the cell blank, also when a list address comes before it', async () => {
    await openInbox(world({ arrivals: true }));
    await waitFor(() => expect(rowWith('shop@ada.hoody.email')).toBeDefined(), WAIT);
    expect(rowWith('someone@lists.example.org')).toBeUndefined();
    expect(screen.getAllByRole('cell').filter((c) => (c.textContent ?? '').trim() === 'ada@hoody.email')).toEqual([]);
  });

  it('mail that all went to the main address shows no address and no Catch-all tag', async () => {
    await openInbox(world());
    expect(screen.getAllByRole('cell').filter((c) => /@/.test(c.textContent ?? ''))).toEqual([]);
    expect(screen.queryByText('Catch-all')).toBeNull();
  });
});

// The column is decided for the whole account, never per page: it is there while any address is not a mailbox's main
// one or any catch-all is on (the usual world has aliases, throwaways and the subdomain's catch-all), even when no
// email on the page fills it, and it is gone when every email can only have reached a main address.
describe('whether the Inbox table has a To column', () => {
  it('shown: the account has aliases and a catch-all, though no email on the page used them', async () => {
    await openInbox(world());
    expect(screen.getByRole('columnheader', { name: new RegExp(`^${strings['col.to']}`) })).toBeInTheDocument();
  });

  it('hidden: only main addresses and no catch-all', async () => {
    await openInbox(world({ soleAddresses: true }));
    expect(screen.getByRole('columnheader', { name: new RegExp(`^${strings['col.from']}`) })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: new RegExp(`^${strings['col.to']}`) })).toBeNull();
  });
});

// The default two-line rows have no To column: a catch-all arrival shows there as its plain Catch-all tag (after the
// +tag), and an email that reached the main address or an alias carries none.
describe('a list row of the Inbox', () => {
  it('the three catch-all names carry the Catch-all tag; the main address and an alias none', async () => {
    const r = await renderPage(page, { rules: world({ arrivals: true }), path: '/mail?group=0' });
    await screen.findAllByRole('row', undefined, WAIT);
    await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
    await waitFor(() => expect(screen.getAllByRole('row').filter((row) => (row.textContent ?? '').includes('Catch-all'))).toHaveLength(3), WAIT);
  });
});
