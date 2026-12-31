// Vitest: SSH of an opened computer, in the browser under Access. Without a key: the word "No key yet" and the button that sets
// one, which opens the same window as the menu's "SSH key…"; no command that would be refused. With one: the ready command with its
// copy sign, the key, Replace, and "Manage key" on the Keys page. Who may not change a key gets no button and reads who can.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import { interpolate } from '@kit';
import { selOf } from './logic';
import { openedPlace } from './opened.testing';
import page from './page';
import access from './parts/inside/access/strings.en.json';
import strings from './strings.en.json';

const SLOW = { timeout: 30000 };
/** Access of the computer, with its SSH row opened: what the row said closed, the way it opened on, and the part under it, on the key. */
async function ssh(sel: string, may = true) {
  const r = await renderPage(page, { ...(may ? {} : { state: 'noRealmLimited', realm: 'all' as const }), path: `/computers?sel=${sel}&tab=access` });
  const row = await screen.findByRole('button', { name: new RegExp(`^${access['row.ssh']}`), expanded: false }, SLOW);
  const said = row.textContent;
  await userEvent.click(row);
  await waitFor(() => expect(row).toHaveAttribute('aria-expanded', 'true'));
  const part = document.getElementById(row.getAttribute('aria-controls')!)!;
  const way = ['Hoody CLI', strings['ssh.fact.key'], strings['ssh.gateway.title']].filter((name) => within(part).queryByRole('radio', { name, checked: true }));
  await userEvent.click(within(part).getByRole('radio', { name: strings['ssh.fact.key'] }));
  return { r, row, said, way, part };
}
const button = (part: HTMLElement, name: string) => within(part).queryByRole('button', { name });

describe('computers: SSH of an opened computer', () => {
  it('no key: the closed row says so, it opens on the CLI, and the button opens the SSH key window', async () => {
    const { row, said, way, part } = await ssh('borealis.00b2');
    expect(said).toContain(access['ssh.none']);
    expect(row).not.toHaveTextContent(access['ssh.none']);
    expect(way).toEqual(['Hoody CLI']);
    expect(part).toHaveTextContent(strings['ssh.none']);
    expect(part).not.toHaveTextContent(/ssh borealis\.ssh/);
    await userEvent.click(button(part, strings['ssh.key.set'])!);
    expect(await screen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'borealis' }) }, SLOW)).toBeInTheDocument();
  }, 60000);

  it('a key: the ready command to copy, Replace, and "Manage key" opens this computer on the Keys page', async () => {
    const { r, said, way, part } = await ssh('atlas.00a1');
    expect(said).toContain(access['ssh.key']);
    expect(way).toEqual([strings['ssh.fact.key']]);
    expect(part).toHaveTextContent('ssh atlas.ssh.cloud.example');
    expect(button(part, strings['ssh.key.replace'])).toBeInTheDocument();
    await userEvent.click(button(part, access['ssh.more'])!);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['ssh.key.manage'] }, SLOW));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/keys/ssh'));
    expect(new URLSearchParams(r.router.state.location.searchStr).get('computer')).toBe(selOf(fixtureWorld.computers.find((c) => c.name === 'atlas')!));
  }, 60000);

  it('a sign-in that may not change keys, no key set: no button, and it says who can', async () => {
    const { part } = await ssh('borealis.00b2', false);
    expect(part).toHaveTextContent(interpolate(strings['ssh.none.owner'], { name: 'borealis' }));
    expect(button(part, strings['ssh.key.set'])).toBeNull();
  }, 60000);

  it('a sign-in that may not change keys, a key set: the command, and no way to Keys or to a new key', async () => {
    const { part } = await ssh('atlas.00a1', false);
    expect(part).toHaveTextContent('ssh atlas.ssh.cloud.example');
    expect(part).toHaveTextContent(interpolate(strings['ssh.key.owner'], { name: 'atlas' }));
    expect(button(part, strings['ssh.key.replace'])).toBeNull();
    expect(button(part, access['ssh.more'])).toBeNull();
  }, 60000);

  it('the head says the address beside the name on the Overview too, to copy', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    expect(await screen.findByRole('button', { name: interpolate(strings['copy.what'], { what: strings['ov.sshAddress'] }) }, SLOW)).toBeInTheDocument();
    expect(openedPlace()).toBeInTheDocument();
  }, 60000);
});
