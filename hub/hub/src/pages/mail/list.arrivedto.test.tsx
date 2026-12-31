// Where each received email reached the person, in the list of single emails: a made-up name on a catch-all domain carries
// the Catch-all tag; the mailbox's main address and an alias carry none. The name itself stands in the opened email
// (reader.arrivedto.test.tsx), as an address of its own in the list only in a terminal.
// Fixture world({ arrivals: true }) (fixtures.ts ARRIVALS): m0002 the alias signups@, m0003 a catch-all name on the
// subdomain, m0004 one on ada.example.test, m0006 a list address first and the main address second.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, waitFor } from '@app/testing';
import { MB_MAIN, world } from './fixtures';
import { WAIT, idOf, lineOf, lines, listed } from './list.testkit';
import page from './page';

afterEach(() => cleanup());

// Every read done (the list, the mailboxes, the addresses and the domains), so a line without a tag is the answer.
async function openInbox(rules: ReturnType<typeof world>) {
  const r = await renderPage(page, { rules, path: '/mail?group=0' });
  await listed();
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
}

describe('a line of the Inbox', () => {
  it('the three catch-all names carry the Catch-all tag; the main address and an alias none', async () => {
    await openInbox(world({ arrivals: true }));
    const caught = () => lines().filter((l) => (l.textContent ?? '').includes('Catch-all')).map(idOf);
    await waitFor(() => expect(caught()).toHaveLength(3), WAIT);
    expect(caught()).toContain(`${MB_MAIN}/m0003`);
    expect(caught()).not.toContain(`${MB_MAIN}/m0002`);
    // A +tag form of a catch-all name carries both, the +tag first.
    const both = lines().map((l) => l.textContent ?? '').find((text) => text.includes('Catch-all') && text.includes('+github'));
    expect(both).toBeDefined();
    expect(both!.indexOf('+github')).toBeLessThan(both!.indexOf('Catch-all'));
    expect(lineOf(`${MB_MAIN}/m0006`)?.textContent ?? '').not.toContain('someone@lists.example.org');
  });

  it('mail that all went to the main address carries no tag', async () => {
    await openInbox(world());
    expect(lines().filter((l) => (l.textContent ?? '').includes('Catch-all'))).toEqual([]);
  });
});
