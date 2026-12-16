// The mail list: Archive's bulk bar moves mail back to the Inbox; the search says it looks in the
// open folder, and finding nothing names it; Sent rows carry their delivery; a paused account says
// so with a way to support, and reply-only sending says the rail's words.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, reply } from '@core';
import tableStrings from '@kit/data/DataTable.strings.en.json';
import { MB_MAIN, usageItems } from './fixtures';
import { dataOf, parseMessage } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());
const msg = async (mb: string, mid: string) => parseMessage(dataOf(await api(routes.message, { params: { id: mb, mid } })));
const NOW = Math.floor(Date.now() / 1000);
const usageRule = (mode: string) => reply(routes.usage, () => answers.ok({
  tier: 'paid', resets_at: NOW + 3600, items: usageItems({ mode }), sending: { mode, state: 'ok', external_available: true },
  forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [],
}));

describe('Archive leads back to the Inbox', () => {
  it('the bulk bar in Archive moves the picked email to the Inbox', async () => {
    const user = userEvent.setup();
    const r = await renderPage(page, { path: '/mail' });
    await screen.findAllByRole('row', undefined, WAIT);
    await api(routes.messageSet, { params: { id: MB_MAIN, mid: 'm0001' }, body: { folder: 'archive' } as never });
    await act(async () => { await r.router.navigate({ href: '/mail?group=0&box=archive' } as never); });
    await user.click(await screen.findByRole('button', { name: tableStrings['select.start'] }, WAIT));
    const rowBoxes = () => screen.queryAllByRole('checkbox').filter((c) => c.closest('tr[data-row-id]') !== null);
    await waitFor(() => expect(rowBoxes().length).toBeGreaterThan(0), WAIT);
    await user.click(rowBoxes()[0]!);
    await user.click(await screen.findByRole('button', { name: strings['bulk.inbox'] }, WAIT));
    await waitFor(async () => expect((await msg(MB_MAIN, 'm0001'))?.folder).toBe('inbox'), WAIT);
  });
});

describe('search in the open folder', () => {
  it('the box says which folder it searches, and no match names the folder', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail?box=spam' });
    expect(await screen.findByPlaceholderText(strings['search.inFolder'].replace('{{folder}}', strings['box.spam']), undefined, WAIT)).toBeInTheDocument();
    cleanup();
    await renderPage(page, { path: '/mail' });
    const box = await screen.findByPlaceholderText(strings['search.inFolder'].replace('{{folder}}', strings['box.inbox']), undefined, WAIT);
    await user.type(box, 'zzzz-nothing');
    expect(await screen.findByText(strings['list.noMatchIn'].replace('{{folder}}', strings['box.inbox']), undefined, WAIT)).toBeInTheDocument();
  });
});

describe('Sent shows each email\'s delivery', () => {
  it('a sent email\'s row carries its delivery state', async () => {
    // sendAiQuota: the first Sent email's send (m0012) was blocked.
    await renderPage(page, { state: 'sendAiQuota', path: '/mail?box=sent' });
    const row = await waitFor(() => {
      const found = screen.getAllByRole('row').find((r) => within(r).queryByText(strings['send.state.blocked']) !== null);
      expect(found).toBeDefined();
      return found!;
    }, WAIT);
    expect(row).toBeInTheDocument();
  });
});

describe('a paused account', () => {
  it('the band names the pause and leads to support; no selecting (every bulk action would be off)', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail' });
    expect((await screen.findAllByText(strings['account.stopped.frozen'], undefined, WAIT)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: strings['sus.ask'] }).length).toBeGreaterThan(0);
    await screen.findAllByRole('row', undefined, WAIT);
    expect(screen.queryByRole('checkbox', { name: /select all rows/i })).toBeNull();
  });

  it('reply-only sending: every Compose says "reply to email you received"', async () => {
    await renderPage(page, { path: '/mail', rules: [usageRule('reply_only')] });
    await screen.findAllByRole('row', undefined, WAIT);
    const composes = await screen.findAllByRole('button', { name: strings['compose'] }, WAIT);
    await waitFor(() => expect(composes.every((b) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled'))).toBe(true), WAIT);
    // Each Compose in sight says the rail's words (the narrow page's header Compose: ux1core.narrow.test.tsx).
    for (const b of composes) await waitFor(() => expect(b).toHaveAccessibleDescription(strings['compose.replyOnly']), WAIT);
  });
});
