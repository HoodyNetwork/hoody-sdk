// A shared mailbox being deleted: Settings offers Stop sharing in view, and it sends only the project change.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_SHARED, PROJECT_SHARED } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };
const NOW = Math.floor(Date.now() / 1000);

describe('Stop sharing while the mailbox is being deleted', () => {
  it('is a button in the Sharing section and sends only project_id: null', T, async () => {
    const box = {
      id: MB_SHARED, address: 'orders@hoodymail.test', display_name: 'Orders', signature_text: null, state: 'deleting', restore_until: NOW + 7 * 86400, restorable: true, role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
      storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, retention_days: 'none', trash_days: 30, realm_ids: [fixtureWorld.realms[0]!.id], project_id: PROJECT_SHARED, pgp_encrypt_fingerprint: null, revision: 1,
    };
    const bodies: unknown[] = [];
    await renderPage(page, {
      state: 'shared',
      path: `/mail/addresses/${MB_SHARED}?section=sharing`,
      rules: [
        reply(routes.mailbox, () => answers.ok(box)),
        reply(routes.mailboxSet, (r) => { bodies.push(r.body); return answers.ok({ ...box, project_id: null }); }),
      ],
    });
    await screen.findByText(strings['share.deletingNote'], undefined, WAIT);
    await userEvent.click(screen.getByRole('button', { name: strings['share.stop'] }));
    const d = await screen.findByRole('alertdialog', undefined, WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['share.stop'] }));
    await waitFor(() => expect(bodies).toHaveLength(1), WAIT);
    expect(bodies[0]).toEqual({ project_id: null });
    cleanup();
  });
});
