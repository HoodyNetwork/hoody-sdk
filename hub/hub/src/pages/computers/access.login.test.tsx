// Vitest: the login this device keeps for a computer's programs has its row on Access, and only while one is asked for or kept.
// What the row can do (Sign in, Change, Forget) is parts/LoginRow.test.tsx.
import { fixtureWorld, loginWanted } from '@core';
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import access from './parts/inside/access/strings.en.json';
import row from './parts/LoginRow.strings.en.json';

const SLOW = { timeout: 30000 };
const path = '/computers?sel=atlas.00a1&tab=access';

describe('Access: the login on this device', () => {
  // First: once its programs have asked for a login, that stays known in this tab, so in this file too.
  it('none asked for and none kept: no row', async () => {
    await renderPage(page, { path });
    await findOpenedPlace(SLOW);
    await screen.findByRole('button', { name: new RegExp(`^${access['row.ssh']}`), expanded: false }, SLOW);
    expect(loginWanted(fixtureWorld.current.id)).toBeNull();
    expect(screen.queryByText(row['login.name'])).toBeNull();
  }, 60000);

  it('its programs ask for one: the row says so, with Sign in', async () => {
    // Its programs are read on Programs & addresses, and refuse; Access itself reads none of them.
    const r = await renderPage(page, { state: 'login', path: '/computers?sel=atlas.00a1&tab=programs' });
    await waitFor(() => expect(loginWanted(fixtureWorld.current.id)).not.toBeNull(), SLOW);
    await act(async () => { r.router.history.push(path); });
    expect(await screen.findByText(row['login.wanted'], {}, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: access.login })).toBeInTheDocument();
  }, 60000);
});
