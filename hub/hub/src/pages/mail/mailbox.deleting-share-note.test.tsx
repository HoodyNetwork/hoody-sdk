// A shared mailbox being deleted: the note says its people can't use it meanwhile and get it back on a restore, and the
// note and Stop sharing stand while the project's people are still loading or could not be read.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, fixtureWorld, reply, type FixtureAnswer } from '@core';
import { MB_SHARED, PROJECT_SHARED } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };
const NOW = Math.floor(Date.now() / 1000);
const box = {
  id: MB_SHARED, address: 'orders@hoodymail.test', display_name: 'Orders', signature_text: null, state: 'deleting', restore_until: NOW + 7 * 86400, restorable: true, role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
  storage: { used_bytes: 1_000, max_bytes: 1024 * 1024 * 1024, as_of: null }, plus_addressing: true, created_at: 1_700_000_000, retention_days: 'none', trash_days: 30, realm_ids: [fixtureWorld.realms[0]!.id], project_id: PROJECT_SHARED, pgp_encrypt_fingerprint: null, revision: 1,
};
const PATH = `/mail/addresses/${MB_SHARED}?section=sharing`;

afterEach(() => cleanup());

describe('a shared mailbox being deleted', () => {
  it('the note says its people lose it meanwhile and get it back on a restore', () => {
    const note = strings['share.deletingNote'];
    expect(note).not.toMatch(/keep access/i);
    expect(note).toMatch(/restore/i);
  });

  it('shows the note and Stop sharing while the people are still loading', T, async () => {
    let asked = false;
    await renderPage(page, {
      state: 'shared',
      path: PATH,
      rules: [
        reply(routes.mailbox, () => answers.ok(box)),
        reply(routes.members, () => { asked = true; return new Promise<FixtureAnswer>(() => undefined); }),
      ],
    });
    await waitFor(() => expect(asked).toBe(true), WAIT);
    await screen.findByText(strings['share.deletingNote'], undefined, WAIT);
    expect(screen.getByRole('button', { name: strings['share.stop'] })).toBeInTheDocument();
  });

  it('shows the note and Stop sharing when the people could not be read', T, async () => {
    await renderPage(page, {
      state: 'shared',
      path: PATH,
      rules: [
        reply(routes.mailbox, () => answers.ok(box)),
        reply(routes.members, () => answers.refused(500, 'SERVER_ERROR')),
      ],
    });
    await screen.findByText(strings['share.deletingNote'], undefined, WAIT);
    expect(screen.getByRole('button', { name: strings['share.stop'] })).toBeInTheDocument();
  });
});
