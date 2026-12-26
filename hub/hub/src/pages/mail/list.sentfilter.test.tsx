// The mail list's +tag hint and Sent's own filter and To column:
//   - "Pick one mailbox to see its +tags." stands in the Mailbox filter's menu, under Any, and nowhere else on the list;
//     only where a +tag can be (not in Sent) and while no mailbox is picked.
//   - leaving Sent drops its Delivery filter (?status); a Sent row whose recipients are not known says so.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const search = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location.search as Record<string, string | undefined>;

const openFilters = async () => userEvent.click(await screen.findByRole('button', { name: new RegExp(tableStrings['filters.title']) }, WAIT));
/** In the open Filters, the Mailbox filter's menu: its "Any" choice, which carries the hint. */
async function anyMailbox() {
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${strings['filter.mailbox']}`) }, WAIT));
  return screen.findByRole('menuitemradio', { name: kitStrings['table.filterAny'] }, WAIT);
}

describe('the +tag hint only where a +tag can be', () => {
  it('the Inbox with several mailboxes says to pick one in the Mailbox menu, under Any, and not above the list', async () => {
    expect(strings['filter.tagPickBox']).toBe('Pick one mailbox to see its +tags.');
    await renderPage(page, { path: '/mail?group=0' });
    await screen.findAllByRole('row', undefined, WAIT);
    expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull();
    await openFilters();
    expect(screen.queryByText(strings['filter.tag'])).toBeNull();
    const any = await anyMailbox();
    expect(any).toHaveAccessibleDescription(strings['filter.tagPickBox']);
    expect(screen.getAllByText(strings['filter.tagPickBox'])).toHaveLength(1);
  });

  it('one mailbox picked: Tag is offered and Any says nothing more', async () => {
    await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}` });
    await screen.findAllByRole('row', undefined, WAIT);
    await openFilters();
    expect(await screen.findByText(strings['filter.tag'], undefined, WAIT)).toBeInTheDocument();
    expect(await anyMailbox()).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull();
  });

  it('Sent never says it: no mail arrives there by a +tag', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    await screen.findAllByRole('row', undefined, WAIT);
    await openFilters();
    expect(await anyMailbox()).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull();
  });
});

describe('Sent\'s Delivery filter and unknown recipients', () => {
  it('another folder drops ?status', async () => {
    const r = await renderPage(page, { path: '/mail?box=sent&status=bounced' });
    await screen.findAllByRole('row', undefined, WAIT);
    expect(search(r).status).toBe('bounced');
    await userEvent.click(screen.getByRole('tab', { name: new RegExp(strings['box.inbox']) }));
    await waitFor(() => expect(search(r).box).toBeUndefined(), WAIT);
    await waitFor(() => expect(search(r).status).toBeUndefined(), WAIT);
  });

  it('a Sent email whose recipients are not known (m0045) says so in its row', async () => {
    await renderPage(page, { path: '/mail?box=sent' });
    expect((await screen.findAllByText((text) => text.startsWith(strings['list.toUnknown']), undefined, WAIT)).length).toBeGreaterThan(0);
  });
});
