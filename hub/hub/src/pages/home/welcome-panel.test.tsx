// Vitest: Home's Welcome panel ("What is Hoody?") and what it draws. The panel appears exactly when it did before. Beside its
// words stands one drawing: what Hoody is, whatever computer is shown and also without one, or the computer that is ready
// or starts where the panel came by itself to say so (tour.test.tsx).
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { describe, expect, it, vi } from 'vitest';
import './testWaits';
import { containersRoute } from './data';
import page from './page';
import strings from './strings.en.json';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const panel = () => document.querySelector('[aria-labelledby="home-welcome-lead"]') as HTMLElement | null;
const picture = () => panel()!.querySelector('[data-intro-picture]') as HTMLElement;
/** Home's own picture, cut out; it comes a moment after the page. */
const shot = async () => {
  await waitFor(() => expect(picture().querySelectorAll('img')).toHaveLength(1), { timeout: 5000 });
  expect(picture().querySelector('[data-drawing]')).toBeNull();
  return picture().querySelector('img')!;
};

/** The way back once it is hidden: "What is Hoody?" in the menu of the head. */
const wayBack = async () => {
  await userEvent.click(await waitFor(() => { const b = document.querySelector<HTMLElement>('[data-head-menu] button'); expect(b).not.toBeNull(); return b!; }));
  return screen.findByRole('menuitem', { name: strings['intro.reopen'] });
};

describe('Home: the Welcome panel and its drawing', () => {
  it('one running computer: the eyebrow, the line, Open, the tour, Hide, and one drawing that is a picture only', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('link', { name: strings['intro.tour'] }, { timeout: 10000 });
    const p = panel()!;
    expect(p.textContent).toContain(strings['intro.reopen']);
    expect(screen.getByText(strings['intro.lead'])).toBeTruthy();
    expect(screen.getByRole('button', { name: strings['intro.hideLabel'] })).toBeTruthy();
    expect(p.querySelectorAll('[data-intro-picture]')).toHaveLength(1);
    expect(picture().getAttribute('aria-hidden')).toBe('true');
    expect(await shot()).toHaveAttribute('alt', '');
    expect(picture().textContent).toBe('');
    // A picture: nothing in it takes focus.
    expect(picture().querySelector('a, button, [tabindex]')).toBeNull();
  });

  it('it draws the same thing for one computer, for many and for none', async () => {
    const drawn: string[] = [];
    for (const state of ['newAccount', 'many', 'emptyRealm']) {
      const view = await renderPage(page, { state, path: '/home?intro=1' });
      await screen.findByText(strings['intro.lead'], undefined, { timeout: 10000 });
      drawn.push((await shot()).getAttribute('src')!);
      view.unmount();
    }
    expect(drawn[0]).toBeTruthy();
    expect(new Set(drawn).size).toBe(1);
  });

  it('Hide closes the panel', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    const hide = await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    await userEvent.click(hide);
    await waitFor(() => expect(panel()).toBeNull());
  });

  it('asked for by its address, the panel stands above the ask field and takes nothing away', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    // (The page alone: without the frame nobody tells it the computers, so whether there is a Bot is not known.)
    const ask = await screen.findByRole('textbox', { name: strings['to.hintAny'] });
    expect(panel()!.compareDocumentPosition(ask) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Escape closes the panel that was asked for', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
  });
});

// One computer in the realm, as the list answers it, with its status set by the test.
const W = fixtureWorld;
const personal = W.realms[0]!.id;
const atlas = W.computers.find((c) => c.realm_ids.includes(personal))!;
const one = (status: unknown) => [
  reply(containersRoute, answers.ok({ data: { computers: [{ id: atlas.id, name: atlas.name, status, project_id: atlas.project_id, server_name: atlas.server_name, realm_ids: atlas.realm_ids, created_at: new Date().toISOString(), server: { country: atlas.server.country, city: atlas.server.city } }] } }), { when: (r) => !r.query.include_expired }),
];

describe('Home: the Welcome panel follows the computer', () => {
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
    it(`status ${JSON.stringify(status)}: the header says "${strings[key]}"; with no Start or Resume shown Open is the primary`, async () => {
      await renderPage(page, { state: 'newAccount', path: '/home?intro=1', rules: one(status) });
      const open = await screen.findByRole('link', { name: strings['intro.open'].replace('{{name}}', atlas.name) }, { timeout: 10000 });
      // The header's context line speaks the state (the dot's text).
      expect(screen.getAllByText(strings[key], { exact: false }).length).toBeGreaterThanOrEqual(1);
      expect(open.getAttribute('data-variant')).toBe('primary');
      // One primary on the screen, and it is Open.
      expect(Array.from(document.querySelectorAll('[data-variant="primary"]'))).toEqual([open]);
    });
  }

  it('no computer on the account (setup): the panel shows the drawing under the setup panel, no Open', async () => {
    await renderPage(page, { state: 'invite', realm: 'all', path: '/home?intro=1' });
    await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    await shot();
    expect(screen.queryByRole('link', { name: /^Open/ })).toBeNull();
    // How Hoody fits together still sits under it.
    expect(document.getElementById('home-fits-setup')).not.toBeNull();
    // Hide closes it, and "What is Hoody?" opens it again.
    await userEvent.click(screen.getByRole('button', { name: strings['intro.hideLabel'] }));
    await waitFor(() => expect(panel()).toBeNull());
    await userEvent.click(await wayBack());
    await waitFor(() => expect(panel()).not.toBeNull());
  });
  it('first-run setup without ?intro=1: the panel shows by itself; Hide closes it and "What is Hoody?" stays', async () => {
    // Its own address: "/" and the former /home lead somebody without a server on to the plans.
    await renderPage(page, { state: 'invite', realm: 'all', path: '/overview' });
    await screen.findByRole('button', { name: strings['intro.hideLabel'] }, { timeout: 10000 });
    await shot();
    await userEvent.click(screen.getByRole('button', { name: strings['intro.hideLabel'] }));
    await waitFor(() => expect(panel()).toBeNull());
    expect(await wayBack()).toBeInTheDocument();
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
