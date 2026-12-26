// Every list that heads its rows with computers says on keyboard focus of a header which server that computer runs on: the
// Bots table, Notes and Scripts here, the chats of all computers in pages/ai/parts/Pane.test.tsx. The names come from the
// shell's list of computers.
import { afterEach, describe, expect, it } from 'vitest';
import { fixtureWorld, localSetting } from '@core';
import type { PageManifest } from '@kit/page';
import type { ShellData } from '@shell/context';
import bots from '../pages/bots/page';
import notes from '../pages/notes/page';
import scripts from '../pages/scripts/page';
import { act, renderPage, screen, userEvent, waitFor } from './testing';

const shell: ShellData = {
  realms: [],
  realmId: 'all',
  // The sample computers, and those of the Bots page's own sample.
  computers: [...fixtureWorld.computers.map((c) => ({ id: c.id, name: String(c.name) })), ...['atlas', 'boreal', 'cinder'].map((name) => ({ id: `c-${name}`, name }))]
    .map((c) => ({ ...c, running: true, lifecycle: 'running' as const, server: { name: `Host of ${c.name}`, city: 'Denver' } })),
};
const names = shell.computers.map((c) => c.name);
/** The headers that name a computer, with that name. */
const headers = () => [...document.querySelectorAll<HTMLElement>('table button[aria-expanded]')].flatMap((el) => {
  const name = names.find((n) => el.textContent?.includes(n));
  return name ? [{ el, name }] : [];
});

const LISTS: readonly { name: string; page: PageManifest; path: string; then?: () => Promise<void> }[] = [
  // The page opens on cards, which are grouped by what needs the person; the list is grouped by computer.
  { name: 'Bots, as a list', page: bots, path: '/bots', then: () => act(async () => void localSetting('hub.v3.table.present.bots').set('list')) },
  { name: 'Notes', page: notes, path: '/notes' },
  { name: 'Scripts', page: scripts, path: '/scripts' },
];
afterEach(() => void localSetting('hub.v3.table.present.bots').set(null));

describe('a list grouped by computer names the server of each header', () => {
  for (const { name, page, path, then } of LISTS) {
    it(name, async () => {
      await renderPage(page, { path, shell });
      await then?.();
      await waitFor(() => expect(headers().length).toBeGreaterThan(0), { timeout: 20_000 });
      // A key first: React Aria shows a tip on focus only while the keyboard is the input in use, and Shift alone does not count.
      await userEvent.keyboard('{F8}');
      for (const { el, name: computer } of headers()) {
        act(() => el.focus());
        await waitFor(() => {
          const tip = screen.getByRole('tooltip');
          expect([...tip.querySelectorAll('bdi')].map((b) => b.textContent)).toEqual([`Host of ${computer}`, 'Denver']);
          expect(el).toHaveAttribute('aria-describedby', tip.id);
        });
      }
    }, 60_000);
  }
});
