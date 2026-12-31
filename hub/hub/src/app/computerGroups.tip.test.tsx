// Every list that heads its rows with computers says on keyboard focus of a header which server that computer runs on: Notes
// and Scripts here (the Bots list is headed by what needs the person: there each row's link to the computer says it), the chats of all computers in pages/ai/parts/Pane.test.tsx. The names come from the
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

const LISTS: readonly { name: string; page: PageManifest; path: string }[] = [
  { name: 'Notes', page: notes, path: '/notes' },
  { name: 'Scripts', page: scripts, path: '/scripts' },
];
afterEach(() => void localSetting('hub.v3.table.present.bots').set(null));

describe('a list grouped by computer names the server of each header', () => {
  for (const { name, page, path } of LISTS) {
    it(name, async () => {
      await renderPage(page, { path, shell });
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

describe('the Bots list, headed by what needs the person', () => {
  it('names the computer in every row, and says its server on the link', async () => {
    await renderPage(bots, { path: '/bots?view=all', shell });
    await act(async () => void localSetting('hub.v3.table.present.bots').set('list'));
    const links = () => [...document.querySelectorAll<HTMLElement>('main table tbody a, table tbody a')].filter((el) => names.includes(el.textContent?.trim() ?? ''));
    await waitFor(() => expect(links().length).toBeGreaterThan(0), { timeout: 20_000 });
    expect(headers()).toEqual([]);
    const said = () => links().map((el) => [el.textContent?.trim(), (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')]);
    const missing = () => said().filter(([name, text]) => !text?.includes('Denver') || !text.includes(`Server: Host of ${name}`));
    await waitFor(() => expect(missing(), JSON.stringify(said())).toEqual([]));
    const rows = [...document.querySelectorAll('table tbody tr')].filter((row) => row.querySelector('button[aria-haspopup]'));
    expect(links().length).toBe(rows.length);
  }, 60_000);
});
