// The mail list's +tag hint and Sent's own filter:
//   - "Pick one mailbox to see its +tags." stands under the Mailbox choice in the Filters, and nowhere else on the list;
//     only where a +tag can be (not in Sent) and while no mailbox is picked.
//   - leaving Sent drops its Delivery filter (?status); a Sent email whose recipients are not known says so.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { MB_MAIN } from './fixtures';
import { WAIT, go, listed, search } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

afterEach(() => cleanup());

const openFilters = async () => {
  await userEvent.click(await screen.findByRole('button', { name: strings['inbox.filters'] }, WAIT));
  await screen.findByRole('dialog', { name: strings['inbox.filters'] }, WAIT);
};

describe('the +tag hint only where a +tag can be', () => {
  it('the Inbox with several mailboxes says to pick one at the Mailbox choice, and not above the list', async () => {
    expect(strings['filter.tagPickBox']).toBe('Pick one mailbox to see its +tags.');
    await renderPage(page, { path: '/mail?group=0' });
    await listed();
    expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull();
    await openFilters();
    expect(screen.queryByText(strings['filter.tag'])).toBeNull();
    expect(await screen.findAllByText(strings['filter.tagPickBox'], undefined, WAIT)).toHaveLength(1);
  });

  it('one mailbox picked: Tag is offered and nothing more is said', async () => {
    await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}` });
    await listed();
    await openFilters();
    expect((await screen.findAllByText(strings['filter.tag'], undefined, WAIT)).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull();
  });

  it('Sent never says it: no mail arrives there by a +tag', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    await listed();
    await openFilters();
    expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull();
  });
});

describe('Sent\'s Delivery filter and unknown recipients', () => {
  it('another folder drops ?status', async () => {
    const r = await renderPage(page, { path: '/mail?box=sent&status=bounced' });
    await listed(1);
    expect(search(r).status).toBe('bounced');
    await go(r, '/mail?status=bounced');
    await waitFor(() => expect(search(r).status).toBeUndefined(), WAIT);
  });

  it('a Sent email whose recipients are not known (m0045) says so in its line', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    expect((await screen.findAllByText((text) => text.startsWith(strings['list.toUnknown']), undefined, WAIT)).length).toBeGreaterThan(0);
  });
});
