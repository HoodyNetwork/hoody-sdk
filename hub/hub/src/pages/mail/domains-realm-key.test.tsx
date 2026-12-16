// Domains on a key pinned to one realm: Add domain is off there, and the list says why at rest (a phone
// or the terminal has no hover for the button's reason).
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { fixtureWorld } from '@core';
import type * as Core from '@core';
import page from './page';
import strings from './strings.en.json';

const REALM = fixtureWorld.realms[0]!.id;

vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useRealms: () => ({ selected: REALM, pinned: REALM, rows: null }) };
});

describe('Domains on a key for one realm', () => {
  it('says why Add domain is off', async () => {
    await renderPage(page, { state: 'realmKeyAnswers', path: '/mail/domains' });
    await waitFor(() => expect(screen.getAllByRole('status').some((b) => (b.textContent ?? '').includes(strings['tok.realm']))).toBe(true), { timeout: 8000 });
    cleanup();
  });
});
