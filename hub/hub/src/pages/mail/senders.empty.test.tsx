// Vitest: Senders with no mailbox the person may use (a new account, or a realm view with none)
// must settle on its empty state, not stay on skeleton rows. Cause: with no mailbox in scope and no account-wide scope
// both rule reads are disabled, so `rows` stays undefined, and the kit's DataView treats undefined rows as loading.
// Rendered both without a shell (realm 'all': the account-wide rules are readable) and in one realm's view (the state
// that stayed loading: no account-wide rules there, so nothing at all is read).
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const REALM_VIEW = { realms: [], realmId: '7b00000000000000000000aa', computers: [] };

describe('Senders with no mailbox', () => {
  for (const view of ['all realms', 'one realm'] as const)
  for (const list of ['', '?list=allow', '?list=optout'] as const) {
    it(`settles on an empty state, never endless skeletons (${view}, ${list || 'block'})`, async () => {
      await renderPage(page, { state: 'empty', path: `/mail/senders${list}`, ...(view === 'one realm' ? { shell: REALM_VIEW } : {}) });
      // Skeleton rows are the kit's tbody[data-skeleton]; they must be gone once the reads settle (or never start).
      await waitFor(() => expect(document.querySelector('[data-skeleton]')).toBeNull(), { timeout: 3000 });
      expect(screen.queryByRole('alert')).toBeNull();
      const want = list === '?list=optout' ? strings['empty.optouts.title'] : list === '?list=allow' ? strings['empty.allow.title'] : strings['empty.block.title'];
      expect(await screen.findByText(want)).toBeInTheDocument();
      cleanup();
    });
  }
});
