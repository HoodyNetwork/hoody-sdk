// The mail list's +tag hint and Sent's own filter and To column:
//   - "Pick one mailbox under Filters to see its +tags." only where a +tag can be (not in Sent).
//   - leaving Sent drops its Delivery filter (?status); a Sent row whose recipients are not known says so.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const search = (r: Awaited<ReturnType<typeof renderPage>>) => r.router.state.location.search as Record<string, string | undefined>;

describe('the +tag hint only where a +tag can be', () => {
  it('the Inbox with several mailboxes says where to pick one; Sent does not', async () => {
    expect(strings['filter.tagPickBox']).toBe('Pick one mailbox under Filters to see its +tags.');
    await renderPage(page, { path: '/mail?group=0' });
    expect(await screen.findByText(strings['filter.tagPickBox'], undefined, WAIT)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(tableStrings['filters.title']) }, WAIT));
    expect(screen.queryByText(strings['filter.tag'])).toBeNull();
    cleanup();
    await renderPage(page, { path: `/mail?group=0&mb=${MB_MAIN}` });
    await screen.findAllByRole('row', undefined, WAIT);
    expect(screen.queryByText(strings['filter.tagPickBox'])).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(tableStrings['filters.title']) }, WAIT));
    expect(await screen.findByText(strings['filter.tag'], undefined, WAIT)).toBeInTheDocument();
    cleanup();
    await renderPage(page, { path: '/mail?box=sent' });
    await screen.findAllByRole('row', undefined, WAIT);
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
