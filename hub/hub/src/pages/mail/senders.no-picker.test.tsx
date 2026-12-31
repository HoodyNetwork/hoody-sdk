// Senders: with no mailbox to pick, the list has no empty Mailbox picker (and so no
// search and count toolbar) above "Create a mailbox first.", and All realms says nothing of account-wide rules there; a
// realm view names the one mailbox and the one step to every mailbox's rules (the Show all realms beside it).
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { fixtureWorld } from '@core';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const REALM_VIEW = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [] };

describe('Senders with no mailbox to pick', () => {
  for (const view of ['all realms', 'one realm'] as const)
  for (const list of ['', '?list=optout'] as const) {
    it(`no empty Mailbox picker or search above the empty state (${view}, ${list || 'block'})`, async () => {
      await renderPage(page, { state: 'empty', path: `/mail/senders${list}`, ...(view === 'one realm' ? { shell: REALM_VIEW } : {}) });
      await screen.findAllByText(strings['compose.noBoxYet'], undefined, WAIT);
      await waitFor(() => expect(document.querySelector('[data-skeleton]')).toBeNull(), WAIT);
      expect(screen.queryByRole('button', { name: new RegExp(`^${strings['filter.mailbox']}`, 'i') })).toBeNull();
      expect(screen.queryByRole('searchbox')).toBeNull();
      cleanup();
    });
  }

  it('All realms with no mailbox: no "rules for every mailbox" line above "Create a mailbox first."', async () => {
    await renderPage(page, { state: 'empty', path: '/mail/senders' });
    await screen.findAllByText(strings['compose.noBoxYet'], undefined, WAIT);
    expect(screen.queryByText(strings['senders.accountNote'])).toBeNull();
    cleanup();
  });
});

describe('a realm view names the one step to every mailbox\'s rules', () => {
  it('the note points at Show all realms, never "open All realms and pick All mailboxes"', async () => {
    await renderPage(page, { path: '/mail/senders', shell: { ...REALM_VIEW, setRealm: () => undefined } });
    await waitFor(() => expect(document.body.textContent ?? '').toContain(strings['senders.hereNote']), WAIT);
    expect(strings['senders.hereNote']).toContain('Show all realms');
    expect(document.body.textContent ?? '').not.toContain('pick All mailboxes');
    cleanup();
  });
});
