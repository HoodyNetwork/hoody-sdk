// The "..." of a server, asked by a row that knows only its host name and a computer on it: the entries are that server's own.
import { renderPage, screen, waitFor } from '@app/testing';
import { act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { accountContainersRoute, answers, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { quick } from '@kit/quick/ask';
import page from '../page';

const on = (name: string) => fixtureWorld.computers.find((c) => c.server_id === fixtureWorld.servers.find((s) => s.display_name === name)?.id)?.id;
const ask = async (name: string, holds: string | undefined, rules: readonly FixtureRule[] = []) => {
  const view = await renderPage(page, { state: 'world', path: '/billing?view=plans', rules: [...rules] });
  act(() => quick.openMenu({ at: document.body, name, of: { kind: 'server', id: 'a-host-name', holds } }));
  return { ...view, menu: await screen.findByRole('menu', undefined, { timeout: 15_000 }) };
};
const names = (menu: HTMLElement) => within(menu).getAllByRole('menuitem').map((x) => x.textContent ?? '');

afterEach(() => act(() => quick.clear()));

describe('the menu of a server', () => {
  it('is found by a computer on it: its urgent step first, its page and its payment', async () => {
    const { menu } = await ask('Bright Lynx', on('Bright Lynx'));
    await waitFor(() => expect(names(menu)[0]).toMatch(/auto-renew/), { timeout: 15_000 });
    expect(names(menu)).toEqual(expect.arrayContaining(['Server page']));
    // The line it waited with is gone (an open menu keeps every line its next list shares an entry with).
    expect(names(menu)).not.toContain('Reading this server');
  });

  it('its Copy list has the technical name and the id of the server', async () => {
    // Billing's sample leaves out the technical name that each row of the API has.
    const rows = reply(accountContainersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map(({ id, name, status, server_id, server_name }) => ({ id, name, status, server_id, server_name })) } }));
    const { menu } = await ask('Bright Lynx', on('Bright Lynx'), [rows]);
    await userEvent.click(await within(menu).findByRole('menuitem', { name: 'Copy' }, { timeout: 15_000 }));
    const host = fixtureWorld.servers.find((s) => s.display_name === 'Bright Lynx')!.name;
    // The name comes with the computers on it, a read of its own: it may join the open list a moment later.
    expect(await screen.findByRole('menuitem', { name: /^Copy Server name/ }, { timeout: 15_000 })).toHaveTextContent(host);
    expect(screen.getByRole('menuitem', { name: /^Copy Server ID/ })).toBeInTheDocument();
  });

  it('a new computer goes to that server and no other', async () => {
    // Billing's sample puts cedar on Calm Falcon, the one server of a plan with room.
    const { router } = await ask('Calm Falcon', fixtureWorld.computers.find((c) => c.name === 'cedar')?.id);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'New computer here' }));
    await waitFor(() => expect(router.state.location.href).toContain('server=5e0000000000000000000021'));
  });

  // Two servers of one account on one host: Bright Lynx has to be paid and stands first in Billing, Swift Otter is fine.
  const HOST = 'a-host-name';
  const lynx = on('Bright Lynx')!, otter = on('Swift Otter')!;
  const oneHost = reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.filter((c) => c.id === lynx || c.id === otter).map((c) => ({ ...c, server_name: HOST })) } }));
  const wrong = (menu: HTMLElement) => names(menu).filter((x) => /auto-renew/.test(x));

  it.each([
    ['is in', []],
    ['is still being read', [reply(accountContainersRoute, () => answers.slow({ data: { computers: [] } }, 60_000))]],
    ['could not be read', [reply(accountContainersRoute, () => answers.refused(500, 'SERVER_ERROR'))]],
  ])('of two servers on one host it is the one the computer stands on, when the list of computers %s', async (_, more) => {
    const { menu } = await ask('Swift Otter', otter, [...more, oneHost]);
    await waitFor(() => expect(names(menu)).toContain('Extend it'), { timeout: 15_000 });
    expect(wrong(menu)).toEqual([]);
  });

  it('two servers on one host and a computer that is on neither, or none: no server is guessed', async () => {
    for (const holds of ['c0ffee', undefined]) {
      const { menu, unmount } = await ask('Swift Otter', holds, [oneHost]);
      await waitFor(() => expect(names(menu)).toEqual(['Server page', 'It is not in your list of servers']), { timeout: 15_000 });
      act(() => quick.clear());
      unmount();
    }
  });

  it('one that is not of this account says so, and its page can still be opened', async () => {
    const { menu } = await ask('Far Away', 'c0ffee');
    await waitFor(() => expect(names(menu)).toEqual(['Server page', 'It is not in your list of servers']));
  });
});
