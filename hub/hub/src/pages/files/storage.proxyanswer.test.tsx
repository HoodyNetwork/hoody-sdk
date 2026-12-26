// Files and its Storage tab when the proxy in front of a computer answers in its place. Access settings that keep the Hub
// out are never the end of the person's sign-in, and a computer that is off is never a program that failed: each is said
// as it is, with the link to where it is changed.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import states from '@kit/states/strings.en.json';
import page from './page';

const T = { timeout: 8000 };
const STORAGE = '/files?a=atlas.00a1&tab=storage';
const FOLDER = '/files?a=atlas.00a1&ap=/home/ada';

const notSaid = () => {
  for (const wrong of [states['err.signedOut'], states['err.server'], states['err.noAnswer']]) expect(screen.queryByText(wrong)).toBeNull();
};

describe('the proxy answers in the computer\'s place', () => {
  it('Storage: the access settings ask for a password: says so, offers Sign in, and leads to its permissions', async () => {
    await renderPage(page, { path: STORAGE, state: 'proxyLocked' });
    expect((await screen.findAllByText(states['err.computerLogin'], undefined, T)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: states['state.signIn'] }).length).toBeGreaterThan(0);
    const way = screen.getAllByRole('link', { name: states['computer.openAccess'] })[0]!;
    expect(way.getAttribute('href')).toMatch(/\/computers\?sel=computer\.[0-9a-f]{12}&tab=permissions$/);
    notSaid();
  });

  it('Storage: the computer is off: says so, and leads to it', async () => {
    await renderPage(page, { path: STORAGE, state: 'proxyStopped' });
    expect((await screen.findAllByText(states['err.computerStopped'], undefined, T)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: states['computer.open'] })[0]!.getAttribute('href')).toMatch(/\/computers\?sel=computer\.[0-9a-f]{12}$/);
    notSaid();
  });

  it('a folder of a computer that is off: says so, and leads to it', async () => {
    await renderPage(page, { path: FOLDER, state: 'proxyStopped' });
    expect((await screen.findAllByText(states['err.computerStopped'], undefined, T)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: states['computer.open'] }).length).toBeGreaterThan(0);
    notSaid();
  });
});
