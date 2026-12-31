// Vitest: where the terminal's free-server check hand-off lands. The terminal Computers page hands the check off to
// the first page in the shown realm, /overview?setup=1 (links.setup, the address the hand-off carries), which leads on to Plans. Whoever
// opens AI & Bots itself reads there that a check is waiting and is led to Plans, whichever realm is shown.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { FIXTURE_REALM } from '@core';
import { pitchStrings } from '../noserver/fixtures.links';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

const panel = () => document.querySelector('[data-setup]');

describe('home: the check hand-off from the terminal', () => {
  it('a named realm at /overview?setup=1 leads on to Plans, where the check starts', async () => {
    expect(links.setup).toBe('/overview?setup=1');
    const { router } = await renderPage(page, { state: 'checkRequired', path: links.setup });
    await waitFor(() => expect(router.state.location.href).toBe('/plans'));
  });

  it('the bare address leads to the check on Plans, and never says that the realm has no computers', async () => {
    await renderPage(page, { state: 'checkRequired', path: links.home, computer: false, shell: { realms: [], realmId: FIXTURE_REALM, computers: [] } });
    const way = await screen.findByRole('link', { name: pitchStrings.check });
    expect(way.getAttribute('href')).toMatch(/\/plans\?setup=1/);
    expect(panel()).toBeNull();
    // The empty-realm title names the realm ("{{realm}} has no computers yet."): its fixed tail is what is matched.
    const tail = strings['empty.title'].split('{{realm}}')[1]!.trim();
    expect(screen.queryAllByText((text) => text.includes(tail))).toHaveLength(0);
  });
});
