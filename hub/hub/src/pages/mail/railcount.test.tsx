// The unread number at Email in the Hub's menu: after Mark all read it is gone at once, without the mailboxes being read
// again.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, fixtureWorld, mailSummaryRoute, reply, WORLD_NOW } from '@core';
import messages from '@kit/data/MessageRows.strings.en.json';
import { MB_MAIN } from './fixtures';
import { menuItem } from './list.testkit';
import useMailNavCount from './navCount';
import page from './page';
import { routes } from './routes';

afterEach(cleanup);
const WAIT = { timeout: 10_000 };
const NOW = Math.floor(Number(new Date(WORLD_NOW)) / 1000);
const st = { read: false };
const unread = () => ({ inbox: st.read ? 0 : 2, held: 0, spam: 0 });
const box = () => ({
  id: MB_MAIN, address: 'ada@hoody.email', display_name: 'Ada', signature_text: '', state: 'active', role: 'owner', unread: unread(),
  storage: { used_bytes: 1000, max_bytes: 2048 * 1024 * 1024, as_of: NOW - 300 }, plus_addressing: true, created_at: NOW - 86400, retention_days: 'none', trash_days: 30,
  realm_ids: [fixtureWorld.realms[0]!.id], project_id: null, pgp_encrypt_fingerprint: null, revision: 1, is_default: true,
});
const ok = (data: unknown) => answers.ok({ statusCode: 200, message: 'OK', data });
const rules = [
  // The fixture server marks them read; this only notes that it did.
  reply(routes.batch, () => ok({}), { when: () => { st.read = true; return false; } }),
  reply(routes.mailboxes, () => ok({ items: [box()], next_cursor: null })),
  reply(mailSummaryRoute, () => ok({ mailboxes: [{ id: MB_MAIN, address: 'ada@hoody.email', unread: unread() }], unread_total: unread().inbox, sending_state: 'ok', forwarding_paused: false, domains_failing: 0 })),
];

/** The page with the menu's own number beside it (navCount.ts, what the Hub's menu shows at Email). */
const beside = {
  ...page,
  load: async () => {
    const { default: View } = await page.load();
    const Both = () => <><output data-testid="menu-count">{useMailNavCount()?.total}</output><View /></>;
    return { default: Both };
  },
};

it('Mark all read takes the number beside Email in the menu away', async () => {
  await renderPage(beside, { path: `/mail?group=0&mb=${MB_MAIN}`, rules });
  await waitFor(() => expect(screen.getByTestId('menu-count')).toHaveTextContent(/^2$/), WAIT);
  await userEvent.click(await menuItem(messages['messages.markAll'].replace('{{n}}', '2')));
  await waitFor(() => expect(st.read).toBe(true), WAIT);
  await waitFor(() => expect(screen.getByTestId('menu-count')).toHaveTextContent(/^0$/), WAIT);
});
