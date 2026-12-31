// Where an SSH key is asked for, one line says SSH is optional, with a way to the terminal and to the agent of that computer.
// A way that can't work is not there. (The Ports tab has no SSH key row: the key is set from Access or the ⋯ menu's window.)
import { within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { capture, fixtureWorld } from '@core';
import { setAskForFixtures, useAskDock } from '@kit';
import { SshTip, type SshTipComputer } from './parts/ssh/SshTip';
import tip from './parts/ssh/SshTip.strings.en.json';
import page from './page';
import { openKeyWindow, openSshSection } from './ssh.testing';
import strings from './strings.en.json';

const C: SshTipComputer = { id: '650000000000000000000abc', project_id: '640000000000000000000001', name: 'atlas', server_name: 'ash-1', status: 'running' };
let dockOpen = false;
function Dock() {
  dockOpen = useAskDock().isOpen;
  return null;
}
const show = (props: Parameters<typeof SshTip>[0], realm?: string) => renderPage({ ...page, load: () => Promise.resolve({ default: () => <><SshTip {...props} /><Dock /></> }) }, { path: '/computers', ...(realm ? { shell: { realms: [], realmId: realm, computers: [] } } : {}) });

afterEach(() => { act(() => setAskForFixtures(false)); });

describe('computers: SSH is optional', () => {
  it('Access and the window each say it once, and the window nothing about an empty field', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2&tab=connect' });
    const section = await openSshSection();
    expect(within(section).getAllByText(tip.tip)).toHaveLength(1);
    await userEvent.click(within(section).getByRole('button', { name: new RegExp(strings['ssh.fact.key']) }));
    expect(await screen.findByText(new RegExp(`^${tip.own}`))).not.toHaveTextContent(/needs no key/);
    await userEvent.keyboard('{Escape}');
    const d = await openKeyWindow('borealis');
    expect(within(d).getAllByText(tip.tip)).toHaveLength(1);
    expect(within(d).getByText(tip.own)).toBeInTheDocument();
    expect(within(d).queryByText(/needs no key/)).toBeNull();
    expect(within(d).queryByText(strings['sshd.needKey'])).toBeNull();
  }, 40000);

  it('a running computer has both ways, and each opens that computer', async () => {
    act(() => setAskForFixtures(true));
    const onLeave = vi.fn();
    await show({ c: C, onLeave });
    expect((await screen.findByRole('link', { name: tip.terminal })).getAttribute('href')).toMatch(/\/board\/open\/atlas\.0abc\/terminal-1$/);
    await userEvent.click(screen.getByRole('button', { name: tip.ask }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(capture().target?.container.id).toBe(C.id);
    await waitFor(() => expect(dockOpen).toBe(true));
  });

  it('a key in the box: the ways are away until it is saved or gone', async () => {
    await show({ c: C, hold: true });
    expect((await screen.findByText(tip.terminal)).parentElement).toHaveAttribute('data-hold');
  });

  it.each([
    ['stopped', { ...C, status: 'stopped' }],
    ['expired', { ...C, server_expired: true }],
    ['not known', undefined],
    ['of another realm', { ...C, realm_ids: ['990000000000000000000099'] }, fixtureWorld.realms[0]!.id],
  ])('%s: the words without a way', async (_, c, realm?: string) => {
    act(() => setAskForFixtures(true));
    await show({ c }, realm);
    expect(await screen.findByText(tip.tip)).toBeInTheDocument();
    expect(screen.queryByText(tip.terminal)).toBeNull();
    expect(screen.queryByText(tip.ask)).toBeNull();
  });

  it('without the Hoody Kit there is no tip: SSH is the way in', async () => {
    await show({ c: { ...C, hoody_kit: false } });
    expect(screen.queryByText(tip.tip)).toBeNull();
  });
});
