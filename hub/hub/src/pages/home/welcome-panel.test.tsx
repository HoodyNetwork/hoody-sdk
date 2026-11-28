// Vitest: Home's Welcome panel ("What is Hoody?") and the computer it shows on the map. The panel appears exactly when
// it did before; what it draws beside the line follows what Home read: no card without a shown computer, the selected
// computer's name, state word and place otherwise, and no pin for a country the map table does not hold.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { describe, expect, it } from 'vitest';
import './testWaits';
import { containersRoute } from './data';
import page from './page';
import strings from './strings.en.json';

const panel = () => document.querySelector('[aria-labelledby="home-welcome-lead"]') as HTMLElement | null;
const stage = () => panel()!.querySelector('[data-intro-stage]') as HTMLElement;

describe('Home: the Welcome panel on the map', () => {
  it('one running computer: the eyebrow, the line, Open, the tour, Hide, and the card with its name, state word and tiles, pinned', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('link', { name: strings['intro.tour'] }, { timeout: 10000 });
    const p = panel()!;
    expect(p.textContent).toContain(strings['intro.reopen']);
    expect(screen.getByText(strings['intro.lead'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['intro.hideLabel'] })).toBeTruthy();
    const s = stage();
    expect(s.textContent).toContain(strings['context.running']);
    for (const id of ['agent', 'terminal', 'desktop', 'files', 'browser'] as const) expect(s.textContent).toContain(strings[`intro.tile.${id}`]);
    expect(s.querySelectorAll('circle').length).toBe(2);
    // A picture: nothing in it takes focus.
    expect(s.querySelector('a, button, [tabindex]')).toBeNull();
  });

  it('several computers: the card is the selected one (the one the header names)', async () => {
    await renderPage(page, { state: 'many', path: '/home?intro=1' });
    await screen.findByRole('link', { name: strings['intro.tour'] }, { timeout: 10000 });
    // The card names one computer, and it is the one the page's header names too.
    const name = stage().querySelector('strong')!.textContent!;
    expect(name.length).toBeGreaterThan(0);
    const outside = Array.from(document.querySelectorAll('header, h1, [data-context-line], nav')).some((el) => el.textContent!.includes(name));
    expect(outside || screen.getAllByText(name).length >= 2).toBe(true);
  });

  it('no shown computer (an empty realm): the panel without the card and the pin', async () => {
    await renderPage(page, { state: 'emptyRealm', path: '/home?intro=1' });
    await screen.findByText(strings['intro.lead']);
    expect(stage().textContent).toBe('');
    expect(stage().querySelectorAll('circle').length).toBe(0);
  });

  it('Hide closes the panel', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    const hide = await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    await userEvent.click(hide);
    await waitFor(() => expect(panel()).toBeNull());
  });
});

// One computer in the realm, as the list answers it, with its status and its server's place set by the test.
const W = fixtureWorld;
const personal = W.realms[0]!.id;
const atlas = W.computers.find((c) => c.realm_ids.includes(personal))!;
const one = (over: { status?: unknown; server?: Record<string, unknown> }) => [
  reply(containersRoute, answers.ok({ data: { computers: [{ id: atlas.id, name: atlas.name, status: over.status ?? 'running', project_id: atlas.project_id, server_name: atlas.server_name, realm_ids: atlas.realm_ids, created_at: new Date().toISOString(), server: over.server ?? { country: atlas.server.country, city: atlas.server.city } }] } }), { when: (r) => !r.query.include_expired }),
];
const pinY = () => stage().querySelector('[data-intro-pin]')?.getAttribute('cy') ?? null;

describe('Home: the Welcome map follows the computer', () => {
  it('draws the reference glyphs: tiles Agent (sparkle), Terminal, Desktop, Files, Browser; ways terminal, desktop, chat', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('link', { name: strings['intro.tour'] }, { timeout: 10000 });
    const s = stage();
    expect([...s.querySelectorAll('[data-intro-tile]')].map((el) => el.getAttribute('data-intro-tile'))).toEqual(['sparkle', 'terminal', 'display', 'files', 'browser']);
    expect([...s.querySelectorAll('[data-intro-way]')].map((el) => el.getAttribute('data-intro-way'))).toEqual(['terminal', 'display', 'message']);
    expect(s.querySelectorAll('[data-intro-mini]')).toHaveLength(1);
    // The land is its own layer (it fades at the edge); the pin and the wires are drawn over it, whole.
    expect(s.querySelectorAll('[data-intro-land] path')).toHaveLength(2);
    expect(s.querySelector('[data-intro-land] [data-intro-pin]')).toBeNull();
  });

  it('the pin is at the server\'s city: Falkenstein and Frankfurt are two places in one country', async () => {
    const first = await renderPage(page, { state: 'newAccount', path: '/home?intro=1', rules: one({ server: { country: 'DE', city: 'Falkenstein' } }) });
    await waitFor(() => expect(pinY()).toBe('92.4'), { timeout: 10000 });
    first.unmount();
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1', rules: one({ server: { country: 'DE', city: 'Frankfurt' } }) });
    await waitFor(() => expect(pinY()).toBe('93.2'), { timeout: 10000 });
  });

  it('a country the map does not hold: the card with its name, no pin', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1', rules: one({ server: { country: 'ZZ', city: 'Nowhere' } }) });
    await waitFor(() => expect(stage().querySelector('[data-intro-mini]')?.textContent).toContain(atlas.name), { timeout: 10000 });
    expect(pinY()).toBeNull();
  });

  it('a running computer: Open is the screen\'s primary', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('link', { name: strings['intro.tour'] }, { timeout: 10000 });
    const open = screen.getByRole('link', { name: strings['intro.open'].replace('{{name}}', atlas.name) });
    expect(open.getAttribute('data-variant')).toBe('primary');
  });

  // Open is the screen's primary unless the Your computer card shows its own primary Start or Resume. This render loads
  // Home alone (no Computers page, so no Your computer card): no Start or Resume on the screen, so Open leads in every
  // state. welcome-panel.spec.ts covers the card's Start (stopped) and Resume (paused) taking the primary.
  for (const [status, key] of [['paused', 'context.paused'], ['stopped', 'context.stopped'], ['failed', 'context.failed'], [['stopped'], 'context.attention'], [{ toString: null }, 'context.attention']] as const) {
    it(`status ${JSON.stringify(status)}: the card and the header say "${strings[key]}"; with no Start or Resume shown Open is the primary`, async () => {
      await renderPage(page, { state: 'newAccount', path: '/home?intro=1', rules: one({ status }) });
      await waitFor(() => expect(stage().querySelector('[data-intro-mini]')?.textContent).toContain(strings[key]), { timeout: 10000 });
      // The header's context line speaks the same word (the dot's text).
      expect(screen.getAllByText(strings[key], { exact: false }).length).toBeGreaterThanOrEqual(2);
      const open = screen.queryByRole('link', { name: strings['intro.open'].replace('{{name}}', atlas.name) });
      expect(open).not.toBeNull();
      expect(open!.getAttribute('data-variant')).toBe('primary');
      // One primary on the screen, and it is Open.
      expect(Array.from(document.querySelectorAll('[data-variant="primary"]'))).toEqual([open]);
    });
  }

  it('no computer on the account (setup): the panel shows map-only under the setup panel, no card, no pin, no Open', async () => {
    await renderPage(page, { state: 'invite', realm: 'all', path: '/home?intro=1' });
    await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    const s = stage();
    expect(s.querySelector('[data-intro-land]')).not.toBeNull();
    expect(s.querySelector('[data-intro-mini]')).toBeNull();
    expect(s.querySelector('[data-intro-pin]')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Open/ })).toBeNull();
    // How Hoody fits together still sits under it.
    expect(document.getElementById('home-fits-setup')).not.toBeNull();
    // Hide closes it, and "What is Hoody?" opens it again.
    await userEvent.click(screen.getByRole('button', { name: strings['intro.hideLabel'] }));
    await waitFor(() => expect(panel()).toBeNull());
    expect(screen.getAllByRole('button', { name: strings['intro.reopen'] }).length).toBeGreaterThan(0);
  });
  it('first-run setup without ?intro=1: the map-only panel shows by itself; Hide closes it and "What is Hoody?" stays', async () => {
    await renderPage(page, { state: 'invite', realm: 'all', path: '/home' });
    await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    const s = stage();
    expect(s.querySelector('[data-intro-land]')).not.toBeNull();
    expect(s.querySelector('[data-intro-mini]')).toBeNull();
    expect(s.querySelector('[data-intro-pin]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['intro.hideLabel'] }));
    await waitFor(() => expect(panel()).toBeNull());
    expect(screen.getAllByRole('button', { name: strings['intro.reopen'] }).length).toBeGreaterThan(0);
  });

  for (const path of ['/home', '/home?intro=1'])
    it(`setup state unread (${path}): the read error alone, no panel and no "What is Hoody?"`, async () => {
      await renderPage(page, { state: 'setupFailed', realm: 'all', path });
      expect(await screen.findByText(strings['setupFailed.title'], undefined, { timeout: 10000 })).toBeInTheDocument();
      expect(panel()).toBeNull();
      expect(screen.queryByRole('button', { name: strings['intro.reopen'] })).toBeNull();
      expect(screen.queryByRole('link', { name: strings['intro.reopen'] })).toBeNull();
    });
});
