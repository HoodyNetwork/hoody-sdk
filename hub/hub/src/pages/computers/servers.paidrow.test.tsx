// By server: a paid plan says what every server says (where it is, its size, its room and until when it is paid), also with
// no computer on it, in Cards and in List; and an account whose one server is a paid plan never reads that there is nothing.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import all from './parts/inside/all/strings.en.json';
import strings from './strings.en.json';

const T = { timeout: 20000 };
// Longer than any one wait above it: a server that never shows fails on that wait, by name, not on the test's own limit.
const LIMIT = 45000;
/** The server's name is the way to its window. */
const server = () => screen.findByRole('link', { name: 'Bright Lynx' }, T);

describe('By server: a paid plan is a server like any other', () => {
  it.each(['Cards', 'List'])('%s: the place, the size, the room and the date, with no computer on it yet', async (form) => {
    await renderPage(page, { state: 'paidOnly', path: '/computers/servers' });
    await userEvent.click(await screen.findByRole('radio', { name: form }, T));
    expect(await server()).toBeInTheDocument();
    expect(screen.getByText('Frankfurt')).toBeInTheDocument();
    // Without a computer both forms draw the server's own sheet: a label and a figure to each line.
    for (const part of ['4 vCPU', '8 GB', '80 GB', all['plate.paidUntil']]) expect(screen.getByText(part)).toBeInTheDocument();
    // Its room, from its own read.
    expect(await screen.findByText(all['free.left_other'].replace('{{count}}', '8'), undefined, T)).toBeInTheDocument();
    expect(screen.queryByText('Nothing here yet')).toBeNull();
  }, LIMIT);

  it.each([['paidOnlySettingUp', 'a plan being set up'], ['paidOnlyUnplaced', 'a plan just bought that names no server yet']])('%s: %s shows its state, no made-up room, and no offer of another server', async (state) => {
    await renderPage(page, { state, path: '/computers/servers' });
    expect(await screen.findByText('Frankfurt', undefined, T)).toBeInTheDocument();
    // On its sheet, and in the place of the computer it cannot take yet.
    expect(screen.getAllByText(strings['sub.stProvisioning'])).not.toHaveLength(0);
    await waitFor(() => expect(screen.queryByText(/places? free$/)).toBeNull());
    expect(screen.queryByText(all['server.add'])).toBeNull();
    expect(screen.queryByText(strings['srv.empty'])).toBeNull();
  }, LIMIT);
});
