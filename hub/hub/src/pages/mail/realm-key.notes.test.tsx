// A key pinned to one realm cannot switch to All realms, so nothing tells it to: Block in the reader says what the key
// allows, and Senders names the mailbox its rules are for without "Show all realms".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import type * as Core from '@core';
import { MB_MAIN, world } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const REALM = fixtureWorld.realms[0]!.id;
const WAIT = { timeout: 8000 };
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useRealms: () => ({ selected: REALM, pinned: REALM, rows: null }) };
});
afterEach(() => cleanup());
const shell = { realms: [], realmId: REALM, computers: [] };

describe('a key pinned to one realm', () => {
  it('Block is off with what the key allows, never "switch to All realms"', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, shell, rules: world({ realmLimited: true }) });
    await screen.findAllByRole('button', { name: strings['reader.forward'] }, WAIT);
    const heads = [...document.querySelectorAll('header')].filter((h) => within(h as HTMLElement).queryAllByRole('button', { name: /more|actions|⋯/i }).length > 0);
    await user.click(within(heads.at(-1) as HTMLElement).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    const item = await screen.findByRole('menuitem', { name: new RegExp(strings['reader.blockSender']) }, WAIT);
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription(strings['tok.realm']);
  });

  it('Senders names the mailbox without telling it to show all realms', async () => {
    await renderPage(page, { path: '/mail/senders', shell, rules: world({ realmLimited: true }) });
    const [before] = strings['senders.mailboxNoteOnly'].split('{{address}}') as [string];
    await waitFor(() => expect(document.getElementById('mail-senders')?.textContent ?? '').toContain(before), WAIT);
    expect(document.body.textContent ?? '').not.toContain('Show all realms to see the rules');
  });
});
