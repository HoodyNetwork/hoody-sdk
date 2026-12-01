// Vitest: where the terminal's free-server check hand-off lands. The terminal Computers page hands the check off to
// Home in the shown realm; in a named realm (counts that do not sum to 0) a bare /home is the empty-realm view with no
// check, and only /home?setup=1 (links.setup, the address the hand-off carries) opens the setup panel with Start.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

const panel = () => document.querySelector('[data-setup]');

describe('home: the check hand-off from the terminal', () => {
  it('a named realm at /home?setup=1 opens the check, with Start', async () => {
    expect(links.setup).toBe('/home?setup=1');
    await renderPage(page, { state: 'checkRequired', path: links.setup });
    expect(await screen.findByRole('button', { name: strings['setup.check.start'] })).toBeInTheDocument();
    expect(panel()?.getAttribute('data-setup')).toBe('checkRequired');
  });

  it('the same realm at a bare /home is the empty-realm view, with no check (why the hand-off carries setup=1)', async () => {
    await renderPage(page, { state: 'checkRequired', path: links.home });
    // The empty-realm title names the realm ("{{realm}} has no computers yet."): its fixed tail is what is matched.
    const tail = strings['empty.title'].split('{{realm}}')[1]!.trim();
    expect((await screen.findAllByText((text) => text.includes(tail))).length).toBeGreaterThan(0);
    expect(panel()).toBeNull();
    expect(screen.queryByRole('button', { name: strings['setup.check.start'] })).toBeNull();
  });
});
