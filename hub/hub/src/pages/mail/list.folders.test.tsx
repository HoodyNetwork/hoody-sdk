// The mail list: Archive's bulk bar moves mail back to the Inbox; the search says it looks in the
// open folder, and finding nothing names it; Sent rows carry their delivery; a paused account says
// so with a way to support, and reply-only sending says the rail's words.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, api, reply } from '@core';
import { MB_MAIN, usageItems } from './fixtures';
import { WAIT, boxes, go, inBar, lines, listed, noPane, phone } from './list.testkit';
import { dataOf, parseMessage } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => { cleanup(); noPane(); });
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
    await listed();
    await api(routes.messageSet, { params: { id: MB_MAIN, mid: 'm0001' }, body: { folder: 'archive' } as never });
    await go(r, '/mail?group=0&box=archive');
    await waitFor(() => expect(boxes().length).toBeGreaterThan(0), WAIT);
    await user.click(boxes()[0]!);
    await user.click(await inBar(strings['bulk.inbox']));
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
    const box = await screen.findByPlaceholderText(strings['search.allInboxes'], undefined, WAIT);
    await user.type(box, 'zzzz-nothing');
    expect(await screen.findByText(strings['list.noMatchIn'].replace('{{folder}}', strings['box.inbox']), undefined, WAIT)).toBeInTheDocument();
  });
});

describe('Sent shows each email\'s delivery', () => {
  it('a sent email\'s row carries its delivery state', async () => {
    // sendAiQuota: the first Sent email's send (m0012) was blocked.
    await renderPage(page, { state: 'sendAiQuota', path: '/mail?box=sent' });
    const row = await waitFor(() => {
      const found = lines().find((r) => within(r).queryByText(strings['send.state.blocked']) !== null);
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
    await listed();
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
  });

  it('reply-only sending: every Compose says "reply to email you received"', async () => {
    // Beside the page the Hub's menu carries Compose; on a phone the list's head does.
    phone();
    await renderPage(page, { path: '/mail', rules: [usageRule('reply_only')] });
    await listed();
    const composes = await screen.findAllByRole('button', { name: strings['compose'] }, WAIT);
    await waitFor(() => expect(composes.every((b) => b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('disabled'))).toBe(true), WAIT);
    // Each Compose in sight says the rail's words (the narrow page's header Compose: list.phone.test.tsx).
    for (const b of composes) await waitFor(() => expect(b).toHaveAccessibleDescription(strings['compose.replyOnly']), WAIT);
  });
});
