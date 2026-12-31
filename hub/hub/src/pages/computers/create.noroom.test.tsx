// Capacity, no-server and held states each have a single recovery in the drawer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const T = 20000;
/** The form's last line says what will be made ("name · Linux · place · size · project"), once it can be sent. */
const says = (text: string) => text.includes(` · ${strings['create.imageFixed']} · `);
const plate = (d: HTMLElement) => within(d).findByText(says, {}, { timeout: T });
const noPlate = (d: HTMLElement) => expect(within(d).queryByText(says)).toBeNull();
const go = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.go'] });
const off = (el: HTMLElement) => el.matches(':disabled, [aria-disabled="true"]');

async function open(state: string, path = '/computers') {
  await renderPage(page, { path, state });
  if (!path.includes('get=')) await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: T }))[0] as HTMLElement);
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
}

describe('Get a computer: a server is missing', () => {
  it('one server full: the form picks one with room, stays ready, and the Server row offers more room', async () => {
    const d = await open('slotsFull');
    await within(d).findByRole('link', { name: new RegExp(strings['srv.upgrade']) }, { timeout: T });
    expect(await plate(d)).toBeInTheDocument();
    expect(off(go(d))).toBe(false);
  }, 60000);

  it('every server full: the server row says no server has room and points at the more-room offer under Server', async () => {
    const d = await open('createNoRoom');
    const link = await within(d).findByRole('link', { name: new RegExp(strings['srv.upgrade']) }, { timeout: T });
    noPlate(d);
    expect(go(d)).toHaveAccessibleDescription(strings['create.needRoom']);
    expect(d.querySelector('[data-create-row="server"]')).toContainElement(link);
    expect(within(d).getByText(strings['field.noRoom'])).toBeInTheDocument();
    expect(off(go(d))).toBe(true);
  }, 60000);

  it('paused capacity never suggests deleting a computer to free space', async () => {
    const d = await open('createPaused');
    await within(d).findByText(strings['create.noCapacity'], {}, { timeout: T });
    expect(d).not.toHaveTextContent(strings['create.noRoomFix']);
    expect(off(go(d))).toBe(true);
    noPlate(d);
  }, 60000);

  it('no server at all: the server row says so and never asks to pick another', async () => {
    const d = await open('emptyReinstalled', '/computers?get=1');
    await within(d).findByText(strings['create.noServers'], {}, { timeout: T });
    noPlate(d);
    expect(go(d)).toHaveAccessibleDescription(strings['create.needServer']);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.needServer'] }));
    expect(within(d).getByRole('button', { name: strings['create.newServer'] })).toHaveFocus();
    expect(within(d).queryByText(strings['field.noRoom'])).toBeNull();
    expect(off(go(d))).toBe(true);
  }, 60000);
});

describe('Get a computer: a create that may have gone through', () => {
  it('a held request replaces the review with recovery', async () => {
    const d = await open('pendingOps');
    expect(await plate(d)).toBeInTheDocument();
    await userEvent.click(go(d));
    await within(d).findByRole('button', { name: /^Stop tracking/ }, { timeout: T });
    noPlate(d);
    // Said in the window only: the mark keeps the shell's message in the corner away.
    expect(d.querySelector('[data-outcome="pending"]')).not.toBeNull();
  }, 60000);
});
