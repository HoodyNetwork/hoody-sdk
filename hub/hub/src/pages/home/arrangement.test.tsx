// Vitest: Home drawn under a theme's arrangement. The theme's blocks in its order, the cards it leaves out
// gone from the page but listed in Customize (and shown again by the person's explicit show, which beats the theme),
// the theme's sizes as card footprints, the required state blocks never left out (put back, or drawn where the theme
// moved them, at its size), a preview that offers no Customize, and Reset that names the theme. With no arrangement
// (the default Hub) none of this runs (every other Home test).
import { fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import type * as Arr from './parts/useHomeArrangement';
import type { HomeArrangement, HomeTemplate, Placement } from './parts/arrangement';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const fx = vi.hoisted(() => ({ theme: undefined as Arr.HomeTheme | undefined }));
vi.mock('./parts/useHomeArrangement', async (orig) => {
  const mod = await orig<typeof Arr>();
  return { ...mod, useHomeArrangement: () => fx.theme };
});
afterEach(() => {
  fx.theme = undefined;
});

const P = (block: string, size = 'default'): Placement => ({ block, size });
const tpl = (slots: Partial<Record<keyof HomeTemplate, Placement[]>>): HomeTemplate => ({ header: [P('home.header')], notice: [P('home.bands')], lead: [], cards: [], faq: [P('home.faq')], ...slots });
const LEAD = ['home.loading', 'home.error', 'home.shared-empty', 'home.chooser', 'home.held-setup', 'home.needs-you', 'home.setup-error', 'home.availability-replacing', 'home.availability-reserved', 'home.empty-realm', 'home.start', 'home.welcome'].map((b) => P(b));
/** The theme as the kit resolves it (`pages.home`: each screen a Dashboard template arrangement) and as Home reads it. */
const theme = (arrangement: HomeArrangement, preview = false) => {
  const views = { main: Object.fromEntries(Object.entries(arrangement).map(([k, slots]) => [k, { variant: 'default', detail: 'default', columns: 'default', density: 'default', slots, nested: {} }])) };
  fx.theme = { arrangement, raw: { view: 'main', views }, preview };
};
const arrange = (dashboard: HomeTemplate, preview = false) => theme({ dashboard }, preview);

const titles = () => [...document.querySelectorAll('#hub-main section > header h2, [data-flow] section h2')].map((h) => h.textContent ?? '');
const card = (name: string) => screen.queryByRole('heading', { level: 2, name })?.closest('section') ?? null;

describe('Home under a theme arrangement', () => {
  it("draws the cards in the theme's order and leaves out the ones it leaves out", async () => {
    arrange(tpl({ lead: LEAD, cards: [P('home.keys'), P('home.actions')] }));
    await renderPage(page, { path: '/home' });
    await screen.findByRole('heading', { level: 2, name: strings['keys.title'] });
    const shown = titles();
    expect(shown.indexOf(strings['keys.title'])).toBeLessThan(shown.indexOf(strings['actions.title']));
    expect(card(strings['actions.title'])).not.toBeNull();
  });

  it('a card the theme leaves out is not drawn', async () => {
    arrange(tpl({ lead: LEAD, cards: [P('home.keys')] }));
    await renderPage(page, { path: '/home' });
    await screen.findByRole('heading', { level: 2, name: strings['keys.title'] });
    expect(card(strings['actions.title'])).toBeNull();
  });

  it('Customize lists every card, the left-out ones off; the person’s show beats the theme; Reset names the theme', async () => {
    arrange(tpl({ lead: LEAD, cards: [P('home.keys')] }));
    await renderPage(page, { path: '/home?customize=1' });
    const drawer = await screen.findByRole('dialog', { name: strings['customize.title'] });
    const actions = within(drawer).getByRole('switch', { name: strings['actions.title'] });
    expect(actions).not.toBeChecked();
    expect(within(drawer).getByRole('switch', { name: strings['keys.title'] })).toBeChecked();
    // Nothing of the person's own yet: Reset is off, and says it goes back to the theme's arrangement.
    expect(within(drawer).getByRole('button', { name: strings['customize.resetTheme'] })).toBeDisabled();
    fireEvent.click(actions);
    await waitFor(() => expect(within(drawer).getByRole('switch', { name: strings['actions.title'] })).toBeChecked());
    expect(within(drawer).getByRole('button', { name: strings['customize.resetTheme'] })).toBeEnabled();
    expect(await screen.findByRole('heading', { level: 2, name: strings['actions.title'] })).toBeInTheDocument();
    // Reset: the theme's arrangement again (Start something off once more).
    fireEvent.click(within(drawer).getByRole('button', { name: strings['customize.resetTheme'] }));
    await waitFor(() => expect(within(drawer).getByRole('switch', { name: strings['actions.title'] })).not.toBeChecked());
  });

  it('no card left to show (the theme leaves the rest out, the person hides the last one): the note says so, with Customize', async () => {
    arrange(tpl({ lead: LEAD, cards: [P('home.keys')] }));
    await renderPage(page, { path: '/home?customize=1' });
    const drawer = await screen.findByRole('dialog', { name: strings['customize.title'] });
    expect(screen.queryByText(strings['widget.empty'])).toBeNull();
    fireEvent.click(within(drawer).getByRole('switch', { name: strings['keys.title'] }));
    fireEvent.click(within(drawer).getByRole('button', { name: strings['customize.done'] }));
    const note = await screen.findByText(strings['widget.empty']);
    expect(within(note.closest('section')!).getByRole('button', { name: strings['action.customize'] })).toBeInTheDocument();
  });

  it("gives the theme's sizes to the cards as footprints; a card it does not size has none", async () => {
    arrange(tpl({ lead: LEAD, cards: [P('home.actions', 'xs'), P('home.keys')] }));
    await renderPage(page, { path: '/home' });
    await screen.findByRole('heading', { level: 2, name: strings['actions.title'] });
    expect(card(strings['actions.title'])?.getAttribute('data-footprint')).toBe('xs');
    expect(card(strings['keys.title'])?.getAttribute('data-footprint')).toBeNull();
  });

  it('a theme that sizes nothing draws every card at its own size (no footprint at all)', async () => {
    arrange(tpl({ lead: LEAD, cards: [P('home.actions'), P('home.keys')] }));
    await renderPage(page, { path: '/home' });
    await screen.findByRole('heading', { level: 2, name: strings['actions.title'] });
    expect(document.querySelector('[data-footprint]')).toBeNull();
  });

  it('an empty realm: the required block is drawn though the theme left it out of every slot', async () => {
    arrange(tpl({ lead: [P('home.needs-you')], cards: [P('home.keys')] }));
    await renderPage(page, { state: 'emptyRealm' });
    expect(await screen.findByText(/has no computers yet/, undefined, { timeout: 8000 })).toBeInTheDocument();
  });

  it('an empty realm the theme moved into the cards at m: drawn there, in a span of that size, after its anchor card', async () => {
    arrange(tpl({ lead: [P('home.needs-you')], cards: [P('home.keys'), P('home.empty-realm', 'm')] }));
    await renderPage(page, { state: 'emptyRealm' });
    const text = await screen.findByText(/has no computers yet/, undefined, { timeout: 8000 });
    const span = text.closest('[data-span]');
    expect(span?.getAttribute('data-span')).toBe('m');
    const keys = card(strings['keys.title'])!;
    expect(keys.compareDocumentPosition(span!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the lead's blocks stand above the cards, outside their grid (the kit's lead slot), in the theme's order", async () => {
    arrange(tpl({ lead: [P('home.empty-realm'), P('home.needs-you')], cards: [P('home.keys')] }));
    await renderPage(page, { state: 'emptyRealm' });
    const text = await screen.findByText(/has no computers yet/, undefined, { timeout: 8000 });
    expect(text.closest('[data-flow]')).toBeNull();
    const keys = await screen.findByRole('heading', { level: 2, name: strings['keys.title'] });
    expect(keys.closest('[data-flow]')).not.toBeNull();
    expect(text.compareDocumentPosition(keys) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the list read error is never left out, and takes the theme’s size', async () => {
    arrange(tpl({ lead: [], cards: [P('home.error', 'l')] }));
    await renderPage(page, { state: 'failed' });
    const title = await screen.findByText(strings['failed.title'], undefined, { timeout: 8000 });
    expect(title.closest('[data-span]')?.getAttribute('data-span')).toBe('l');
  });

  it('the setup screen: the setup panel in the theme’s lead, How Hoody fits together at the theme’s size', async () => {
    theme({ setup: tpl({ lead: [P('home.setup'), P('home.needs-you')], cards: [P('home.fits', 'm')] }) });
    await renderPage(page, { state: 'invite', realm: 'all' });
    const box = await screen.findByLabelText(strings['setup.invite.field'], undefined, { timeout: 8000 });
    const fits = document.getElementById('home-fits-setup')!;
    expect(fits.closest('section[data-footprint]')?.getAttribute('data-footprint')).toBe('m');
    expect(box.compareDocumentPosition(fits) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the setup screen: How Hoody fits together left out by the theme is not drawn; the setup panel is', async () => {
    theme({ setup: tpl({ lead: [P('home.setup'), P('home.needs-you')], cards: [] }) });
    await renderPage(page, { state: 'invite', realm: 'all' });
    await screen.findByLabelText(strings['setup.invite.field'], undefined, { timeout: 8000 });
    expect(document.getElementById('home-fits-setup')).toBeNull();
  });

  it('a preview draws the arrangement and offers no Customize (nothing may be stored under it)', async () => {
    arrange(tpl({ lead: LEAD, cards: [P('home.keys'), P('home.actions')] }), true);
    await renderPage(page, { path: '/home?customize=1' });
    await screen.findByRole('heading', { level: 2, name: strings['keys.title'] });
    expect(screen.queryByRole('dialog', { name: strings['customize.title'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['action.customize'] })).toBeNull();
  });
});
